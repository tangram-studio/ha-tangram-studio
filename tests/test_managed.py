"""Tangrams made in the Studio: saving, deleting and living beside files."""

from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.helpers.json import json_bytes
from homeassistant.helpers.storage import Store

from custom_components.tangram_studio.const import DATA_REGISTRY, DOMAIN, STORAGE_KEY
from custom_components.tangram_studio.registry import TangramRegistry, _plain_definition

from .test_init import _add_entry

DEFINITION = {"tangram": "mine", "level": "card", "render": {"type": "button"}}


@pytest.fixture
async def client(hass: HomeAssistant, hass_ws_client, tmp_path: Path):
    """An administrator's connection, with an empty tangram folder."""
    hass.config.config_dir = str(tmp_path)
    await _add_entry(hass)
    return await hass_ws_client(hass)


async def _call(client, kind: str, **data):
    await client.send_json_auto_id({"type": f"tangram_studio/{kind}", **data})
    return await client.receive_json()


async def test_create_update_delete(hass: HomeAssistant, client, hass_storage) -> None:
    """A tangram is stored at once, and every edit needs the revision it started from."""
    first = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    assert hass_storage[STORAGE_KEY]["data"]["mine"]["definition"] == DEFINITION
    entry = hass.data[DATA_REGISTRY].snapshot["tangrams"]["mine"]
    assert (entry["origin"], entry["revision"]) == ("studio", first)

    again = await _call(client, "save", definition=DEFINITION)
    assert again["error"]["code"] == "exists"

    changed = {**DEFINITION, "description": "x"}
    second = await _call(client, "save", definition=changed, revision=first)
    assert second["result"]["revision"] != first
    stale = await _call(client, "save", definition=DEFINITION, revision=first)
    assert stale["error"]["code"] == "conflict"
    assert (await _call(client, "delete", tangram="mine", revision=first))["error"]
    assert hass_storage[STORAGE_KEY]["data"]["mine"]["definition"] == changed

    revision = second["result"]["revision"]
    assert (await _call(client, "delete", tangram="mine", revision=revision))["success"]
    assert hass.data[DATA_REGISTRY].snapshot["tangrams"] == {}
    gone = await _call(client, "save", definition=changed, revision=revision)
    assert gone["error"]["code"] == "conflict"


