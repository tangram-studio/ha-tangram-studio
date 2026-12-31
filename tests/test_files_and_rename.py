"""Writing tangram files, renaming, and old names that live only while they are used."""

from datetime import timedelta
from pathlib import Path

import pytest
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import async_fire_time_changed

from custom_components.tangram_studio.const import (
    ALIAS_CHECK_AFTER,
    ALIAS_STORAGE_KEY,
    CONF_DELETE,
    CONF_PICKER_LIBRARY,
    CONF_PICKER_MINE,
    DATA_REGISTRY,
    DOMAIN,
    STORAGE_KEY,
)
from custom_components.tangram_studio.registry import TangramError, TangramRegistry
from custom_components.tangram_studio.usage import given, mentions, text_with_name, with_name

from .test_init import _add_entry

TEXT = """# A comment that must live.
tangram: lamp   # and this one
level: card
render: { type: button,   entity: light.a }
"""
USER = """# Uses lamp
tangram: pair
level: section
render:
  type: section
  cards:
    - { type: tangram, tangram: lamp }   # lamp one
    - type: ha_card
      card: {type: markdown, tangram: lamp, content: "tangram: lamp"}
"""


@pytest.fixture
async def client(hass: HomeAssistant, hass_ws_client, tmp_path: Path):
    """Two files and an administrator's connection."""
    hass.config.config_dir = str(tmp_path)
    (tmp_path / "tangram").mkdir()
    (tmp_path / "tangram" / "lamp.yaml").write_text(TEXT)
    (tmp_path / "tangram" / "pair.yaml").write_text(USER)
    await _add_entry(hass)
    return await hass_ws_client(hass)


async def _call(client, kind: str, **data):
    await client.send_json_auto_id(
        {"type": kind if "/" in kind else f"tangram_studio/{kind}"} | data
    )
    return await client.receive_json()


def _entry(hass: HomeAssistant, tangram_id: str):
    return hass.data[DATA_REGISTRY].snapshot["tangrams"].get(tangram_id)


def _aliases(hass: HomeAssistant):
    return hass.data[DATA_REGISTRY].snapshot["aliases"]


async def _later(hass: HomeAssistant, seconds: int = ALIAS_CHECK_AFTER + 1) -> None:
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=seconds))
    await hass.async_block_till_done(wait_background_tasks=True)


async def _dashboard(hass: HomeAssistant, client, tangram: str) -> None:
    card = {"type": "custom:tangram-card", "tangram": tangram}
    config = {"views": [{"cards": [{"type": "vertical-stack", "cards": [card]}]}]}
    assert (await _call(client, "lovelace/config/save", config=config))["success"]


async def _dashboard_names(hass: HomeAssistant) -> set[str]:
    return mentions(await hass.data[LOVELACE_DATA].dashboards[None].async_load(False))


