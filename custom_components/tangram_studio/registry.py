"""The tangram registry: YAML files and the tangrams made in the Studio."""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

import yaml
from homeassistant.auth.models import User
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import CALLBACK_TYPE, CoreState, Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.event import async_call_later
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
from homeassistant.util.file import write_utf8_file_atomic
from homeassistant.util.ulid import ulid_now
from homeassistant.util.yaml import parse_yaml

from .const import (
    ALIAS_CHECK_AFTER,
    ALIAS_CHECK_EVERY,
    ALIAS_STORAGE_KEY,
    KEPT_STORAGE_KEY,
    KEPT_UNUSED,
    STORAGE_KEY,
    THEME_STORAGE_KEY,
)
from .kept import BEFORE_FOLDER, KINDS, library_used, load_before, name_now
from .usage import async_dashboards, given, mentions, text_with_name, with_name

# As Home Assistant's lovelace component names it; written here, so that its moving stops nothing.
EVENT_LOVELACE_UPDATED = "lovelace_updated"

_LOGGER = logging.getLogger(__name__)

type Snapshot = dict[str, Any]

ID_PATTERN = re.compile(r"[a-z][a-z0-9_]*")
# The tangrams and themes that ship with the integration, read-only.
SHIPPED_FOLDER = Path(__file__).parent / "shipped"
HISTORY_FILE = "history.yaml"
THEMES_FOLDER = "themes"
# Names of the tangrams that ship; nothing else may take one.
SHIPPED_PREFIX = "std_"
MAX_DEFINITION = 256 * 1024
# Home Assistant sends no more than 254 levels, those around a definition among them.
MAX_LEVELS = 100
TOO_LARGE = f"the file is larger than {MAX_DEFINITION // 1024} KB, the most that is read"


def _theme_names(theme: str | list[str] | None) -> list[str]:
    """Return a theme as its names, each once: a card's `theme:` is one name or several."""
    names = [theme] if isinstance(theme, str) else theme or []
    return list(dict.fromkeys(names))


def _is_add_on(entry: dict[str, Any]) -> bool:
    """Whether a theme goes on top of a look, as against being one."""
    return entry["definition"].get("add_on") is True


def _without(people: dict[str, list[str]] | None, themes: list[str]) -> dict[str, list[str]]:
    """Who has which add-on, without these add-ons."""
    return {theme: users for theme, users in (people or {}).items() if theme not in themes}


def _as_theme(names: list[str]) -> str | list[str] | None:
    """Write names as a card's `theme:` is written: one on its own, and None for none."""
    return names if len(names) > 1 else names[0] if names else None


class TangramError(Exception):
    """A save or delete that was refused."""

    def __init__(self, code: str, message: str) -> None:
        """Code is for the Studio, message for the person using it."""
        super().__init__(message)
        self.code = code


def load_folder(folder: Path) -> Snapshot:
    """Read every tangram file, leaving out the themes folder. A bad file becomes an error entry and
    never hides the others.

    Blocking: run it in the executor. What is read is sent to every logged-in user, not only to
    administrators, so tags such as `!include`, `!env_var` and `!secret` are refused: they could
    show other files.
    """
    found, errors = _load_definitions(folder, "tangram", skip=THEMES_FOLDER)
    return {"tangrams": found, "errors": errors}


def load_themes(folder: Path) -> dict[str, Any]:
    """Read every theme file in a folder, as load_folder reads tangrams."""
    found, errors = _load_definitions(folder, "theme")
    return {"themes": found, "errors": errors}


def _load_definitions(
    folder: Path, key: str, skip: str | None = None
) -> tuple[dict[str, dict[str, Any]], list[dict[str, str]]]:
    found: dict[str, dict[str, Any]] = {}
    errors: list[dict[str, str]] = []

    files = [*folder.rglob("*.yaml"), *folder.rglob("*.yml")] if folder.is_dir() else []
    for path in sorted(files):
        parts = path.relative_to(folder).parts
        if any(part.startswith(".") for part in parts) or (len(parts) > 1 and parts[0] == skip):
            continue
        file = path.relative_to(folder).as_posix()
        text = b""
        try:
            with path.open("rb") as file_:
                text = file_.read(MAX_DEFINITION + 1)
            if len(text) > MAX_DEFINITION:
                raise ValueError(TOO_LARGE)
            if _has_tags(text):
                raise ValueError("tags such as !include, !env_var or !secret are not read here")
            definition = _plain_definition(_decoded(text))
            if not isinstance(definition, dict):
                raise ValueError("the file must contain a mapping")
            item_id = definition.get(key)
            if not isinstance(item_id, str) or not item_id:
                raise ValueError(f"missing '{key}: <id>'")
            if item_id in found:
                raise ValueError(
                    f"{key} '{item_id}' is already defined in {found[item_id]['file']}"
                )
        except OSError as err:
            errors.append({"file": file, "message": _os_message(err), key: _meant(path, text, key)})
        except (HomeAssistantError, TypeError, ValueError) as err:
            errors.append({"file": file, "message": str(err), key: _meant(path, text, key)})
        else:
            found[item_id] = {
                "file": file,
                "definition": definition,
                "revision": _revision(text, definition),
                "writable": _writable(path, text),
            }

    return found, errors


def _meant(path: Path, text: bytes, key: str) -> str:
    """The id a file that cannot be read is for: the one it starts with, or else its name.

    A tangram that ships is not used under that name meanwhile, as if the file were not there.
    """
    said = re.search(rf"^{key}:[ \t]*[\"']?([a-z][a-z0-9_]*)", text.decode(errors="ignore"), re.M)
    return said[1] if said else path.stem


