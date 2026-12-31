"""Set-up, panel and frontend serving."""

import re
from http import HTTPStatus
from unittest.mock import patch

import pytest
from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, DATA_PANELS
from homeassistant.config_entries import SOURCE_USER, ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.setup import async_setup_component

from custom_components.tangram_studio.const import DOMAIN, PANEL_URL_PATH, STORAGE_KEY

MODULE_URL = f"/{DOMAIN}/static/dev/tangram-studio.js"


async def _add_entry(hass: HomeAssistant):
    assert await async_setup_component(hass, "http", {})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    return hass.config_entries.async_entries(DOMAIN)[0]


async def test_one_click_setup(hass: HomeAssistant) -> None:
    """The flow creates one entry, sets it up, and refuses a second one."""
    entry = await _add_entry(hass)
    assert entry.state is ConfigEntryState.LOADED

    second = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert second["type"] is FlowResultType.ABORT
    assert second["reason"] == "single_instance_allowed"


async def test_saved_by_a_newer_version(
    hass: HomeAssistant, hass_storage, caplog: pytest.LogCaptureFixture
) -> None:
    """What cannot be read is left alone, and the reason names the way out."""
    stored = {"version": 2, "minor_version": 1, "key": STORAGE_KEY, "data": {"new": 1}}
    hass_storage[STORAGE_KEY] = dict(stored)
    entry = await _add_entry(hass)
    assert entry.state is ConfigEntryState.SETUP_ERROR
    assert "newer Tangram Studio" in str(entry.reason)
    assert hass_storage[STORAGE_KEY] == stored


async def test_panel_module_and_static_file(hass: HomeAssistant, hass_client) -> None:
    """The Studio panel is admin-only, the module loads on every page and is served."""
    await _add_entry(hass)

    panel = hass.data[DATA_PANELS][PANEL_URL_PATH]
    assert panel.require_admin is True
    assert panel.config["_panel_custom"]["module_url"] == MODULE_URL
    assert MODULE_URL in hass.data[DATA_EXTRA_MODULE_URL].urls

    client = await hass_client()
    response = await client.get(MODULE_URL)
    assert response.status == HTTPStatus.OK
    # It waits for Home Assistant's page, then loads the rest from beside it.
    main = re.search(r"chunks/main-[\w-]+\.js", await response.text())
    assert main
    loaded = await client.get(f"/{DOMAIN}/static/dev/{main[0]}")
    assert loaded.status == HTTPStatus.OK
    assert "Tangram Studio" in await loaded.text()
    # A development build changes under one address, so it must be checked on every load.
    assert response.headers["Cache-Control"] == "no-cache"
    again = await client.get(MODULE_URL, headers={"If-None-Match": response.headers["Etag"]})
    assert again.status == HTTPStatus.NOT_MODIFIED

    for path in ("missing.js", "..%2fmanifest.json", "%2fetc%2fhostname"):
        response = await client.get(f"/{DOMAIN}/static/dev/{path}")
        # Home Assistant refuses some of these itself, with a 400.
        assert response.status in (HTTPStatus.NOT_FOUND, HTTPStatus.BAD_REQUEST), path


async def test_release_is_cached(hass: HomeAssistant, hass_client) -> None:
    """A release has its version in the address and may be cached for long."""
    with patch("custom_components.tangram_studio.DEV_VERSION", "not this version"):
        await _add_entry(hass)
    client = await hass_client()
    response = await client.get(f"/{DOMAIN}/static/0.0.0/tangram-studio.js")
    assert response.status == HTTPStatus.OK
    assert "max-age" in response.headers["Cache-Control"]


async def test_unload_removes_panel_and_module(hass: HomeAssistant) -> None:
    """Unloading takes the panel and the module away again."""
    entry = await _add_entry(hass)
    assert await hass.config_entries.async_unload(entry.entry_id)

    assert PANEL_URL_PATH not in hass.data[DATA_PANELS]
    assert MODULE_URL not in hass.data[DATA_EXTRA_MODULE_URL].urls
