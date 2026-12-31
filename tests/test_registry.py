"""Loading tangram files and pushing them to subscribers."""

import json
from pathlib import Path

import pytest
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import Context, CoreState, HomeAssistant
from homeassistant.exceptions import Unauthorized

from custom_components.tangram_studio.const import DOMAIN
from custom_components.tangram_studio.registry import (
    TangramRegistry,
    _plain_definition,
    load_folder,
)

from .test_init import _add_entry


def _write(folder: Path, name: str, text: str) -> None:
    path = folder / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)


# What the Studio reads the same way: src/studio/yaml-text.test.ts has the same cases.
STATES = json.loads((Path(__file__).parent / "states_as_text.json").read_text())


@pytest.mark.parametrize("case", STATES, ids=lambda case: case["what"])
def test_a_state_is_text(case: dict) -> None:
    """`on` and `off` are text where they name a state, as the Studio reads them."""
    assert _plain_definition(case["yaml"]) == case["read"]


def test_a_template_without_quotes_says_what_is_wrong() -> None:
    """The message is Home Assistant's own, with the line."""
    with pytest.raises(Exception, match="line 1"):
        _plain_definition('title: {{ states("x") }}')


def test_loads_nested_folders(tmp_path: Path) -> None:
    """Files are found at any depth; hidden ones are skipped."""
    _write(tmp_path, "a.yaml", "tangram: a\n")
    _write(tmp_path, "rooms/b.yaml", "tangram: b\n")
    _write(tmp_path, ".hidden/c.yaml", "tangram: c\n")
    snapshot = load_folder(tmp_path)
    assert {k: v["file"] for k, v in snapshot["tangrams"].items()} == {
        "a": "a.yaml",
        "b": "rooms/b.yaml",
    }
    assert snapshot["errors"] == []


def test_missing_folder_is_empty(tmp_path: Path) -> None:
    """No folder yet means no tangrams, not an error."""
    assert load_folder(tmp_path / "none") == {"tangrams": {}, "errors": []}


@pytest.mark.parametrize(
    ("text", "message"),
    [
        ("tangram: [unclosed", "while parsing"),
        ("tangram: x\ndescription: Lights: all\n", "line 2"),
        ("tangram: x\n\tlevel: card\n", "line 2"),
        ("- a\n", "must contain a mapping"),
        ("level: card\n", "missing 'tangram"),
        ("tangram: ok\n", "already defined in 0.yaml"),
        ("tangram: x\npassword: !secret db\n", "ecret"),
        ("tangram: x\nwhen: 2026-01-01\n", "not JSON serializable"),
        ("tangram: x\nsize: .nan\n", "not JSON compliant"),
    ],
)
def test_bad_file_is_reported_and_isolated(tmp_path: Path, text: str, message: str) -> None:
    """A bad file is one error; the good one still loads. Secrets never resolve."""
    _write(tmp_path, "0.yaml", "tangram: ok\n")
    _write(tmp_path, "bad.yaml", text)
    _write(tmp_path, "secrets.yaml.txt", "db: hunter2")
    snapshot = load_folder(tmp_path)
    assert list(snapshot["tangrams"]) == ["ok"]
    assert [e["file"] for e in snapshot["errors"]] == ["bad.yaml"]
    assert message in snapshot["errors"][0]["message"]


def test_a_file_that_is_not_utf_8_says_so(tmp_path: Path) -> None:
    """As an old editor on Windows saves it."""
    (tmp_path / "a.yaml").write_bytes("tangram: a\ndescription: Café\n".encode("latin-1"))
    assert "UTF-8" in load_folder(tmp_path)["errors"][0]["message"]


def test_reads_yml_too(tmp_path: Path) -> None:
    """The other ending that people use."""
    _write(tmp_path, "a.yml", "tangram: a\n")
    assert load_folder(tmp_path)["tangrams"]["a"]["file"] == "a.yml"


@pytest.mark.parametrize(
    ("file", "text", "tangram"),
    [
        ("lamps.yaml", "# Mine\ntangram: 'light'\nrender: [\n", "light"),
        ("light.yaml", "render: [\n", "light"),
        ("light.yaml", "- a\n", "light"),
    ],
)
def test_bad_file_says_which_tangram_it_is_for(
    tmp_path: Path, file: str, text: str, tangram: str
) -> None:
    """By what it says, or else its name: the standard one of that name must not step in."""
    _write(tmp_path, file, text)
    assert [e["tangram"] for e in load_folder(tmp_path)["errors"]] == [tangram]


async def test_reload_pushes_to_subscribers(
    hass: HomeAssistant, hass_ws_client, hass_read_only_user, tmp_path: Path
) -> None:
    """Subscribers get the registry at once and again on reload; only admins may reload."""
    hass.config.config_dir = str(tmp_path)
    await _add_entry(hass)

    client = await hass_ws_client(hass)
    await client.send_json_auto_id({"type": "tangram_studio/subscribe"})
    assert (await client.receive_json())["success"]
    first = (await client.receive_json())["event"]
    assert first["tangrams"] == {}
    # The integration's version, so a page left open on an older frontend loads the new one.
    assert first["version"] == "0.0.0"

    await hass.async_add_executor_job(_write, tmp_path / "tangram", "a.yaml", "tangram: a\n")
    await hass.services.async_call(DOMAIN, "reload", blocking=True)
    assert list((await client.receive_json())["event"]["tangrams"]) == ["a"]

    with pytest.raises(Unauthorized):
        await hass.services.async_call(
            DOMAIN, "reload", blocking=True, context=Context(user_id=hass_read_only_user.id)
        )


async def test_says_when_home_assistant_started(hass: HomeAssistant, tmp_path: Path) -> None:
    """Every state counts as new after a start, so pages are told when it was."""
    running = TangramRegistry(hass, tmp_path)
    await running.async_reload()
    assert "started" not in running.snapshot

    hass.set_state(CoreState.not_running)
    registry = TangramRegistry(hass, tmp_path)
    await registry.async_reload()
    before = registry.snapshot["started"]
    sent: list[dict] = []
    registry.async_subscribe(sent.append)
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    assert sent[-1]["started"] > before