def _plain_definition(text: str) -> Any:
    """Return the YAML text as plain JSON data, refusing what would be too large.

    The JSON round trip drops HA's annotated YAML types and rejects dates and the like.
    allow_nan: browsers cannot parse NaN or Infinity, so they are refused here.
    """
    try:
        return _read_definition(text)
    except RecursionError:
        raise ValueError("it is nested too deeply to be read") from None


def _read_definition(text: str) -> Any:
    try:
        node = yaml.compose(text, Loader=yaml.SafeLoader)
    except yaml.YAMLError:
        node = None  # parse_yaml says what is wrong
    if node is not None and _expanded_size(node) > MAX_DEFINITION:
        # Aliases (`*a`) repeat what they point at: a small file can stand for a huge one.
        raise ValueError(TOO_LARGE)
    plain = json.dumps(parse_yaml(_states_as_text(text, node)), allow_nan=False)
    if len(plain) > MAX_DEFINITION:
        raise ValueError(TOO_LARGE)
    read = json.loads(plain)
    _check_can_be_sent(read)
    return read


def _check_can_be_sent(value: Any, level: int = 0) -> None:
    """Refuse what Home Assistant cannot send to a page, which then would get no tangram at all."""
    if level > MAX_LEVELS:
        raise ValueError("it is nested too deeply to be read")
    if isinstance(value, dict):
        for key, item in value.items():
            _check_can_be_sent(key, level + 1)
            _check_can_be_sent(item, level + 1)
    elif isinstance(value, list):
        for item in value:
            _check_can_be_sent(item, level + 1)
    elif isinstance(value, int) and not -(2**63) <= value < 2**64:
        raise ValueError(f"the number {value} is too long: put it in quotes")
    elif isinstance(value, str) and not value.isascii():
        try:
            value.encode()
        except UnicodeEncodeError:
            raise ValueError("a text has half a character in it, such as \\ud83d") from None


# Where `on` and `off` are what a state or a variant is called.
NAMES_A_STATE = {"state", "state_not", "exclude_state", "variant_order"}


def _states_as_text(text: str, root: yaml.Node | None) -> str:
    """Put quotes around `on`, `off`, `yes` and `no` where they can only be meant as text.

    YAML 1.1, which Home Assistant reads, takes them for true and false: a `state: on` would never
    hold, and a variant called Off would be called false. A key is always text. An attribute's value
    may well be true or false, so beside an `attribute` they stay.
    """
    found: dict[int, yaml.Node] = {}
    seen: set[int] = set()

    def quote(node: yaml.Node) -> None:
        if isinstance(node, yaml.SequenceNode):
            for item in node.value:
                quote(item)
        elif (
            isinstance(node, yaml.ScalarNode)
            and node.style is None
            and node.tag == "tag:yaml.org,2002:bool"
            and node.value.lower() not in ("true", "false")
        ):
            # From its end: its start is that of an anchor before it (`&a on`).
            found[node.end_mark.index - len(node.value)] = node

    def visit(node: yaml.Node | None) -> None:
        if node is None or id(node) in seen:
            return
        seen.add(id(node))
        if isinstance(node, yaml.SequenceNode):
            for item in node.value:
                visit(item)
        elif isinstance(node, yaml.MappingNode):
            keys = {key.value for key, _ in node.value if isinstance(key, yaml.ScalarNode)}
            for key, value in node.value:
                quote(key)
                named = isinstance(key, yaml.ScalarNode) and key.value in NAMES_A_STATE
                if named and "attribute" not in keys:
                    quote(value)
                visit(value)

    visit(root)
    for start, node in sorted(found.items(), reverse=True):
        text = f'{text[:start]}"{node.value}"{text[node.end_mark.index :]}'
    return text


def _refuse_what_cannot_be_sent(definition: dict[str, Any]) -> None:
    try:
        _check_can_be_sent(definition)
    except ValueError as err:
        raise TangramError("invalid", str(err)) from None


def _expanded_size(root: yaml.Node) -> int:
    """About how many characters the YAML's data takes with every alias written out.

    Counted on the composed nodes, where an alias is the node it points at, so nothing is copied.
    """
    sizes: dict[int, int] = {}

    def size(node: yaml.Node) -> int:
        if id(node) in sizes:
            return sizes[id(node)]
        sizes[id(node)] = 0  # an alias inside the node it points at adds nothing
        if isinstance(node, yaml.ScalarNode):
            total = len(node.value) + 4
        elif isinstance(node, yaml.SequenceNode):
            total = 2 + sum(size(item) for item in node.value)
        else:
            total = 2 + sum(size(key) + size(value) for key, value in node.value)
        sizes[id(node)] = total
        return total

    return size(root)


def _os_message(err: OSError) -> str:
    """The reason alone: the whole error names the file's absolute path, which users may see."""
    return err.strerror or type(err).__name__


def _decoded(text: bytes) -> str:
    try:
        return text.decode()
    except UnicodeDecodeError:
        raise ValueError("the file is not saved as UTF-8 text") from None


def _has_tags(text: bytes) -> bool:
    """Whether YAML text has tags (`!include` and the like), as far as it can be read.

    What cannot be read to its end is not loaded either, and then the parser says what is wrong.
    """
    try:
        return any(isinstance(token, yaml.TagToken) for token in yaml.scan(text.decode()))
    except UnicodeDecodeError, yaml.YAMLError:
        return False


def _revision(text: bytes, definition: Any) -> str:
    return hashlib.sha256(text + json.dumps(definition).encode()).hexdigest()


