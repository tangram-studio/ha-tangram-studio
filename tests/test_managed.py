"""Tangrams made in the Studio: saving, deleting and living beside files."""

from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant

from custom_components.tangram_studio.const import DATA_REGISTRY, DOMAIN, STORAGE_KEY
from custom_components.tangram_studio.registry import TangramRegistry

from .test_init import _add_entry

DEFINITION = {"tangram": "mine", "level": "card", "render": {"type": "button"}}


@pytest.fixture
async def client(hass: HomeAssistant, hass_ws_client, tmp_path: Path):
    """An administrator's connection, with an empty tangram folder."""
    hass.config.config_dir = str(tmp_path)
    await _add_entry(hass)
    return await hass_ws_client(hass)


async def _call(client, kind: str, **data):
    await client.send_json_auto_id({"type": f"tangram_studio/{kind}", **data})
    return await client.receive_json()


async def test_create_update_delete(hass: HomeAssistant, client, hass_storage) -> None:
    """A tangram is stored at once, and every edit needs the revision it started from."""
    first = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    assert hass_storage[STORAGE_KEY]["data"]["mine"]["definition"] == DEFINITION
    entry = hass.data[DATA_REGISTRY].snapshot["tangrams"]["mine"]
    assert (entry["origin"], entry["revision"]) == ("studio", first)

    again = await _call(client, "save", definition=DEFINITION)
    assert again["error"]["code"] == "exists"

    changed = {**DEFINITION, "description": "x"}
    second = await _call(client, "save", definition=changed, revision=first)
    assert second["result"]["revision"] != first
    stale = await _call(client, "save", definition=DEFINITION, revision=first)
    assert stale["error"]["code"] == "conflict"
    assert (await _call(client, "delete", tangram="mine", revision=first))["error"]
    assert hass_storage[STORAGE_KEY]["data"]["mine"]["definition"] == changed

    revision = second["result"]["revision"]
    assert (await _call(client, "delete", tangram="mine", revision=revision))["success"]
    assert hass.data[DATA_REGISTRY].snapshot["tangrams"] == {}
    gone = await _call(client, "save", definition=changed, revision=revision)
    assert gone["error"]["code"] == "conflict"


async def test_survives_a_restart(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A new registry reads what was stored."""
    await _call(client, "save", definition=DEFINITION)
    fresh = TangramRegistry(hass, tmp_path / "tangram")
    await fresh.async_reload()
    assert list(fresh.snapshot["tangrams"]) == ["mine"]


async def test_subscribers_see_a_save(client, hass_ws_client) -> None:
    """Open dashboards get the change without a reload."""
    await client.send_json_auto_id({"type": "tangram_studio/subscribe"})
    await client.receive_json()
    await client.receive_json()
    await client.send_json_auto_id({"type": "tangram_studio/save", "definition": DEFINITION})
    event = (await client.receive_json())["event"]
    assert list(event["tangrams"]) == ["mine"]


async def test_a_file_wins_and_nothing_is_lost(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A file with the same id is used; the Studio's copy is reported, and can be deleted."""
    revision = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    folder = tmp_path / "tangram"

    def write() -> None:
        folder.mkdir()
        (folder / "a.yaml").write_text("tangram: mine\n")

    await hass.async_add_executor_job(write)
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    snapshot = hass.data[DATA_REGISTRY].snapshot
    assert snapshot["tangrams"]["mine"]["origin"] == "file"
    assert "a.yaml" in snapshot["errors"][0]["message"]
    assert snapshot["shadowed"]["mine"]["definition"] == DEFINITION

    refused = await _call(client, "save", definition=DEFINITION, revision=revision)
    assert refused["error"]["code"] == "exists"
    assert (await _call(client, "delete", tangram="mine", revision=revision))["success"]
    assert hass.data[DATA_REGISTRY].snapshot["errors"] == []
    assert "mine" in hass.data[DATA_REGISTRY].snapshot["tangrams"]


@pytest.mark.parametrize("bad", ["", "Upper", "a-b", "1a", "a\n", None, 5])
async def test_bad_id(client, bad) -> None:
    """Ids follow the same rule as in files."""
    result = await _call(client, "save", definition={**DEFINITION, "tangram": bad})
    assert result["error"]["code"] == "invalid"


async def test_too_large(client) -> None:
    """One tangram cannot fill the store that every browser downloads."""
    result = await _call(client, "save", definition={**DEFINITION, "description": "x" * 300_000})
    assert result["error"]["code"] == "invalid"


async def test_admin_only(hass: HomeAssistant, client, hass_ws_client, hass_read_only_access_token):
    """Others may neither save nor delete."""
    revision = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    other = await hass_ws_client(hass, hass_read_only_access_token)
    new = {**DEFINITION, "tangram": "b"}
    assert (await _call(other, "save", definition=new))["error"]["code"] == "unauthorized"
    deleted = await _call(other, "delete", tangram="mine", revision=revision)
    assert deleted["error"]["code"] == "unauthorized"
    assert list(hass.data[DATA_REGISTRY].snapshot["tangrams"]) == ["mine"]
