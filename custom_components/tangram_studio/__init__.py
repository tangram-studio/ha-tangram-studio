"""Tangram Studio: composable dashboard components and the Studio, for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import (
    DATA_STATIC_REGISTERED,
    DOMAIN,
    FRONTEND_DIR,
    FRONTEND_MODULE,
    NAME,
    PANEL_ELEMENT,
    PANEL_ICON,
    PANEL_URL_PATH,
    STATIC_URL_BASE,
)

_LOGGER = logging.getLogger(__name__)


async def _module_url(hass: HomeAssistant) -> str:
    """Return the versioned URL of the frontend module, so an update never serves a stale file."""
    integration = await async_get_integration(hass, DOMAIN)
    return f"{STATIC_URL_BASE}/{integration.version}/{FRONTEND_MODULE}"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the frontend, load it on every page and register the Studio panel."""
    frontend_dir = Path(__file__).parent / FRONTEND_DIR
    if not (frontend_dir / FRONTEND_MODULE).is_file():
        _LOGGER.error("%s frontend is missing (%s); this build is incomplete", NAME, frontend_dir)
        return False

    module_url = await _module_url(hass)

    # aiohttp routes cannot be removed, so the static path is registered once per run.
    if not hass.data.get(DATA_STATIC_REGISTERED):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(module_url.rsplit("/", 1)[0], str(frontend_dir), True)]
        )
        hass.data[DATA_STATIC_REGISTERED] = True

    frontend.add_extra_js_url(hass, module_url)

    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL_PATH,
        webcomponent_name=PANEL_ELEMENT,
        sidebar_title=NAME,
        sidebar_icon=PANEL_ICON,
        module_url=module_url,
        require_admin=True,
    )
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the panel and stop loading the module on new pages."""
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    frontend.remove_extra_js_url(hass, await _module_url(hass))
    return True