def _writable(path: Path, text: bytes) -> bool:
    """Whether the Studio may write the file: one plain file, without `!include` and the like."""
    return not path.is_symlink() and not _has_tags(text)


def _parse(text: str, tangram_id: str) -> dict[str, Any]:
    """Return the definition in the text of a file, as load_folder would."""
    try:
        definition = _plain_definition(text)
    except (HomeAssistantError, TypeError, ValueError) as err:
        raise TangramError("invalid", str(err)) from err
    if not isinstance(definition, dict) or definition.get("tangram") != tangram_id:
        raise TangramError("invalid", f"the file must start as 'tangram: {tangram_id}'")
    return definition


SHIPPED_MESSAGE = "not used: names starting with std_ are for the tangrams that ship"


def _not_shipped(tangram_id: str) -> None:
    if tangram_id.startswith(SHIPPED_PREFIX):
        message = "the std_ tangrams cannot be changed; change the one without std_ in its name"
        raise TangramError("invalid", message)


def _load_shipped(folder: Path) -> dict[str, dict[str, Any]]:
    """The tangrams and themes that ship. An error in one is a bug of this integration."""
    tangrams, errors = _load_definitions(folder / "tangrams", "tangram")
    themes, theme_errors = _load_definitions(folder / THEMES_FOLDER, "theme")
    for error in errors + theme_errors:
        _LOGGER.error("shipped %s: %s", error["file"], error["message"])
    for entry in (*tangrams.values(), *themes.values()):
        entry["file"] = f"Shipped: {entry['file']}"
        entry["writable"] = False
    return {
        "tangrams": tangrams,
        "themes": themes,
        "history": _load_history(folder),
        "before": load_before(folder / BEFORE_FOLDER),
    }


def _load_history(folder: Path) -> dict[str, Any]:
    """The old names of the shipped tangrams and of what is in them; the frontend reads it."""
    try:
        history = yaml.safe_load((folder / HISTORY_FILE).read_text(encoding="utf-8"))
    except FileNotFoundError:
        return {}
    except (OSError, UnicodeDecodeError, yaml.YAMLError) as err:
        _LOGGER.error("shipped %s: %s", HISTORY_FILE, err)
        return {}
    return history if isinstance(history, dict) else {}


def _kept_state(
    seen: dict[str, Any], kept: dict[str, dict[str, int]], unused: dict[str, dict[str, str]]
) -> dict[str, dict[str, dict[str, Any]]]:
    """What is stored of the versions, without what is said of one that is no longer kept."""
    left = {
        kind: {k: since for k, since in ids.items() if k in kept.get(kind, {})}
        for kind, ids in unused.items()
    }
    return {"seen": seen, "kept": kept, **({"unused": left} if any(left.values()) else {})}


