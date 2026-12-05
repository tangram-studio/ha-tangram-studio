"""Tangram Studio: composable dashboard components and the Studio, for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.loader import async_get_integration

from .const import (
    CONF_DELETE,
    DATA_REGISTRY,
    DATA_STATIC_REGISTERED,
    DEV_VERSION,
    DOMAIN,
    FRONTEND_DIR,
    FRONTEND_MODULE,
    NAME,
    PANEL_ELEMENT,
    PANEL_ICON,
    PANEL_URL_PATH,
    SERVICE_RELOAD,
    STATIC_URL_BASE,
    TANGRAM_FOLDER,
)
from .dev_static import DevStaticView
from .registry import TangramRegistry
from .websocket import (
    ws_delete,
    ws_delete_theme,
    ws_global_theme,
    ws_read_file,
    ws_rename,
    ws_save,
    ws_save_file,
    ws_save_theme,
    ws_subscribe,
)

_LOGGER = logging.getLogger(__name__)


async def _module_url(hass: HomeAssistant) -> str:
    """Return the versioned URL of the frontend module, so an update never serves a stale file."""
    version = str((await async_get_integration(hass, DOMAIN)).version)
    folder = "dev" if version == DEV_VERSION else version
    return f"{STATIC_URL_BASE}/{folder}/{FRONTEND_MODULE}"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the frontend, load it on every page and register the Studio panel."""
    frontend_dir = Path(__file__).parent / FRONTEND_DIR
    if not (frontend_dir / FRONTEND_MODULE).is_file():
        _LOGGER.error("%s frontend is missing (%s); this build is incomplete", NAME, frontend_dir)
        return False

    # Kept for the whole run, so open dashboards stay subscribed when the entry is reloaded.
    if DATA_REGISTRY not in hass.data:
        hass.data[DATA_REGISTRY] = TangramRegistry(hass, Path(hass.config.path(TANGRAM_FOLDER)))
        for command in (
            ws_subscribe,
            ws_save,
            ws_delete,
            ws_read_file,
            ws_save_file,
            ws_rename,
            ws_save_theme,
            ws_delete_theme,
            ws_global_theme,
        ):
            websocket_api.async_register_command(hass, command)
    registry = hass.data[DATA_REGISTRY]
    await registry.async_reload()
    registry.async_start()

    async def handle_reload(_call: ServiceCall) -> None:
        await registry.async_reload()

    async_register_admin_service(hass, DOMAIN, SERVICE_RELOAD, handle_reload)

    module_url = await _module_url(hass)

    # aiohttp routes cannot be removed, so the static path is registered once per run.
    if not hass.data.get(DATA_STATIC_REGISTERED):
        static_url = module_url.rsplit("/", 1)[0]
        if static_url.endswith("/dev"):
            hass.http.register_view(DevStaticView(frontend_dir))
        else:
            await hass.http.async_register_static_paths(
                [StaticPathConfig(static_url, str(frontend_dir), True)]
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
    hass.data[DATA_REGISTRY].async_stop()
    hass.services.async_remove(DOMAIN, SERVICE_RELOAD)
    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    frontend.remove_extra_js_url(hass, await _module_url(hass))
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Keep what was made in the Studio, unless the options say to delete it."""
    if not entry.options.get(CONF_DELETE):
        return
    registry = hass.data.get(DATA_REGISTRY) or TangramRegistry(
        hass, Path(hass.config.path(TANGRAM_FOLDER))
    )
    await registry.async_forget()