async def test_write_file_exactly(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """The text is written as it is; permissions stay; stale and lying writes are refused."""
    path = tmp_path / "tangram" / "lamp.yaml"
    path.chmod(0o640)
    read = (await _call(client, "read_file", tangram="lamp"))["result"]
    assert read["text"] == TEXT
    new = TEXT.replace("light.a", "light.b") + "\r\n# tail"
    old = {"tangram": "lamp", "text": new, "revision": read["revision"]}
    lying = await _call(client, "save_file", **old, definition={"tangram": "lamp"})
    assert lying["error"]["code"] == "invalid"
    assert path.read_text() == TEXT
    assert (await _call(client, "save_file", **old))["success"]
    assert path.read_bytes() == new.encode()
    assert path.stat().st_mode & 0o777 == 0o640
    assert _entry(hass, "lamp")["definition"]["render"]["entity"] == "light.b"
    assert (await _call(client, "save_file", **old))["error"]["code"] == "conflict"


async def test_changed_on_disk(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A file edited elsewhere is never overwritten."""
    revision = _entry(hass, "lamp")["revision"]
    path = tmp_path / "tangram" / "lamp.yaml"
    path.write_text(TEXT + "# mine\n")
    result = await _call(client, "save_file", tangram="lamp", text=TEXT, revision=revision)
    assert result["error"]["code"] == "conflict"
    assert path.read_text().endswith("# mine\n")


@pytest.mark.parametrize(
    "text",
    [
        "tangram: other\n",
        "tangram: [\n",
        "- a\n",
        "tangram: lamp\nx: !include ../secrets.yaml\n",
        "tangram: lamp\nx: !secret a\n",
        "tangram: lamp\nx: 2026-01-01\n",
    ],
)
async def test_bad_text_is_refused(hass: HomeAssistant, client, tmp_path: Path, text) -> None:
    """Nothing is written that would not load, or that reaches outside the file."""
    revision = _entry(hass, "lamp")["revision"]
    result = await _call(client, "save_file", tangram="lamp", text=text, revision=revision)
    assert result["error"]["code"] == "invalid"
    assert (tmp_path / "tangram" / "lamp.yaml").read_text() == TEXT


async def test_included_and_linked_files_are_not_writable(
    hass: HomeAssistant, client, tmp_path: Path
) -> None:
    """Only plain files in the folder are; a file with tags is not read at all."""
    folder = tmp_path / "tangram"
    (tmp_path / "part.txt").write_text("type: button\n")
    (tmp_path / "outside.yaml").write_text("tangram: linked\n")
    (folder / "inc.yaml").write_text("tangram: inc\nrender: !include ../part.txt\n")
    (folder / "linked.yaml").symlink_to(tmp_path / "outside.yaml")
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    assert _entry(hass, "inc") is None
    errors = hass.data[DATA_REGISTRY].snapshot["errors"]
    assert [e["file"] for e in errors] == ["inc.yaml"]
    assert "!include" in errors[0]["message"]
    assert _entry(hass, "linked")["writable"] is False
    read = await _call(client, "read_file", tangram="linked")
    assert read["error"]["code"] == "invalid"


def test_a_tangram_that_an_action_opens_is_used() -> None:
    """A pop-up's, from a card of ours and from any other card."""
    ours = {"action": "popup", "tangram": "a", "params": {}}
    other = {"action": "fire-dom-event", "tangram_popup": {"tangram": "b"}}
    card = {"type": "tile", "tap_action": other, "hold_action": ours}
    assert mentions({"cards": [card]}) == {"a", "b"}
    assert mentions({"action": "navigate", "tangram": "a"}) == set()
    changed = with_name(with_name(card, "a", "x"), "b", "y")
    assert mentions(changed) == {"x", "y"}
    text = (
        "one: { action: popup, tangram: a } # kept\n"
        "two: { action: fire-dom-event, tangram_popup: { tangram: a } }\n"
        "three: { tangram: a }\n"
    )
    assert text_with_name(text, "a", "x", own=False) == text.replace(
        "popup, tangram: a", "popup, tangram: x"
    ).replace("{ tangram: a } }", "{ tangram: x } }")


@pytest.mark.parametrize(
    "action",
    [
        {"action": "popup", "tangram": "lamp"},
        {"action": "fire-dom-event", "tangram_popup": {"tangram": "lamp"}},
    ],
)
async def test_an_old_name_lives_while_an_action_opens_it(
    hass: HomeAssistant, client, action: dict
) -> None:
    """What only a tap opens is used too."""
    views = [{"cards": [{"type": "tile", "entity": "light.a", "tap_action": action}]}]
    await hass.data[LOVELACE_DATA].dashboards[None].async_save({"views": views})
    revision = _entry(hass, "lamp")["revision"]
    assert (await _call(client, "rename", tangram="lamp", to="bulb", revision=revision))["success"]
    await _later(hass)
    assert _aliases(hass) == {"lamp": "bulb"}


def test_rename_in_text_leaves_the_rest() -> None:
    """Only real uses change, quoting names that YAML would not read as text."""
    out = text_with_name(USER, "lamp", "on", own=False)
    assert out == USER.replace("tangram: lamp }", 'tangram: "on" }')
    assert text_with_name(TEXT, "lamp", "bulb", own=True) == TEXT.replace(
        "tangram: lamp", "tangram: bulb"
    )
    assert text_with_name("a: &x {type: tangram, tangram: 'a'}\nb: *x\n", "a", "b", False) == (
        "a: &x {type: tangram, tangram: b}\nb: *x\n"
    )


async def test_too_large_files_are_not_read(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """Neither a huge file nor one whose aliases stand for a huge one; anchors still work."""
    folder = tmp_path / "tangram"
    (folder / "huge.yaml").write_text("tangram: huge\nx: '" + "a" * 300_000 + "'\n")
    bomb = ["tangram: bomb", "a0: &a0 [" + ", ".join(["xxxxxxxx"] * 10) + "]"]
    bomb += [f"a{i}: &a{i} [" + ", ".join([f"*a{i - 1}"] * 10) + "]" for i in range(1, 9)]
    (folder / "bomb.yaml").write_text("\n".join(bomb) + "\n")
    (folder / "anchors.yaml").write_text("tangram: anchors\na: &a {x: 1}\nb: *a\n")
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    errors = {e["file"]: e["message"] for e in hass.data[DATA_REGISTRY].snapshot["errors"]}
    assert set(errors) == {"huge.yaml", "bomb.yaml"}
    assert all("larger than 256 KB" in message for message in errors.values())
    assert _entry(hass, "anchors")["definition"]["b"] == {"x": 1}
    saved = await _call(
        client,
        "save_file",
        tangram="anchors",
        text="\n".join(bomb).replace("tangram: bomb", "tangram: anchors"),
        revision=_entry(hass, "anchors")["revision"],
    )
    assert "larger than" in saved["error"]["message"]


async def test_unreadable_files_do_not_show_paths(
    hass: HomeAssistant, client, tmp_path: Path
) -> None:
    """Everyone sees the errors, so they name the file within the folder, never where it lives."""
    path = tmp_path / "tangram" / "secret.yaml"
    path.write_text("tangram: secret\n")
    path.chmod(0)
    try:
        await hass.services.async_call(DOMAIN, "reload", blocking=True)
    finally:
        path.chmod(0o600)
    errors = hass.data[DATA_REGISTRY].snapshot["errors"]
    if not errors:
        pytest.skip("run as root: the file stayed readable")
    assert errors == [{"file": "secret.yaml", "message": "Permission denied", "tangram": "secret"}]
    assert str(tmp_path) not in str(errors)


async def test_rename_never_writes_dashboards(
    hass: HomeAssistant, client, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Dashboards are the user's: a rename only reads them, and they keep the old name."""
    await _dashboard(hass, client, "lamp")
    dashboard = hass.data[LOVELACE_DATA].dashboards[None]
    saved: list[object] = []

    async def save(config: object) -> None:
        saved.append(config)

    monkeypatch.setattr(dashboard, "async_save", save)
    revision = _entry(hass, "lamp")["revision"]
    result = await _call(
        client, "rename", tangram="lamp", to="bulb", revision=revision, update=True
    )
    assert result["success"]
    assert saved == []
    assert await _dashboard_names(hass) == {"lamp"}


async def test_rename_a_file_with_its_uses(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """Files keep their comments; dashboards keep the old name, which stays while they use it."""
    await _dashboard(hass, client, "lamp")
    revision = _entry(hass, "lamp")["revision"]
    result = await _call(
        client, "rename", tangram="lamp", to="bulb", revision=revision, update=True
    )
    assert result["result"] == {"changed": 1, "failed": []}
    folder = tmp_path / "tangram"
    assert (folder / "lamp.yaml").read_text() == TEXT.replace("tangram: lamp", "tangram: bulb")
    assert (folder / "pair.yaml").read_text() == USER.replace(
        "{ type: tangram, tangram: lamp }", "{ type: tangram, tangram: bulb }"
    )
    assert await _dashboard_names(hass) == {"lamp"}
    assert _aliases(hass) == {"lamp": "bulb"}
    await _later(hass)
    assert _aliases(hass) == {"lamp": "bulb"}


async def test_rename_reaches_what_extends_it(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """In a file, its comments kept, and in one made in the Studio."""
    file = tmp_path / "tangram" / "reading.yaml"
    file.write_text(
        "# Mine\ntangram: reading\nextends: lamp # the other\nrender: { icon: mdi:book }\n"
    )
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    made = {"tangram": "made", "extends": "lamp", "params": {"name": None}}
    assert (await _call(client, "save", definition=made))["success"]
    revision = _entry(hass, "lamp")["revision"]
    result = await _call(
        client, "rename", tangram="lamp", to="bulb", revision=revision, update=True
    )
    assert result["result"]["failed"] == []
    assert file.read_text() == (
        "# Mine\ntangram: reading\nextends: bulb # the other\nrender: { icon: mdi:book }\n"
    )
    assert _entry(hass, "made")["definition"] == {**made, "extends": "bulb"}


async def test_old_name_lives_while_extended(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A tangram that extends it by its old name is a use of it."""
    (tmp_path / "tangram" / "pair.yaml").unlink()
    (tmp_path / "tangram" / "reading.yaml").write_text("tangram: reading\nextends: lamp\n")
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    revision = _entry(hass, "lamp")["revision"]
    assert (await _call(client, "rename", tangram="lamp", to="bulb", revision=revision))["success"]
    await _later(hass)
    assert _aliases(hass) == {"lamp": "bulb"}


async def test_old_name_lives_while_used(
    hass: HomeAssistant, client, hass_storage, tmp_path: Path
) -> None:
    """It stays for as long as a place uses it, is reserved meanwhile, and then goes."""
    await _dashboard(hass, client, "lamp")
    (tmp_path / "tangram" / "pair.yaml").unlink()
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    revision = _entry(hass, "lamp")["revision"]
    assert (await _call(client, "rename", tangram="lamp", to="bulb", revision=revision))["success"]
    await _later(hass)
    assert _aliases(hass) == {"lamp": "bulb"}
    assert hass_storage[ALIAS_STORAGE_KEY]["data"] == {"lamp": "bulb"}

    taken = {"tangram": "lamp", "level": "card", "render": {"type": "button"}}
    refused = await _call(client, "save", definition=taken)
    assert "still used" in refused["error"]["message"]

    await _dashboard(hass, client, "bulb")
    assert _aliases(hass) == {"lamp": "bulb"}
    await _later(hass)
    assert _aliases(hass) == {}
    assert hass_storage[ALIAS_STORAGE_KEY]["data"] == {}
    assert (await _call(client, "save", definition=taken))["success"]


async def test_update_includes_older_names(hass: HomeAssistant, client) -> None:
    """A second rename also moves the tangrams left on the first name."""
    await _dashboard(hass, client, "lamp")
    for old, new, update in (("lamp", "bulb", False), ("bulb", "light", True)):
        revision = _entry(hass, old)["revision"]
        result = await _call(
            client, "rename", tangram=old, to=new, revision=revision, update=update
        )
        assert result["success"]
    assert result["result"] == {"changed": 1, "failed": []}
    assert await _dashboard_names(hass) == {"lamp"}
    await _later(hass)
    # The dashboard still says lamp; nothing says bulb any more.
    assert _aliases(hass) == {"lamp": "light"}


async def test_unused_old_name_is_free_at_once(hass: HomeAssistant, client) -> None:
    """Taking it needs no waiting."""
    mine = {"tangram": "mine", "level": "card", "render": {"type": "button"}}
    revision = (await _call(client, "save", definition=mine))["result"]["revision"]
    await _call(client, "rename", tangram="mine", to="yours", revision=revision)
    assert _aliases(hass) == {"mine": "yours"}
    assert (await _call(client, "save", definition=mine))["success"]
    assert _aliases(hass) == {}


async def test_names_follow_twice_and_back(hass: HomeAssistant, client) -> None:
    """Every old name leads to the current one; going back drops the one taken again."""
    await _dashboard(hass, client, "a")
    definition = {"tangram": "a", "level": "card", "render": {"type": "button"}}
    await _call(client, "save", definition=definition)
    for old, new in (("a", "b"), ("b", "c")):
        revision = _entry(hass, old)["revision"]
        assert (await _call(client, "rename", tangram=old, to=new, revision=revision))["success"]
    assert _aliases(hass) == {"a": "c", "b": "c"}
    revision = _entry(hass, "c")["revision"]
    assert (await _call(client, "rename", tangram="c", to="a", revision=revision))["success"]
    assert _aliases(hass) == {"b": "a", "c": "a"}


@pytest.mark.parametrize("to", ["pair", "Bad", "", "lamp"])
async def test_rename_to_a_bad_name(hass: HomeAssistant, client, to: str) -> None:
    """Nothing changes."""
    revision = _entry(hass, "lamp")["revision"]
    assert "error" in await _call(client, "rename", tangram="lamp", to=to, revision=revision)
    assert _aliases(hass) == {}
    assert _entry(hass, "lamp")


async def test_nothing_is_freed_unless_everything_was_read(
    hass: HomeAssistant, client, tmp_path: Path
) -> None:
    """In recovery mode, or with a broken file, no use being found proves nothing."""
    revision = _entry(hass, "lamp")["revision"]
    (tmp_path / "tangram" / "pair.yaml").unlink()
    await _call(client, "rename", tangram="lamp", to="bulb", revision=revision)
    hass.config.recovery_mode = True
    await _later(hass)
    assert _aliases(hass) == {"lamp": "bulb"}
    hass.config.recovery_mode = False
    broken = tmp_path / "tangram" / "broken.yaml"
    broken.write_text("tangram: [")
    await hass.data[DATA_REGISTRY].async_free_unused()
    assert _aliases(hass) == {"lamp": "bulb"}
    broken.unlink()
    await hass.data[DATA_REGISTRY].async_free_unused()
    assert _aliases(hass) == {}


async def test_no_rename_to_what_it_extends(hass: HomeAssistant, client) -> None:
    """A copy that extends light, at any depth, would extend itself if it were called light."""
    mine = {"tangram": "mine", "extends": "light", "render": {"icon": "mdi:lamp"}}
    await _call(client, "save", definition=mine)
    await _call(client, "save", definition={"tangram": "other", "extends": "mine"})
    for name in ("mine", "other"):
        revision = _entry(hass, name)["revision"]
        result = await _call(client, "rename", tangram=name, to="light", revision=revision)
        assert result["error"]["code"] == "invalid"
        assert "extends 'light'" in result["error"]["message"]
    revision = _entry(hass, "mine")["revision"]
    result = await _call(client, "rename", tangram="mine", to="hall", revision=revision)
    assert result["success"]


async def test_survives_removal_unless_asked(
    hass: HomeAssistant, client, hass_storage, tmp_path: Path
) -> None:
    """Kept by default; the option deletes what the Studio made, never files."""
    mine = {"tangram": "mine", "level": "card", "render": {"type": "button"}}
    await _call(client, "save", definition=mine)
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    await hass.config_entries.async_remove(entry.entry_id)
    assert "mine" in hass_storage[STORAGE_KEY]["data"]

    entry = await _add_entry(hass)
    assert _entry(hass, "mine")
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    assert flow["data_schema"]({}) == {
        CONF_PICKER_MINE: True,
        CONF_PICKER_LIBRARY: False,
        CONF_DELETE: False,
    }
    done = await hass.config_entries.options.async_configure(flow["flow_id"], {CONF_DELETE: True})
    assert done["type"] is FlowResultType.CREATE_ENTRY
    await hass.config_entries.async_remove(entry.entry_id)
    assert STORAGE_KEY not in hass_storage
    assert _entry(hass, "mine") is None
    assert (tmp_path / "tangram" / "lamp.yaml").read_text() == TEXT


async def test_who_the_card_picker_lists(hass: HomeAssistant, client) -> None:
    """The integration's options reach every open page, and a page opened later."""
    registry = hass.data[DATA_REGISTRY]
    assert registry.snapshot["picker"] == {"mine": True, "library": False}
    sent: list[dict] = []
    stop = registry.async_subscribe(lambda snapshot: sent.append(snapshot["picker"]))
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    flow = await hass.config_entries.options.async_init(entry.entry_id)
    await hass.config_entries.options.async_configure(
        flow["flow_id"], {CONF_PICKER_MINE: False, CONF_PICKER_LIBRARY: True}
    )
    await hass.async_block_till_done()
    stop()
    assert sent == [{"mine": False, "library": True}]
    assert registry.snapshot["picker"] == {"mine": False, "library": True}


async def test_admin_only(hass: HomeAssistant, client, hass_ws_client, hass_read_only_access_token):
    """Others may neither read, write nor rename."""
    other = await hass_ws_client(hass, hass_read_only_access_token)
    for kind, data in (
        ("read_file", {}),
        ("save_file", {"text": TEXT, "revision": "x"}),
        ("rename", {"to": "x", "revision": "x"}),
    ):
        result = await _call(other, kind, tangram="lamp", **data)
        assert result["error"]["code"] == "unauthorized"


async def test_a_name_used_through_a_parameter_is_kept(
    hass: HomeAssistant, client, tmp_path: Path
) -> None:
    """A card can take a part's name as a parameter: what it offers still finds the part."""
    (tmp_path / "tangram" / "pair.yaml").write_text(
        "tangram: pair\nlevel: card\n"
        "params:\n  part: { type: enum, options: [lamp, other], default: other }\n"
        "render: { type: group, cards: [{ type: tangram, tangram: { $param: part } }] }\n"
    )
    await hass.data[DATA_REGISTRY].async_reload()
    revision = _entry(hass, "lamp")["revision"]
    await _call(client, "rename", tangram="lamp", to="bulb", revision=revision)
    await hass.data[DATA_REGISTRY].async_free_unused()
    assert _aliases(hass) == {"lamp": "bulb"}
    (tmp_path / "tangram" / "pair.yaml").unlink()
    await hass.data[DATA_REGISTRY].async_free_unused()
    assert _aliases(hass) == {}


def test_what_may_name_a_tangram() -> None:
    """Texts in parameters do, and in what chooses one; types and domains do not."""
    use = {"type": "custom:tangram-card", "tangram": "card", "params": {"a": [{"b": "lamp"}]}}
    assert given({"cards": [use]}) == {"lamp"}
    assert given({"params": {"x": {"type": "entity", "domain": ["light"]}}}) == set()
    chosen = {"$if": "x", "render": "lamp"}
    assert "lamp" in given({"type": "tangram", "tangram": chosen})


async def test_a_rename_that_fails_leaves_nothing_behind(
    hass: HomeAssistant, client, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The old name stays the only one when the file cannot be written."""
    revision = _entry(hass, "lamp")["revision"]

    async def refuse(self, path, text) -> None:
        raise TangramError("failed", "no room")

    monkeypatch.setattr(TangramRegistry, "_write_text", refuse)
    answer = await _call(client, "rename", tangram="lamp", to="light", revision=revision)
    assert answer["error"]["code"] == "failed"
    assert _aliases(hass) == {}
    assert _entry(hass, "lamp")["revision"] == revision


def test_type_can_be_anything() -> None:
    """A parameter called `type` is no use of a tangram, and stops nothing."""
    definition = {
        "tangram": "a",
        "params": {"type": {"type": "string"}},
        "render": {"type": ["x"], "cards": [{"type": "tangram", "tangram": "old"}]},
    }
    assert mentions(definition) == {"old"}
    assert mentions(with_name(definition, "old", "new")) == {"new"}


async def test_size_is_counted_in_bytes(client, hass: HomeAssistant) -> None:
    """What could not be read back is not written: the limit for reading is in bytes."""
    text = TEXT + "# " + "é" * 200_000 + "\n"
    revision = _entry(hass, "lamp")["revision"]
    answer = await _call(client, "save_file", tangram="lamp", text=text, revision=revision)
    assert answer["error"]["code"] == "invalid"