class TangramRegistry:
    """Holds the tangrams of files and of the Studio for the life of the Home Assistant run."""

    def __init__(self, hass: HomeAssistant, folder: Path, shipped: Path | None = None) -> None:
        """Start empty; call async_reload to load."""
        self._hass = hass
        self._folder = folder
        self._shipped_folder = shipped or SHIPPED_FOLDER
        # What ships with the integration: {"tangrams": {...}, "themes": {...}, "history": {...},
        # "before": {...}}
        self._shipped: dict[str, dict[str, Any]] = {"tangrams": {}, "themes": {}}
        self._theme_files: dict[str, Any] = {"themes": {}, "errors": []}
        # Within a major version of ours a store's version stays 1: an earlier release refuses any
        # other, so nobody could go back. What is added raises its minor_version at most.
        self._theme_store: Store[dict[str, Any]] = Store(hass, 1, THEME_STORAGE_KEY)
        # Made in the Studio, the global theme, and the add-ons of some people only:
        # {"themes": {id: {...}}, "global": id | None, "people": {id: [user id, ...]}}
        self._themes: dict[str, Any] | None = None
        self._store: Store[dict[str, dict[str, Any]]] = Store(hass, 1, STORAGE_KEY)
        self._lock = asyncio.Lock()
        self._files: Snapshot = {"tangrams": {}, "errors": []}
        # Made in the Studio: {id: {"revision": ..., "definition": ...}}
        self._managed: dict[str, dict[str, Any]] | None = None
        self._alias_store: Store[dict[str, str]] = Store(hass, 1, ALIAS_STORAGE_KEY)
        # Old names of renamed tangrams that places may still use: {old: current}
        self._aliases: dict[str, str] = {}
        self._kept_store: Store[dict[str, dict[str, dict[str, Any]]]] = Store(
            hass, 1, KEPT_STORAGE_KEY
        )
        # Which version of the library's was last here, and which is kept although there is a newer
        # one, as numbers from 1: {"seen": {"tangrams": {id: 2}, "themes": {}}, "kept": {...}}. And
        # since when nothing uses one that is kept: {"unused": {"tangrams": {id: "2027-..."}}}
        self._kept: dict[str, dict[str, dict[str, Any]]] = {}
        # Set for an integration added since versions are counted: it starts with what is new. One
        # from before that has the first version of everything.
        self.starts_new = False
        self._cancel_check: CALLBACK_TYPE | None = None
        # Whose tangrams have an entry of their own in the card picker, by the options.
        self._picker = {"mine": True, "library": False}
        self._stop_listening: CALLBACK_TYPE | None = None
        self._listeners: set[Callable[[Snapshot], None]] = set()
        # When Home Assistant started, after which every state counts as new. Not known where the
        # integration was added to one that runs already.
        self._started: str | None = None
        if hass.state is not CoreState.running:
            self._started = dt_util.utcnow().isoformat()
            hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, self._async_started)
        self.snapshot: Snapshot = {
            "tangrams": {},
            "errors": [],
            "shadowed": {},
            "aliases": {},
            "themes": {},
            "theme": None,
        }

    @callback
    def async_start(self) -> None:
        """Watch the dashboards, to free old names that nothing uses any more."""

        @callback
        def changed(_event: Event) -> None:
            self._check_later(ALIAS_CHECK_AFTER)

        self.async_stop()
        self._stop_listening = self._hass.bus.async_listen(EVENT_LOVELACE_UPDATED, changed)
        self._check_later(ALIAS_CHECK_AFTER)

    @callback
    def async_stop(self) -> None:
        """Stop watching."""
        for cancel in (self._stop_listening, self._cancel_check):
            if cancel:
                cancel()
        self._stop_listening = self._cancel_check = None

    async def async_reload(self) -> None:
        """Load the folder again and push the result to every subscriber."""
        async with self._lock:
            if self._managed is None:
                self._managed = await self._store.async_load() or {}
                self._aliases = await self._alias_store.async_load() or {}
                self._kept = await self._kept_store.async_load() or {}
                self._themes = await self._theme_store.async_load() or {
                    "themes": {},
                    "global": None,
                }
            # Read again each time, so that a reload shows a changed file while developing.
            self._shipped = await self._hass.async_add_executor_job(
                _load_shipped, self._shipped_folder
            )
            await self._load_files()
            await self._keep_what_is_used()
            self._publish()

    async def _keep_what_is_used(self) -> None:
        """After an update, keep what changed in the library and is used as it was."""
        now = {
            kind: {item_id: len(versions) + 1 for item_id, versions in ids.items()}
            for kind, ids in self._shipped["before"].items()
        }
        seen = self._by_name_now("seen")
        if not self._kept and self.starts_new:
            seen = now
        kept = {
            kind: {
                item_id: number
                for item_id, number in self._by_name_now("kept").get(kind, {}).items()
                if number < now[kind].get(item_id, 1)
            }
            for kind in KINDS
        }
        changed = {
            kind: {
                item_id: seen.get(kind, {}).get(item_id, 1)
                for item_id, number in now[kind].items()
                if seen.get(kind, {}).get(item_id, 1) < number and item_id not in kept[kind]
            }
            for kind in KINDS
        }
        if any(changed.values()):
            # Where that cannot be told, all of it is kept; what is not used is let go later.
            used = await self._library_used()
            for kind, ids in changed.items():
                kept[kind] |= {
                    item_id: number
                    for item_id, number in ids.items()
                    if used is None or item_id in used[kind]
                }
        state = _kept_state(now, kept, self._by_name_now("unused"))
        if state != self._kept:
            # A storage that cannot be written is no reason to load nothing; Store logs it.
            await self._kept_store.async_save(state)
            self._kept = state

    def _by_name_now(self, what: str) -> dict[str, dict[str, Any]]:
        """Return what is stored, a tangram that the library renamed by the name it has now."""
        stored = self._kept.get(what, {})
        tangrams = stored.get("tangrams", {})
        return {
            **stored,
            "tangrams": {name_now(k, self._shipped): value for k, value in tangrams.items()},
        }

    async def _write_kept(self, state: dict[str, dict[str, dict[str, Any]]]) -> None:
        await self._keep(self._kept_store, state)
        self._kept = state

    async def _library_used(self) -> dict[str, set[str]] | None:
        """Return what is used of the library, or None if not everything could be read."""
        state = self._themes or {}
        try:
            sources = await self._sources()
            if sources is None:
                return None
            used = library_used(
                sources,
                [*self._files["tangrams"], *(self._managed or {}), *self._aliases],
                [*_theme_names(state.get("global")), *(state.get("people") or {})],
                self._shipped,
            )
            used["themes"] -= {*self._theme_files["themes"], *(state.get("themes") or {})}
            return used
        except Exception:
            # Other cards' configuration is read here, which may be anything: never a reason for the
            # integration not to load.
            _LOGGER.exception("Could not tell what is used of the library")
            return None

    async def async_use_new(self, tangrams: list[str], themes: list[str]) -> None:
        """Take the new version of these, of which an earlier one was kept."""
        taken = {"tangrams": tangrams, "themes": themes}
        async with self._lock:
            kept = {
                kind: {k: v for k, v in ids.items() if k not in taken[kind]}
                for kind, ids in self._kept.get("kept", {}).items()
            }
            await self._write_kept(
                _kept_state(self._kept.get("seen", {}), kept, self._kept.get("unused", {}))
            )
            self._publish()

    async def _load_files(self) -> None:
        self._files = await self._hass.async_add_executor_job(load_folder, self._folder)
        self._theme_files = await self._hass.async_add_executor_job(
            load_themes, self._folder / THEMES_FOLDER
        )
        for error in self._files["errors"]:
            _LOGGER.error("tangram/%s: %s", error["file"], error["message"])
        for error in self._theme_files["errors"]:
            _LOGGER.error("tangram/%s/%s: %s", THEMES_FOLDER, error["file"], error["message"])

    async def async_save(self, definition: dict[str, Any], revision: str | None) -> str:
        """Store a tangram made in the Studio; returns its new revision.

        Without a revision it must be new; with one, it must still be what the editor started from.
        """
        tangram_id = definition.get("tangram")
        if not isinstance(tangram_id, str) or not ID_PATTERN.fullmatch(tangram_id):
            raise TangramError("invalid", "the id must be lower case letters, digits and _")
        if len(json.dumps(definition)) > MAX_DEFINITION:
            raise TangramError("invalid", "the tangram is too large")
        _refuse_what_cannot_be_sent(definition)
        _not_shipped(tangram_id)
        async with self._lock:
            managed = self._managed or {}
            current = managed.get(tangram_id)
            if tangram_id in self._files["tangrams"]:
                file = self._files["tangrams"][tangram_id]["file"]
                raise TangramError("exists", f"'{tangram_id}' is defined in {file}")
            if revision is None and current is not None:
                raise TangramError("exists", f"there already is a tangram '{tangram_id}'")
            if revision is None:
                await self._free(tangram_id)
            if revision is not None and (current is None or current["revision"] != revision):
                raise TangramError("conflict", f"'{tangram_id}' was changed or deleted meanwhile")
            entry = {"revision": ulid_now(), "definition": definition}
            await self._write({**managed, tangram_id: entry})
            return entry["revision"]

    async def async_delete(self, tangram_id: str, revision: str) -> None:
        """Delete a tangram made in the Studio. Files are never touched."""
        _not_shipped(tangram_id)
        async with self._lock:
            managed = dict(self._managed or {})
            if tangram_id not in managed or managed[tangram_id]["revision"] != revision:
                raise TangramError("conflict", f"'{tangram_id}' was changed or deleted meanwhile")
            del managed[tangram_id]
            await self._write(managed)
            if tangram_id not in self._files["tangrams"]:
                aliases = {k: v for k, v in self._aliases.items() if v != tangram_id}
                await self._write_aliases(aliases)

    async def async_read_file(self, tangram_id: str) -> dict[str, str]:
        """Return the text of a tangram's file and the revision it belongs to."""
        async with self._lock:
            _, text = await self._read(tangram_id)
            return {"text": text, "revision": self._files["tangrams"][tangram_id]["revision"]}

    async def async_save_file(
        self, tangram_id: str, text: str, revision: str, expected: dict[str, Any] | None
    ) -> str:
        """Write the text of a tangram's file; returns its new revision.

        With expected, it is refused unless the text says exactly that.
        """
        if len(text.encode()) > MAX_DEFINITION:
            raise TangramError("invalid", "the file is too large")
        definition = _parse(text, tangram_id)
        if _has_tags(text.encode()):
            raise TangramError("invalid", "tags such as !include cannot be written from here")
        if expected is not None and definition != expected:
            raise TangramError("invalid", "the file would not say what the editor shows")
        async with self._lock:
            path, _ = await self._read(tangram_id, revision)
            await self._write_text(path, text)
            await self._load_files()
            self._publish()
            return self._files["tangrams"][tangram_id]["revision"]

    async def _read(self, tangram_id: str, revision: str | None = None) -> tuple[Path, str]:
        """Return a tangram's file and its text, if it is still what was loaded."""
        entry = self._files["tangrams"].get(tangram_id)
        if entry is None:
            raise TangramError("conflict", f"there is no file that defines '{tangram_id}'")
        if not entry["writable"]:
            raise TangramError("invalid", f"{entry['file']} can only be changed by hand")
        path = self._folder / entry["file"]
        try:
            raw = await self._hass.async_add_executor_job(path.read_bytes)
        except OSError as err:
            raise TangramError("conflict", f"{entry['file']}: {_os_message(err)}") from err
        if _revision(raw, entry["definition"]) != entry["revision"]:
            message = f"{entry['file']} was changed on disk; reload the tangrams first"
            raise TangramError("conflict", message)
        if revision is not None and revision != entry["revision"]:
            raise TangramError("conflict", f"{entry['file']} was changed meanwhile")
        return path, raw.decode()

    async def _write_text(self, path: Path, text: str) -> None:
        def write() -> None:
            if path.is_symlink() or not path.resolve().is_relative_to(self._folder.resolve()):
                raise TangramError("invalid", "the file is not in the tangram folder")
            mode = path.stat().st_mode
            write_utf8_file_atomic(str(path), text.encode(), mode="wb")
            path.chmod(mode)

        try:
            await self._hass.async_add_executor_job(write)
        except OSError as err:
            raise TangramError("failed", f"{path.name}: {_os_message(err)}") from err
        except HomeAssistantError as err:
            raise TangramError("failed", f"{path.name} could not be written") from err

    async def async_rename(
        self, tangram_id: str, new_id: str, revision: str, update: bool
    ) -> dict[str, Any]:
        """Give a tangram another id. The old one keeps working for as long as something uses it.

        With update, every place that can be changed is changed to the new id.
        """
        if not ID_PATTERN.fullmatch(new_id):
            raise TangramError("invalid", "the id must be lower case letters, digits and _")
        _not_shipped(tangram_id)
        _not_shipped(new_id)
        async with self._lock:
            managed = dict(self._managed or {})
            files = self._files["tangrams"]
            if new_id in files or new_id in managed:
                raise TangramError("exists", f"there already is a tangram '{new_id}'")
            if new_id in self._extended(tangram_id):
                message = f"'{tangram_id}' extends '{new_id}', so it cannot take its name"
                raise TangramError("invalid", message)
            if self._aliases.get(new_id) != tangram_id:
                await self._free(new_id)
            aliases = {
                old: new_id if target == tangram_id else target
                for old, target in self._aliases.items()
                if old != new_id
            }
            aliases[tangram_id] = new_id

            # The alias comes first: until the tangram has its new id it has no effect.
            if tangram_id in files:
                if tangram_id in managed:
                    message = "delete the Studio's copy of this tangram first"
                    raise TangramError("exists", message)
                path, text = await self._read(tangram_id, revision)
                renamed = text_with_name(text, tangram_id, new_id, own=True)
                expected = {**files[tangram_id]["definition"], "tangram": new_id}
                if _parse(renamed, new_id) != expected:
                    raise TangramError("invalid", "this file can only be renamed by hand")
                async with self._aliases_first(aliases):
                    await self._write_text(path, renamed)
                await self._load_files()
            else:
                if tangram_id not in managed or managed[tangram_id]["revision"] != revision:
                    message = f"'{tangram_id}' was changed or deleted meanwhile"
                    raise TangramError("conflict", message)
                entry = managed.pop(tangram_id)
                definition = {**entry["definition"], "tangram": new_id}
                managed[new_id] = {"revision": ulid_now(), "definition": definition}
                async with self._aliases_first(aliases):
                    await self._keep(self._store, managed)
                self._managed = managed
            # Cards follow the alias from here on, whatever happens to the rest.
            self._publish()

            failed: list[str] = []
            changed = 0
            if update:
                # Tangrams only: dashboards are the user's, and keep working through the alias.
                # Also the places that still use an even older name.
                for old in [old for old, target in aliases.items() if target == new_id]:
                    more, not_changed = await self._rename_uses(old, new_id)
                    changed += more
                    failed += [name for name in not_changed if name not in failed]
                self._publish()
        self._check_later(ALIAS_CHECK_AFTER)
        return {"changed": changed, "failed": failed}

    def _extended(self, tangram_id: str) -> set[str]:
        """Return every id a tangram extends, at any depth."""
        found: set[str] = set()
        every = {**(self._managed or {}), **self._files["tangrams"]}
        while entry := every.get(tangram_id):
            name = entry["definition"].get("extends")
            tangram_id = self._aliases.get(name, name) if isinstance(name, str) else ""
            if not tangram_id or tangram_id in found:
                break
            found.add(tangram_id)
        return found

    async def _rename_uses(self, old: str, new: str) -> tuple[int, list[str]]:
        changed = 0
        failed: list[str] = []
        managed = dict(self._managed or {})
        for tangram_id, entry in managed.items():
            if old in mentions(entry["definition"]):
                definition = with_name(entry["definition"], old, new)
                managed[tangram_id] = {"revision": ulid_now(), "definition": definition}
                changed += 1
        if managed != self._managed:
            try:
                await self._keep(self._store, managed)
                self._managed = managed
            except TangramError as err:
                changed = 0
                failed.append(str(err))
        for tangram_id, entry in list(self._files["tangrams"].items()):
            if old not in mentions(entry["definition"]):
                continue
            try:
                path, text = await self._read(tangram_id)
                renamed = text_with_name(text, old, new, own=False)
                if _parse(renamed, tangram_id) != with_name(entry["definition"], old, new):
                    raise TangramError("invalid", "this file can only be changed by hand")
                await self._write_text(path, renamed)
                changed += 1
            except TangramError as err:
                failed.append(f"{entry['file']}: {err}")
        await self._load_files()
        return changed, failed

    async def _used(self) -> set[str] | None:
        """Return every id that is used anywhere, or None if not everything could be read.

        Among them is any text that a parameter offers or is given, as it may name one.
        """
        sources = await self._sources()
        if sources is None:
            return None
        return set().union(*map(mentions, sources), *map(given, sources))

    async def _sources(self) -> list[Any] | None:
        """Return every dashboard and everyone's own tangrams, or None if one could not be read."""
        dashboards = await async_dashboards(self._hass)
        files = await self._hass.async_add_executor_job(load_folder, self._folder)
        if dashboards is None or files["errors"]:
            return None
        return [
            *dashboards.values(),
            *(entry["definition"] for entry in files["tangrams"].values()),
            *(entry["definition"] for entry in (self._managed or {}).values()),
        ]

    async def _free(self, tangram_id: str) -> None:
        """Make an old name available for another tangram, if nothing uses it."""
        target = self._aliases.get(tangram_id)
        if target is None:
            return
        exists = target in self._files["tangrams"] or target in (self._managed or {})
        used = await self._used() if exists else set()
        if used is None or tangram_id in used:
            message = f"'{tangram_id}' is an old name of '{target}' that is still used"
            raise TangramError("exists", message)
        await self._write_aliases({k: v for k, v in self._aliases.items() if k != tangram_id})

    async def async_free_unused(self) -> None:
        """Drop the old names, and the library's old versions, that nothing uses any more."""
        async with self._lock:
            if self._keeps:
                await self._free_kept()
            if not self._aliases:
                return
            used = await self._used()
            if used is None:
                return
            aliases = {old: target for old, target in self._aliases.items() if old in used}
            if aliases != self._aliases:
                await self._write_aliases(aliases)
                self._publish()

    @property
    def _keeps(self) -> bool:
        """Whether anything of the library is kept as it was."""
        return any(self._kept.get("kept", {}).values())

    async def _free_kept(self) -> None:
        """Let go of what nothing has used for a while; a card may be away only for a moment."""
        used = await self._library_used()
        if used is None:
            return
        now = dt_util.utcnow()
        before = (now - KEPT_UNUSED).isoformat()
        since = self._kept.get("unused", {})
        unused = {
            kind: {
                k: since.get(kind, {}).get(k, now.isoformat()) for k in ids if k not in used[kind]
            }
            for kind, ids in self._kept["kept"].items()
        }
        kept = {
            kind: {k: v for k, v in ids.items() if unused[kind].get(k, now.isoformat()) > before}
            for kind, ids in self._kept["kept"].items()
        }
        state = _kept_state(self._kept["seen"], kept, unused)
        if state != self._kept:
            await self._write_kept(state)
            self._publish()

    @callback
    def _check_later(self, delay: int) -> None:
        if self._cancel_check:
            self._cancel_check()
            self._cancel_check = None
        if self._stop_listening is None or not (self._aliases or self._keeps):
            return

        async def check(_now: datetime) -> None:
            self._cancel_check = None
            await self.async_free_unused()
            if self._cancel_check is None:
                self._check_later(ALIAS_CHECK_EVERY)

        self._cancel_check = async_call_later(self._hass, delay, check)

    async def _write_aliases(self, aliases: dict[str, str]) -> None:
        if aliases != self._aliases:
            await self._keep(self._alias_store, aliases)
            self._aliases = aliases

    @asynccontextmanager
    async def _aliases_first(self, aliases: dict[str, str]) -> AsyncIterator[None]:
        """Write the old names before a rename, and put them back when the rename fails."""
        before = self._aliases
        await self._write_aliases(aliases)
        try:
            yield
        except TangramError:
            self._aliases = before
            await self._alias_store.async_save(before)
            raise

    async def _keep(self, store: Store[Any], data: dict[str, Any]) -> None:
        """Write data to Home Assistant's storage, and make sure that it is there.

        Its own save only logs a failed write, such as on a full disk: what was changed would seem
        saved until the next restart. While Home Assistant stops, it writes at the very end.
        """
        await store.async_save(data)
        if self._hass.state is CoreState.stopping:
            return
        if await Store(self._hass, store.version, store.key).async_load() != data:
            message = "Home Assistant could not write it to its storage; its log says why"
            raise TangramError("failed", message)

    async def async_forget(self) -> None:
        """Delete everything made in the Studio. Files are never touched."""
        async with self._lock:
            await self._store.async_remove()
            await self._alias_store.async_remove()
            await self._theme_store.async_remove()
            await self._kept_store.async_remove()
            self._managed = {}
            self._aliases = {}
            self._kept = {}
            self._themes = {"themes": {}, "global": None}
            self._publish()

    async def _write(self, managed: dict[str, dict[str, Any]]) -> None:
        await self._keep(self._store, managed)
        self._managed = managed
        self._publish()

    def _library(self, kind: str) -> dict[str, dict[str, Any]]:
        """The library's tangrams or themes, each the new one or one that is kept."""
        kept = self._kept.get("kept", {}).get(kind, {})
        before = self._shipped.get("before", {}).get(kind, {})
        return {
            item_id: {
                **entry,
                "origin": "shipped",
                **(
                    {
                        "definition": before[item_id][kept[item_id] - 1]["definition"],
                        # What only the new one takes is no mistake in a card of the library.
                        "earlier": True,
                    }
                    if item_id in kept
                    else {}
                ),
            }
            for item_id, entry in self._shipped[kind].items()
        }

    def _newer(self) -> dict[str, dict[str, Any]]:
        """The new version of each that is used and kept as it was, with what changed since."""
        unused = self._kept.get("unused", {})
        return {
            kind: {
                item_id: {
                    "definition": self._shipped[kind][item_id]["definition"],
                    "changed": [
                        one["changed"]
                        for one in self._shipped["before"][kind][item_id][number - 1 :]
                    ],
                }
                for item_id, number in ids.items()
                if item_id not in unused.get(kind, {})
            }
            for kind, ids in self._kept.get("kept", {}).items()
        }

    def _all_themes(self) -> tuple[dict[str, Any], list[dict[str, str]]]:
        """Shipped, file and Studio themes together; a file wins, then one made in the Studio.

        So a theme that a later release ships never takes the place of somebody's own.
        """
        themes: dict[str, Any] = {}
        errors = [
            {**error, "file": f"{THEMES_FOLDER}/{error['file']}"}
            for error in self._theme_files["errors"]
        ]
        made = sorted(((self._themes or {}).get("themes") or {}).items())
        sources = [
            *(
                (theme_id, {**entry, "file": f"{THEMES_FOLDER}/{entry['file']}", "origin": "file"})
                for theme_id, entry in self._theme_files["themes"].items()
            ),
            *(
                (theme_id, {**entry, "file": f"Studio: {theme_id}", "origin": "studio"})
                for theme_id, entry in made
            ),
        ]
        for theme_id, entry in sources:
            if theme_id in themes:
                message = f"not used, because {themes[theme_id]['file']} defines '{theme_id}' too"
                errors.append({"file": entry["file"], "message": message})
            else:
                themes[theme_id] = entry
        return {**self._library("themes"), **themes}, errors

    async def async_save_theme(self, definition: dict[str, Any], revision: str | None) -> str:
        """Store a theme made in the Studio; returns its new revision, as async_save does."""
        theme_id = definition.get("theme")
        if not isinstance(theme_id, str) or not ID_PATTERN.fullmatch(theme_id):
            raise TangramError("invalid", "the id must be lower case letters, digits and _")
        if len(json.dumps(definition)) > MAX_DEFINITION:
            raise TangramError("invalid", "the theme is too large")
        _refuse_what_cannot_be_sent(definition)
        async with self._lock:
            state = self._themes or {"themes": {}, "global": None}
            made = dict(state.get("themes") or {})
            current = made.get(theme_id)
            taken = theme_id in self._shipped["themes"] and current is None
            if taken or theme_id in self._theme_files["themes"]:
                raise TangramError("exists", f"there already is a theme '{theme_id}'")
            if revision is None and current is not None:
                raise TangramError("exists", f"there already is a theme '{theme_id}'")
            if revision is not None and (current is None or current["revision"] != revision):
                raise TangramError("conflict", f"'{theme_id}' was changed or deleted meanwhile")
            made[theme_id] = {"revision": ulid_now(), "definition": definition}
            state = {**state, "themes": made}
            if definition.get("add_on") is not True:
                # A look is everyone's.
                state["people"] = _without(state.get("people"), [theme_id])
            await self._write_themes(state)
            return made[theme_id]["revision"]

    async def async_delete_theme(self, theme_id: str, revision: str) -> None:
        """Delete a theme made in the Studio; it is no longer used everywhere either."""
        async with self._lock:
            state = self._themes or {"themes": {}, "global": None}
            made = dict(state.get("themes") or {})
            if theme_id not in made or made[theme_id]["revision"] != revision:
                raise TangramError("conflict", f"'{theme_id}' was changed or deleted meanwhile")
            del made[theme_id]
            chosen = [name for name in _theme_names(state.get("global")) if name != theme_id]
            await self._write_themes(
                {
                    "themes": made,
                    "global": _as_theme(chosen),
                    "people": _without(state.get("people"), [theme_id]),
                }
            )

    async def async_set_global_theme(self, theme: str | list[str] | None) -> None:
        """Choose the theme of every tangram card, or none: a name, or a list as a card's."""
        names = _theme_names(theme)
        async with self._lock:
            for name in names:
                if name not in self.snapshot["themes"]:
                    raise TangramError("invalid", f"there is no theme '{name}'")
            state = self._themes or {"themes": {}, "global": None}
            # What everyone has is no longer for some people only.
            people = _without(state.get("people"), names)
            await self._write_themes({**state, "global": _as_theme(names), "people": people})

    async def async_set_theme_people(self, theme: str, users: list[str]) -> None:
        """Put an add-on on every tangram card of these users only; with none, of nobody."""
        async with self._lock:
            entry = self.snapshot["themes"].get(theme)
            if entry is None or not _is_add_on(entry):
                raise TangramError("invalid", f"there is no add-on '{theme}'")
            for user in users:
                if await self._hass.auth.async_get_user(user) is None:
                    raise TangramError("invalid", "there is no such user")
            state = self._themes or {"themes": {}, "global": None}
            chosen = [name for name in _theme_names(state.get("global")) if name != theme]
            people = _without(state.get("people"), [theme])
            if users:
                people[theme] = list(dict.fromkeys(users))
            await self._write_themes({**state, "global": _as_theme(chosen), "people": people})

    async def _write_themes(self, state: dict[str, Any]) -> None:
        await self._keep(self._theme_store, state)
        self._themes = state
        self._publish()

    @callback
    def _async_started(self, _event: Event) -> None:
        """Note when everything was set up, and say so to the pages that are open."""
        self._started = dt_util.utcnow().isoformat()
        self._publish()

    def _publish(self) -> None:
        """Put files and the Studio's tangrams together. A file wins; nothing is lost."""
        tangrams = self._library("tangrams")
        errors = list(self._files["errors"])
        shadowed: dict[str, Any] = {}
        for tangram_id, entry in self._files["tangrams"].items():
            if tangram_id.startswith(SHIPPED_PREFIX):
                errors.append({"file": entry["file"], "message": SHIPPED_MESSAGE})
            else:
                tangrams[tangram_id] = {**entry, "origin": "file"}
        for tangram_id, entry in sorted((self._managed or {}).items()):
            managed = {"file": f"Studio: {tangram_id}", "origin": "studio", **entry}
            if tangram_id.startswith(SHIPPED_PREFIX):
                errors.append({"file": managed["file"], "message": SHIPPED_MESSAGE})
            elif tangram_id in tangrams:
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
        # A tangram of that name, or no tangram to stand for: then it is not an alias.
        aliases = {
            old: target
            for old, target in self._aliases.items()
            if old not in tangrams and target in tangrams
        }
        themes, theme_errors = self._all_themes()
        chosen = _theme_names((self._themes or {}).get("global"))
        self.snapshot = {
            "tangrams": tangrams,
            "errors": errors + theme_errors,
            "shadowed": shadowed,
            "aliases": aliases,
            "history": self._shipped.get("history", {}),
            "themes": themes,
            "theme": _as_theme([name for name in chosen if name in themes]),
            **({"started": self._started} if self._started else {}),
            # Chosen for every card, and gone since: with an update, or with its file.
            "missing_themes": [name for name in chosen if name not in themes],
            "picker": self._picker,
        }
        for listener in list(self._listeners):
            listener(self.snapshot)

    @callback
    def async_show_in_picker(self, *, mine: bool, library: bool) -> None:
        """Say whose tangrams the card picker lists, to every open page too."""
        picker = {"mine": mine, "library": library}
        if picker != self._picker:
            self._picker = picker
            self._publish()

    @callback
    def async_snapshot_for(self, user: User) -> Snapshot:
        """The snapshot as one user gets it: with their own add-ons, and only an administrator is
        told who else has which."""
        themes = self.snapshot["themes"]
        people = {
            theme: users
            for theme, users in ((self._themes or {}).get("people") or {}).items()
            if theme in themes and _is_add_on(themes[theme])
        }
        own = [theme for theme, users in people.items() if user.id in users]
        return {
            **self.snapshot,
            "own_add_ons": own,
            **({"theme_people": people} if user.is_admin else {}),
            **({"newer": self._newer()} if user.is_admin and self._keeps else {}),
        }

    @callback
    def async_subscribe(self, listener: Callable[[Snapshot], None]) -> Callable[[], None]:
        """Call listener on every change; returns the unsubscribe function."""
        self._listeners.add(listener)
        return lambda: self._listeners.discard(listener)
