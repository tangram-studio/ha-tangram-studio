"""Constants for Tangram Studio."""

from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING, Final

from homeassistant.util.hass_dict import HassKey

if TYPE_CHECKING:
    from .registry import TangramRegistry

DOMAIN: Final = "tangram_studio"
NAME: Final = "Tangram Studio"

FRONTEND_DIR: Final = "frontend"
FRONTEND_MODULE: Final = "tangram-studio.js"
STATIC_URL_BASE: Final = f"/{DOMAIN}/static"

PANEL_URL_PATH: Final = "tangram-studio"
PANEL_ELEMENT: Final = "tangram-studio-panel"
PANEL_ICON: Final = "mdi:puzzle-outline"

DATA_STATIC_REGISTERED: Final = f"{DOMAIN}_static_registered"
DATA_REGISTRY: HassKey[TangramRegistry] = HassKey(f"{DOMAIN}_registry")
# The integration's version, sent with every snapshot so a page left open on an older one knows.
DATA_VERSION: Final = f"{DOMAIN}_version"

TANGRAM_FOLDER: Final = "tangram"
STORAGE_KEY: Final = f"{DOMAIN}.tangrams"
ALIAS_STORAGE_KEY: Final = f"{DOMAIN}.aliases"
THEME_STORAGE_KEY: Final = f"{DOMAIN}.themes"
KEPT_STORAGE_KEY: Final = f"{DOMAIN}.kept"
# Late enough for an edit of a dashboard to be undone and for open browsers to catch up.
ALIAS_CHECK_AFTER: Final = 5 * 60
ALIAS_CHECK_EVERY: Final = 60 * 60
# How long the version somebody kept waits for its card to come back.
KEPT_UNUSED: Final = timedelta(days=30)
CONF_DELETE: Final = "delete_tangrams"
# In the entry of an integration added since the library's versions are counted.
CONF_STARTS_NEW: Final = "starts_new"
CONF_PICKER_MINE: Final = "picker_mine"
CONF_PICKER_LIBRARY: Final = "picker_library"
SERVICE_RELOAD: Final = "reload"

# The version in the repository; only a release sets a real one. A development build is rebuilt
# under the same version, so browsers must check for a newer file on every load.
DEV_VERSION = "0.0.0"
