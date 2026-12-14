"""Where tangrams are used: finding the places that name one, and giving them another name."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import yaml
from homeassistant.components.lovelace import LOVELACE_DATA
from homeassistant.components.lovelace.const import MODE_STORAGE, ConfigNotFound
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util.yaml import Secrets, load_yaml_dict

# The same types as in src/studio/usage.ts (tests/test_guards.py checks it).
USES = {"tangram", "custom:tangram-card", "custom:tangram-badge", "custom:tangram"}


def mentions(value: Any) -> set[str]:
    """Return the ids of the tangrams named anywhere inside."""
    if isinstance(value, list):
        return set().union(*map(mentions, value))
    if not isinstance(value, dict):
        return set()
    found = set().union(*map(mentions, value.values()))
    if value.get("type") in USES and isinstance(value.get("tangram"), str):
        found.add(value["tangram"])
    return found


def with_name(value: Any, old: str, new: str) -> Any:
    """Return a copy in which every use of one tangram names another."""
    if isinstance(value, list):
        return [with_name(item, old, new) for item in value]
    if not isinstance(value, dict):
        return value
    result = {key: with_name(item, old, new) for key, item in value.items()}
    if value.get("type") in USES and value.get("tangram") == old:
        result["tangram"] = new
    return result


def _plain(name: str) -> str:
    """Return an id as YAML; ids such as `on` and `null` need quotes to stay text."""
    return name if yaml.safe_load(name) == name else json.dumps(name)


def text_with_name(text: str, old: str, new: str, own: bool) -> str:
    """Rename in the text of a file, leaving every other character as it is.

    With own, it is the file's own id that changes; otherwise its uses of another tangram.
    """
    spans: list[tuple[int, int]] = []
    seen: set[int] = set()

    def visit(node: yaml.Node | None, top: bool) -> None:
        if node is None or id(node) in seen:
            return
        seen.add(id(node))
        if isinstance(node, yaml.SequenceNode):
            for item in node.value:
                visit(item, False)
        elif isinstance(node, yaml.MappingNode):
            scalars = {
                key.value: value
                for key, value in node.value
                if isinstance(key, yaml.ScalarNode) and isinstance(value, yaml.ScalarNode)
            }
            target = scalars.get("tangram")
            kind = scalars.get("type")
            wanted = top if own else kind is not None and kind.value in USES
            if target is not None and target.value == old and wanted and id(target) not in seen:
                seen.add(id(target))
                spans.append((target.start_mark.index, target.end_mark.index))
            if not own:
                for _, value in node.value:
                    visit(value, False)

    visit(yaml.compose(text, Loader=yaml.SafeLoader), True)
    for start, end in sorted(spans, reverse=True):
        text = text[:start] + _plain(new) + text[end:]
    return text


async def async_dashboards(hass: HomeAssistant) -> dict[str | None, dict[str, Any]] | None:
    """Return the configuration of every dashboard that has one, or None if any is unreadable."""
    read = await _async_read_dashboards(hass)
    if read is None or read[1]:
        return None
    return read[0]


async def _async_read_dashboards(
    hass: HomeAssistant,
) -> tuple[dict[str | None, dict[str, Any]], list[str | None]] | None:
    """Return the configuration of every dashboard that has one, and those that could not be read.

    None when Home Assistant keeps no dashboards right now (recovery mode, or no dashboards at all).
    """
    if hass.config.recovery_mode or LOVELACE_DATA not in hass.data:
        return None
    result: dict[str | None, dict[str, Any]] = {}
    unreadable: list[str | None] = []
    for url_path, dashboard in list(hass.data[LOVELACE_DATA].dashboards.items()):
        try:
            if dashboard.mode == MODE_STORAGE:
                result[url_path] = await dashboard.async_load(False)
            else:
                # Read here: its own loading misses changes of included files, and forcing it
                # tells every open browser that the dashboard changed.
                result[url_path] = await hass.async_add_executor_job(
                    _load_yaml_dashboard, dashboard.path, hass.config.config_dir
                )
        except ConfigNotFound:
            # Never edited, so made by Home Assistant.
            continue
        except HomeAssistantError, OSError:
            unreadable.append(url_path)
    return result, unreadable


def _load_yaml_dashboard(path: str, config_dir: str) -> dict[str, Any]:
    return load_yaml_dict(path, Secrets(Path(config_dir)))


async def async_rename_in_dashboards(
    hass: HomeAssistant, old: str, new: str
) -> tuple[int, list[str]]:
    """Rename the uses on dashboards kept by Home Assistant.

    Returns how many dashboards changed, and those that could not be.
    """
    changed = 0
    read = await _async_read_dashboards(hass)
    if read is None:
        # In recovery mode none could be looked at: say so rather than "none changed".
        return 0, ["dashboards: not read in recovery mode"] if hass.config.recovery_mode else []
    configs, unreadable = read
    failed = [f"{url_path or 'lovelace'}: could not be read" for url_path in unreadable]
    for url_path, config in configs.items():
        if old not in mentions(config):
            continue
        dashboard = hass.data[LOVELACE_DATA].dashboards.get(url_path)
        if dashboard is None or dashboard.mode != MODE_STORAGE:
            failed.append(url_path or "lovelace")
            continue
        try:
            # Read again with nothing awaited in between, so an edit made meanwhile is kept.
            latest = await dashboard.async_load(False)
            await dashboard.async_save(with_name(latest, old, new))
            changed += 1
        except HomeAssistantError:
            failed.append(url_path or "lovelace")
    return changed, failed
