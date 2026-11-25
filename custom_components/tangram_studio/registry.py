"""The tangram registry: YAML files and the tangrams made in the Studio."""

from __future__ import annotations

import asyncio
import json
import logging
import re
from collections.abc import Callable
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.util.ulid import ulid_now
from homeassistant.util.yaml import load_yaml

from .const import STORAGE_KEY

_LOGGER = logging.getLogger(__name__)

type Snapshot = dict[str, Any]

ID_PATTERN = re.compile(r"[a-z][a-z0-9_]*")
MAX_DEFINITION = 256 * 1024


class TangramError(Exception):
    """A save or delete that was refused."""

    def __init__(self, code: str, message: str) -> None:
        """Code is for the Studio, message for the person using it."""
        super().__init__(message)
        self.code = code


def load_folder(folder: Path) -> Snapshot:
    """Read every tangram file. A bad file becomes an error entry and never hides the others.

    Blocking: run it in the executor. Files are loaded without a secrets store, so `!secret` is an
    error: the result is sent to every logged-in user, not only to administrators.
    """
    tangrams: dict[str, dict[str, Any]] = {}
    errors: list[dict[str, str]] = []

    for path in sorted(folder.rglob("*.yaml")) if folder.is_dir() else []:
        file = path.relative_to(folder).as_posix()
        if any(part.startswith(".") for part in path.relative_to(folder).parts):
            continue
        try:
            # The JSON round trip drops HA's annotated YAML types and rejects dates and the like.
            # allow_nan: browsers cannot parse NaN or Infinity, so they are refused here.
            definition = json.loads(json.dumps(load_yaml(path), allow_nan=False))
            if not isinstance(definition, dict):
                raise ValueError("the file must contain a mapping")
            tangram_id = definition.get("tangram")
            if not isinstance(tangram_id, str) or not tangram_id:
                raise ValueError("missing 'tangram: <id>'")
            if tangram_id in tangrams:
                raise ValueError(
                    f"tangram '{tangram_id}' is already defined in {tangrams[tangram_id]['file']}"
                )
        except (HomeAssistantError, OSError, TypeError, ValueError) as err:
            errors.append({"file": file, "message": str(err)})
        else:
            tangrams[tangram_id] = {"file": file, "definition": definition}

    return {"tangrams": tangrams, "errors": errors}


class TangramRegistry:
    """Holds the tangrams of files and of the Studio for the life of the Home Assistant run."""

    def __init__(self, hass: HomeAssistant, folder: Path) -> None:
        """Start empty; call async_reload to load."""
        self._hass = hass
        self._folder = folder
        self._store: Store[dict[str, dict[str, Any]]] = Store(hass, 1, STORAGE_KEY)
        self._lock = asyncio.Lock()
        self._files: Snapshot = {"tangrams": {}, "errors": []}
        # Made in the Studio: {id: {"revision": ..., "definition": ...}}
        self._managed: dict[str, dict[str, Any]] | None = None
        self._listeners: set[Callable[[Snapshot], None]] = set()
        self.snapshot: Snapshot = {"tangrams": {}, "errors": [], "shadowed": {}}

    async def async_reload(self) -> None:
        """Load the folder again and push the result to every subscriber."""
        async with self._lock:
            if self._managed is None:
                self._managed = await self._store.async_load() or {}
            self._files = await self._hass.async_add_executor_job(load_folder, self._folder)
            for error in self._files["errors"]:
                _LOGGER.error("tangram/%s: %s", error["file"], error["message"])
            self._publish()

    async def async_save(self, definition: dict[str, Any], revision: str | None) -> str:
        """Store a tangram made in the Studio; returns its new revision.

        Without a revision it must be new; with one, it must still be what the editor started from.
        """
        tangram_id = definition.get("tangram")
        if not isinstance(tangram_id, str) or not ID_PATTERN.fullmatch(tangram_id):
            raise TangramError("invalid", "the id must be lower case letters, digits and _")
        if len(json.dumps(definition)) > MAX_DEFINITION:
            raise TangramError("invalid", "the tangram is too large")
        async with self._lock:
            managed = self._managed or {}
            current = managed.get(tangram_id)
            if tangram_id in self._files["tangrams"]:
                file = self._files["tangrams"][tangram_id]["file"]
                raise TangramError("exists", f"'{tangram_id}' is defined in {file}")
            if revision is None and current is not None:
                raise TangramError("exists", f"there already is a tangram '{tangram_id}'")
            if revision is not None and (current is None or current["revision"] != revision):
                raise TangramError("conflict", f"'{tangram_id}' was changed or deleted meanwhile")
            entry = {"revision": ulid_now(), "definition": definition}
            await self._write({**managed, tangram_id: entry})
            return entry["revision"]

    async def async_delete(self, tangram_id: str, revision: str) -> None:
        """Delete a tangram made in the Studio. Files are never touched."""
        async with self._lock:
            managed = dict(self._managed or {})
            if tangram_id not in managed or managed[tangram_id]["revision"] != revision:
                raise TangramError("conflict", f"'{tangram_id}' was changed or deleted meanwhile")
            del managed[tangram_id]
            await self._write(managed)

    async def _write(self, managed: dict[str, dict[str, Any]]) -> None:
        await self._store.async_save(managed)
        self._managed = managed
        self._publish()

    @callback
    def _publish(self) -> None:
        """Put files and the Studio's tangrams together. A file wins; nothing is lost."""
        tangrams = {
            tangram_id: {**entry, "origin": "file"}
            for tangram_id, entry in self._files["tangrams"].items()
        }
        errors = list(self._files["errors"])
        shadowed: dict[str, Any] = {}
        for tangram_id, entry in sorted((self._managed or {}).items()):
            managed = {"file": f"Studio: {tangram_id}", "origin": "studio", **entry}
            if tangram_id in tangrams:
                file = tangrams[tangram_id]["file"]
                errors.append(
                    {
                        "file": managed["file"],
                        "message": f"not used, because {file} defines '{tangram_id}' too",
                    }
                )
                shadowed[tangram_id] = managed
            else:
                tangrams[tangram_id] = managed
        self.snapshot = {"tangrams": tangrams, "errors": errors, "shadowed": shadowed}
        for listener in list(self._listeners):
            listener(self.snapshot)

    @callback
    def async_subscribe(self, listener: Callable[[Snapshot], None]) -> Callable[[], None]:
        """Call listener on every change; returns the unsubscribe function."""
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)