async def test_survives_a_restart(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A new registry reads what was stored."""
    await _call(client, "save", definition=DEFINITION)
    fresh = TangramRegistry(hass, tmp_path / "tangram")
    await fresh.async_reload()
    assert list(fresh.snapshot["tangrams"]) == ["mine"]


async def test_subscribers_see_a_save(client, hass_ws_client) -> None:
    """Open dashboards get the change without a reload."""
    await client.send_json_auto_id({"type": "tangram_studio/subscribe"})
    await client.receive_json()
    await client.receive_json()
    await client.send_json_auto_id({"type": "tangram_studio/save", "definition": DEFINITION})
    event = (await client.receive_json())["event"]
    assert list(event["tangrams"]) == ["mine"]


async def test_a_file_wins_and_nothing_is_lost(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """A file with the same id is used; the Studio's copy is reported, and can be deleted."""
    revision = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    folder = tmp_path / "tangram"

    def write() -> None:
        folder.mkdir()
        (folder / "a.yaml").write_text("tangram: mine\n")

    await hass.async_add_executor_job(write)
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    snapshot = hass.data[DATA_REGISTRY].snapshot
    assert snapshot["tangrams"]["mine"]["origin"] == "file"
    assert "a.yaml" in snapshot["errors"][0]["message"]
    assert snapshot["shadowed"]["mine"]["definition"] == DEFINITION

    refused = await _call(client, "save", definition=DEFINITION, revision=revision)
    assert refused["error"]["code"] == "exists"
    assert (await _call(client, "delete", tangram="mine", revision=revision))["success"]
    assert hass.data[DATA_REGISTRY].snapshot["errors"] == []
    assert "mine" in hass.data[DATA_REGISTRY].snapshot["tangrams"]


@pytest.mark.parametrize("bad", ["", "Upper", "a-b", "1a", "a\n", None, 5])
async def test_bad_id(client, bad) -> None:
    """Ids follow the same rule as in files."""
    result = await _call(client, "save", definition={**DEFINITION, "tangram": bad})
    assert result["error"]["code"] == "invalid"


async def test_too_large(client) -> None:
    """One tangram cannot fill the store that every browser downloads."""
    result = await _call(client, "save", definition={**DEFINITION, "description": "x" * 300_000})
    assert result["error"]["code"] == "invalid"


async def test_admin_only(hass: HomeAssistant, client, hass_ws_client, hass_read_only_access_token):
    """Others may neither save nor delete."""
    revision = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    other = await hass_ws_client(hass, hass_read_only_access_token)
    new = {**DEFINITION, "tangram": "b"}
    assert (await _call(other, "save", definition=new))["error"]["code"] == "unauthorized"
    deleted = await _call(other, "delete", tangram="mine", revision=revision)
    assert deleted["error"]["code"] == "unauthorized"
    assert list(hass.data[DATA_REGISTRY].snapshot["tangrams"]) == ["mine"]


async def test_a_write_that_fails_is_not_reported_as_saved(
    hass: HomeAssistant, client, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Home Assistant only logs a failed write; the change is refused, and what was there stays."""
    first = (await _call(client, "save", definition=DEFINITION))["result"]["revision"]
    changed = {**DEFINITION, "description": "x"}

    async def full(self, data) -> None:
        return None

    monkeypatch.setattr(Store, "async_save", full)
    answer = await _call(client, "save", definition=changed, revision=first)
    assert answer["error"]["code"] == "failed"
    theme = {"theme": "mine", "values": {}}
    assert (await _call(client, "save_theme", definition=theme))["error"]["code"] == "failed"
    gone = await _call(client, "delete", tangram="mine", revision=first)
    assert gone["error"]["code"] == "failed"
    entry = hass.data[DATA_REGISTRY].snapshot["tangrams"]["mine"]
    assert (entry["revision"], entry["definition"]) == (first, DEFINITION)
    monkeypatch.undo()
    assert (await _call(client, "save", definition=changed, revision=first))["success"]


@pytest.mark.parametrize(
    ("bad", "says"),
    [
        ("123456789012345678901234", "put it in quotes"),
        ('"\\ud83d"', "half a character"),
        ("[" * 150 + "]" * 150, "nested too deeply"),
    ],
)
async def test_what_cannot_be_sent_is_reported_alone(
    hass: HomeAssistant, client, tmp_path: Path, bad: str, says: str
) -> None:
    """One value that Home Assistant cannot send must not take every tangram from every page."""
    folder = tmp_path / "tangram"

    def write() -> None:
        folder.mkdir()
        (folder / "bad.yaml").write_text(f"tangram: bad\nrender: {{ name: {bad} }}\n")
        (folder / "good.yaml").write_text("tangram: good\nlevel: card\nrender: {type: button}\n")

    await hass.async_add_executor_job(write)
    await hass.data[DATA_REGISTRY].async_reload()
    snapshot = hass.data[DATA_REGISTRY].snapshot
    assert "good" in snapshot["tangrams"]
    (error,) = snapshot["errors"]
    assert error["file"] == "bad.yaml"
    assert says in error["message"]
    json_bytes(snapshot)


def test_on_and_off_are_text_where_they_name_a_state() -> None:
    """Unquoted, YAML reads them as true and false; a switch of an option may still be `on`."""
    text = """
tangram: a
render:
  type: button
  tint: on
  map: { on: amber, off: grey }
  when:
    - if: { condition: state, state: on }   # said
    - if: { condition: state, state_not: [off, "on", unavailable] }
    - if: { condition: state, attribute: open, state: yes }
variants:
  Off: { states: { light.a: { state: off } } }
variant_order: [Off, White]
"""
    read = _plain_definition(text)
    assert read["render"]["tint"] is True
    assert read["render"]["map"] == {"on": "amber", "off": "grey"}
    said, not_said, attribute = (each["if"] for each in read["render"]["when"])
    assert said["state"] == "on"
    assert not_said["state_not"] == ["off", "on", "unavailable"]
    assert attribute["state"] is True
    assert read["variants"] == {"Off": {"states": {"light.a": {"state": "off"}}}}
    assert read["variant_order"] == ["Off", "White"]


async def test_nesting_too_deep_is_reported_alone(
    hass: HomeAssistant, client, tmp_path: Path
) -> None:
    """A file no one could read is said, and the others are still there."""
    folder = tmp_path / "tangram"

    def write() -> None:
        folder.mkdir()
        (folder / "deep.yaml").write_text("tangram: deep\nrender: " + "[" * 5000 + "]" * 5000)
        (folder / "good.yaml").write_text("tangram: good\nlevel: card\nrender: {type: button}\n")

    await hass.async_add_executor_job(write)
    await hass.data[DATA_REGISTRY].async_reload()
    snapshot = hass.data[DATA_REGISTRY].snapshot
    assert "good" in snapshot["tangrams"]
    assert [error["file"] for error in snapshot["errors"]] == ["deep.yaml"]
