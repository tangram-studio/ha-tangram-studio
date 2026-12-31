"""Tangram Studio: composable dashboard components and the Studio, for Home Assistant."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ConfigEntryError, UnsupportedStorageVersionError
from homeassistant.helpers.service import async_register_admin_service
from homeassistant.loader import async_get_integration

from .const import (
    CONF_DELETE,
    CONF_PICKER_LIBRARY,
    CONF_PICKER_MINE,
    CONF_STARTS_NEW,
    DATA_REGISTRY,
    DATA_STATIC_REGISTERED,
    DATA_VERSION,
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
    ws_theme_people,
    ws_use_new,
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

    hass.data[DATA_VERSION] = str((await async_get_integration(hass, DOMAIN)).version)
    # Kept for the whole run, so open dashboards stay subscribed when the entry is reloaded.
    if DATA_REGISTRY not in hass.data:
        registry = TangramRegistry(hass, Path(hass.config.path(TANGRAM_FOLDER)))
        registry.starts_new = entry.data.get(CONF_STARTS_NEW, False)
        # Loaded before anything can subscribe: a page reconnecting after a restart is never sent
        # an empty registry, which would draw its cards without their tangrams and themes.
        try:
            await registry.async_reload()
        except UnsupportedStorageVersionError as err:
            raise ConfigEntryError(
                "What you made here was saved by a newer Tangram Studio. "
                "Install that version again; nothing is lost"
            ) from err
        hass.data[DATA_REGISTRY] = registry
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
            ws_theme_people,
            ws_use_new,
        ):
            websocket_api.async_register_command(hass, command)
    else:
        # The entry reloaded: read the folder again for the pages already subscribed.
        hass.data[DATA_REGISTRY].starts_new = entry.data.get(CONF_STARTS_NEW, False)
        await hass.data[DATA_REGISTRY].async_reload()
    registry = hass.data[DATA_REGISTRY]
    registry.async_start()

    async def show_in_picker(_hass: HomeAssistant, changed: ConfigEntry) -> None:
        registry.async_show_in_picker(
            mine=changed.options.get(CONF_PICKER_MINE, True),
            library=changed.options.get(CONF_PICKER_LIBRARY, False),
        )

    await show_in_picker(hass, entry)
    entry.async_on_unload(entry.add_update_listener(show_in_picker))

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
