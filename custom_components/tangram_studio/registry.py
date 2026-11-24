"""The tangram registry: loads tangram YAML files and tells subscribers when they change."""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from pathlib import Path
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util.yaml import load_yaml

_LOGGER = logging.getLogger(__name__)

type Snapshot = dict[str, Any]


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
    """Holds the loaded tangrams for the life of the Home Assistant run."""

    def __init__(self, hass: HomeAssistant, folder: Path) -> None:
        """Start empty; call async_reload to load."""
        self._hass = hass
        self._folder = folder
        self._listeners: set[Callable[[Snapshot], None]] = set()
        self.snapshot: Snapshot = {"tangrams": {}, "errors": []}

    async def async_reload(self) -> None:
        """Load the folder again and push the result to every subscriber."""
        self.snapshot = await self._hass.async_add_executor_job(load_folder, self._folder)
        for error in self.snapshot["errors"]:
            _LOGGER.error("tangram/%s: %s", error["file"], error["message"])
        for listener in list(self._listeners):
            listener(self.snapshot)

    @callback
    def async_subscribe(self, listener: Callable[[Snapshot], None]) -> Callable[[], None]:
        """Call listener on every reload; returns the unsubscribe function."""
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)
