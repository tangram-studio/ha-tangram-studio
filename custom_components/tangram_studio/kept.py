"""The library as it was: what somebody uses stays the same after an update until they take the new.

A dashboard names a tangram and no version of it, and dashboards are never written, so what is kept
is kept for every card that uses that tangram.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from pathlib import Path
from typing import Any

import yaml

from .usage import given, mentions, themes_in

_LOGGER = logging.getLogger(__name__)

BEFORE_FOLDER = "before"
CHANGED_FILE = "changed.yaml"
# The kinds of what is kept, each with the key that names one in its file.
KINDS = {"tangrams": "tangram", "themes": "theme"}
# What a card has that no theme was chosen for.
DEFAULT_LOOK = "tile"
PREFIX = "std_"

# Every version before the one of now, the oldest first: {"definition": ..., "changed": what the
# next one does another way}. By kind, then by id.
type Before = dict[str, dict[str, list[dict[str, Any]]]]


def load_before(folder: Path) -> Before:
    """Read the earlier versions. Blocking. After an error in one, a bug, all have the new one."""
    before: Before = {kind: {} for kind in KINDS}
    try:
        changed = yaml.safe_load((folder / CHANGED_FILE).read_text(encoding="utf-8")) or {}
        listed = {kind: dict(changed.get(kind) or {}) for kind in KINDS}
    except FileNotFoundError:
        return before
    except (OSError, ValueError, TypeError, AttributeError, yaml.YAMLError) as err:
        _LOGGER.error("shipped %s: %s", CHANGED_FILE, err)
        return before
    for kind, key in KINDS.items():
        for item_id, lines in listed[kind].items():
            versions = []
            try:
                for number, line in enumerate(lines, 1):
                    path = folder / kind / f"{item_id}.{number}.yaml"
                    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
                    if definition[key] != item_id:
                        raise ValueError(f"{path.name} is of another {key}")
                    versions.append({"definition": definition, "changed": str(line)})
            except (OSError, ValueError, TypeError, KeyError, yaml.YAMLError) as err:
                _LOGGER.error("shipped %s of %s: %s", BEFORE_FOLDER, item_id, err)
            else:
                before[kind][item_id] = versions
    return before


def name_now(tangram_id: str, shipped: dict[str, dict[str, Any]]) -> str:
    """Return the library's own id of a tangram by any name it has or had, such as `light`."""
    plain = tangram_id.removeprefix(PREFIX)
    return PREFIX + ((shipped.get("history") or {}).get("tangrams") or {}).get(plain, plain)


def library_used(
    sources: list[Any],
    own: Iterable[str],
    chosen: Iterable[str],
    shipped: dict[str, dict[str, Any]],
) -> dict[str, set[str]]:
    """Return which of the library's tangrams and themes these use, one inside another too.

    `own` are the names that are somebody's own tangram, and `chosen` the themes of every card.
    """
    own = set(own)
    before = shipped.get("before") or {}
    found: set[str] = set()
    # A theme may be given through a parameter, as a tangram may. The default is what every card has
    # that names none, one of a single component too.
    texts = set().union(*map(given, sources))
    themes = {DEFAULT_LOOK, *chosen} | themes_in(sources) | texts
    names = set().union(texts, *map(mentions, sources))
    while names:
        name = names.pop()
        if name in own:
            continue
        tangram_id = name_now(name, shipped)
        if tangram_id in found or tangram_id not in shipped["tangrams"]:
            continue
        found.add(tangram_id)
        versions = [
            shipped["tangrams"][tangram_id]["definition"],
            *(one["definition"] for one in before.get("tangrams", {}).get(tangram_id, [])),
        ]
        # A variant only shows it off: what one is given is not what a card is.
        drawn = [{k: v for k, v in one.items() if k != "variants"} for one in versions]
        texts = set().union(*map(given, drawn))
        names |= set().union(texts, *map(mentions, drawn))
        themes |= themes_in(drawn) | texts
    return {"tangrams": found, "themes": themes & set(shipped["themes"])}
