"""Serves the frontend of a development build, which changes without its version changing."""

from __future__ import annotations

from pathlib import Path

from aiohttp import web
from homeassistant.components.http import KEY_HASS, HomeAssistantView

from .const import STATIC_URL_BASE


class DevStaticView(HomeAssistantView):
    """The built files, revalidated by the browser on every load."""

    url = f"{STATIC_URL_BASE}/dev/{{path:.+}}"
    name = "tangram_studio:dev_static"
    # Like any frontend file: browsers load modules without a token.
    requires_auth = False

    def __init__(self, folder: Path) -> None:
        """Serve files from this folder only."""
        self._folder = folder.resolve()

    async def get(self, request: web.Request, path: str) -> web.StreamResponse:
        """Return a file, or 404 for anything outside the folder."""
        hass = request.app[KEY_HASS]

        def find() -> Path | None:
            file = (self._folder / path).resolve()
            return file if file.is_relative_to(self._folder) and file.is_file() else None

        file = await hass.async_add_executor_job(find)
        if file is None:
            raise web.HTTPNotFound
        return web.FileResponse(file, headers={"Cache-Control": "no-cache"})
