"""Where tangrams are used: finding the places that name one, and giving them another name.

Dashboards are only read, never written: they belong to the user, who changes them.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import yaml
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util.yaml import Secrets, load_yaml_dict

# Home Assistant's own names, not an interface it promises: without them the cards and the Studio
# still work, and only what looks at the dashboards does not.
try:
    from homeassistant.components.lovelace import LOVELACE_DATA
    from homeassistant.components.lovelace.const import MODE_STORAGE, ConfigNotFound
except ImportError:  # pragma: no cover
    LOVELACE_DATA = None

# The same types as in src/studio/named.ts (tests/test_guards.py checks it).
USES = {"tangram", "custom:tangram-card", "custom:tangram-badge", "custom:tangram"}


# And as in `isUse` there: the action that opens a tangram as a pop-up, and the key that does so in
# an action of any other card.
POPUP_ACTION = "popup"
POPUP_KEY = "tangram_popup"


def _is_use(value: dict[str, Any], key: str | None = None) -> bool:
    """Whether this, under `key`, names a tangram that it puts here or opens.

    `type` can be anything: a parameter may have that name.
    """
    kind = value.get("type")
    return (
        (isinstance(kind, str) and kind in USES)
        or value.get("action") == POPUP_ACTION
        or key == POPUP_KEY
    )


def _extends(value: dict[str, Any]) -> bool:
    """Whether this is a tangram's definition that builds on another tangram."""
    return (
        "type" not in value
        and isinstance(value.get("tangram"), str)
        and isinstance(value.get("extends"), str)
    )


def mentions(value: Any, key: str | None = None) -> set[str]:
    """Return the ids of the tangrams named anywhere inside, one it extends among them."""
    if isinstance(value, list):
        return set().union(*map(mentions, value))
    if not isinstance(value, dict):
        return set()
    found = set().union(*(mentions(item, name) for name, item in value.items()))
    if _is_use(value, key) and isinstance(value.get("tangram"), str):
        found.add(value["tangram"])
    if _extends(value):
        found.add(value["extends"])
    return found


def _texts(value: Any, key: str = "") -> set[str]:
    """Return every text inside, but not what type of thing something is."""
    if isinstance(value, str):
        return set() if key in ("type", "domain") else {value}
    if isinstance(value, list):
        return set().union(*(_texts(item, key) for item in value))
    if isinstance(value, dict):
        return set().union(*(_texts(item, name) for name, item in value.items()))
    return set()


def given(value: Any) -> set[str]:
    """Return every text that could name a tangram through a parameter.

    A card may take the name of a part as a parameter, so what parameters offer, and what is given
    to them, may be a tangram's name. Which ones are is not worked out here: a text too many only
    keeps an old name working for longer, and one too few would break a card.
    """
    if isinstance(value, list):
        return set().union(*map(given, value))
    if not isinstance(value, dict):
        return set()
    found = set().union(*map(given, value.values()))
    for key in ("params", "tangram"):
        if isinstance(value.get(key), dict):
            found |= _texts(value[key])
    return found


def themes_in(value: Any) -> set[str]:
    """Return every name that a `theme:` has anywhere inside, and every word in its templates.

    One too many only keeps an earlier version for longer.
    """
    if isinstance(value, list):
        return set().union(*map(themes_in, value))
    if not isinstance(value, dict):
        return set()
    found = set().union(*map(themes_in, value.values()))
    # Another card's `theme:` may be anything.
    return found.union(*(re.findall(r"\w+", text) for text in _texts(value.get("theme"))))


def with_name(value: Any, old: str, new: str, key: str | None = None) -> Any:
    """Return a copy in which every use of one tangram names another."""
    if isinstance(value, list):
        return [with_name(item, old, new) for item in value]
    if not isinstance(value, dict):
        return value
    result = {name: with_name(item, old, new, name) for name, item in value.items()}
    if _is_use(value, key) and value.get("tangram") == old:
        result["tangram"] = new
    if _extends(value) and value["extends"] == old:
        result["extends"] = new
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

    def visit(node: yaml.Node | None, top: bool, key: str | None = None) -> None:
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
            plain = {name: scalars[name].value for name in ("type", "action") if name in scalars}
            wanted = top if own else _is_use(plain, key)
            if target is not None and target.value == old and wanted and id(target) not in seen:
                seen.add(id(target))
                spans.append((target.start_mark.index, target.end_mark.index))
            base = scalars.get("extends")
            if top and not own and base is not None and base.value == old and id(base) not in seen:
                seen.add(id(base))
                spans.append((base.start_mark.index, base.end_mark.index))
            if not own:
                for name, value in node.value:
                    visit(value, False, name.value if isinstance(name, yaml.ScalarNode) else None)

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
    if hass.config.recovery_mode or LOVELACE_DATA is None or LOVELACE_DATA not in hass.data:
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
