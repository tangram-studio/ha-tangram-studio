"""The tangrams and themes that ship, and themes from files and the Studio."""

from pathlib import Path

import pytest
from homeassistant.core import HomeAssistant

from custom_components.tangram_studio.const import DATA_REGISTRY, THEME_STORAGE_KEY
from custom_components.tangram_studio.registry import SHIPPED_FOLDER, load_themes

from .test_init import _add_entry

BLUE = {"theme": "mine", "name": "Mine", "values": {"slider-color": "blue"}}


@pytest.fixture
async def client(hass: HomeAssistant, hass_ws_client, tmp_path: Path):
    """An administrator's connection, with an empty tangram folder."""
    hass.config.config_dir = str(tmp_path)
    await _add_entry(hass)
    return await hass_ws_client(hass)


async def _call(client, kind: str, **data):
    await client.send_json_auto_id({"type": f"tangram_studio/{kind}", **data})
    return await client.receive_json()


def _snapshot(hass: HomeAssistant):
    return hass.data[DATA_REGISTRY].snapshot


@pytest.mark.shipped
async def test_shipped_tangrams_and_themes_load(hass: HomeAssistant, client) -> None:
    """Every std_ tangram and the themes, read-only, with no errors."""
    snapshot = _snapshot(hass)
    names = sorted(path.stem for path in (SHIPPED_FOLDER / "tangrams").glob("*.yaml"))
    assert len(names) == 27
    assert all(name.startswith("std_") for name in names)
    assert sorted(snapshot["tangrams"]) == names
    assert {e["origin"] for e in snapshot["tangrams"].values()} == {"shipped"}
    assert not any(e["writable"] for e in snapshot["tangrams"].values())
    assert sorted(snapshot["themes"]) == [
        "bubble",
        "glass",
        "high_contrast",
        "mono",
        "pill",
        "small_corners",
        "tile",
    ]
    assert snapshot["errors"] == []


@pytest.mark.shipped
async def test_shipped_cannot_be_changed(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """Saving, deleting or renaming one is refused, and a file of that name is an error."""
    definition = {"tangram": "std_light", "level": "card", "render": {"type": "button"}}
    reply = await _call(client, "save", definition=definition)
    assert "cannot be changed" in reply["error"]["message"]
    reply = await _call(client, "delete", tangram="std_light", revision="x")
    assert "cannot be changed" in reply["error"]["message"]
    folder = tmp_path / "tangram"

    def write() -> None:
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "own.yaml").write_text("tangram: std_own\nlevel: card\n")

    await hass.async_add_executor_job(write)
    await hass.services.async_call("tangram_studio", "reload", blocking=True)
    assert "std_own" not in _snapshot(hass)["tangrams"]
    assert [e["file"] for e in _snapshot(hass)["errors"]] == ["own.yaml"]


async def test_reload_reads_shipped_again(
    hass: HomeAssistant, client, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    """A shipped file changed while developing shows after a reload, without a restart."""
    folder = tmp_path / "shipped"

    def write() -> None:
        (folder / "tangrams").mkdir(parents=True)
        (folder / "tangrams" / "std_new.yaml").write_text(
            "tangram: std_new\nlevel: card\nrender: {type: button}\n"
        )

    await hass.async_add_executor_job(write)
    monkeypatch.setattr(hass.data[DATA_REGISTRY], "_shipped_folder", folder)
    assert "std_new" not in _snapshot(hass)["tangrams"]
    await hass.services.async_call("tangram_studio", "reload", blocking=True)
    assert _snapshot(hass)["tangrams"]["std_new"]["origin"] == "shipped"


def test_theme_files_refuse_tags(tmp_path: Path) -> None:
    """A theme file is read like a tangram file, tags refused."""
    (tmp_path / "a.yaml").write_text("theme: a\nvalues: {slider-color: red}\n")
    (tmp_path / "b.yaml").write_text("theme: b\nvalues: !include other.yaml\n")
    loaded = load_themes(tmp_path)
    assert list(loaded["themes"]) == ["a"]
    assert loaded["errors"][0]["file"] == "b.yaml"
    assert "!include" in loaded["errors"][0]["message"]


async def test_theme_files_are_not_tangrams(hass: HomeAssistant, client, tmp_path: Path) -> None:
    """tangram/themes/ holds themes; the tangram loader does not read it."""
    folder = tmp_path / "tangram" / "themes"

    def write() -> None:
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "sea.yaml").write_text("theme: sea\nvalues: {tint-color: teal}\n")

    await hass.async_add_executor_job(write)
    await hass.services.async_call("tangram_studio", "reload", blocking=True)
    snapshot = _snapshot(hass)
    assert snapshot["errors"] == []
    assert snapshot["tangrams"] == {}
    assert snapshot["themes"]["sea"]["origin"] == "file"
    assert snapshot["themes"]["sea"]["file"] == "themes/sea.yaml"


async def test_studio_theme_and_global(hass: HomeAssistant, client, hass_storage) -> None:
    """Save, choose as global, edit with its revision, delete; the global one goes with it."""
    saved = await _call(client, "save_theme", definition=BLUE)
    assert saved["success"]
    revision = saved["result"]["revision"]
    assert (await _call(client, "save_theme", definition=BLUE))["error"]["code"] == "exists"
    assert (await _call(client, "global_theme", theme="mine"))["success"]
    assert _snapshot(hass)["theme"] == "mine"
    assert hass_storage[THEME_STORAGE_KEY]["data"]["global"] == "mine"

    bad = await _call(client, "global_theme", theme="none_such")
    assert bad["error"]["code"] == "invalid"

    stale = await _call(client, "delete_theme", theme="mine", revision="old")
    assert stale["error"]["code"] == "conflict"
    assert (await _call(client, "delete_theme", theme="mine", revision=revision))["success"]
    assert _snapshot(hass)["themes"] == {}
    assert _snapshot(hass)["theme"] is None


async def test_global_look_and_add_ons(hass: HomeAssistant, client) -> None:
    """A look and add-ons are used everywhere together; one that is deleted leaves the rest."""
    saved = await _call(client, "save_theme", definition=BLUE)
    for name in ("round", "strong"):
        assert (await _call(client, "save_theme", definition={"theme": name}))["success"]
    together = ["round", "strong", "mine"]
    assert (await _call(client, "global_theme", theme=[*together, "mine"]))["success"]
    assert _snapshot(hass)["theme"] == together

    bad = await _call(client, "global_theme", theme=["round", "none_such"])
    assert bad["error"]["code"] == "invalid"
    assert _snapshot(hass)["theme"] == together

    revision = saved["result"]["revision"]
    assert (await _call(client, "delete_theme", theme="mine", revision=revision))["success"]
    assert _snapshot(hass)["theme"] == ["round", "strong"]
    # As a card's `theme:`: one name on its own, and none for an empty list.
    assert (await _call(client, "global_theme", theme=["strong"]))["success"]
    assert _snapshot(hass)["theme"] == "strong"
    assert (await _call(client, "global_theme", theme=[]))["success"]
    assert _snapshot(hass)["theme"] is None


async def test_global_theme_that_is_gone(hass: HomeAssistant, client, hass_storage) -> None:
    """One an update took away is not used, and is told until another choice is made."""
    hass_storage[THEME_STORAGE_KEY] = {
        "version": 1,
        "key": THEME_STORAGE_KEY,
        "data": {
            "themes": {"mine": {"revision": "1", "definition": BLUE}},
            "global": ["old", "mine"],
        },
    }
    registry = hass.data[DATA_REGISTRY]
    registry._managed = None  # as after a restart
    await hass.services.async_call("tangram_studio", "reload", blocking=True)
    assert _snapshot(hass)["theme"] == "mine"
    assert _snapshot(hass)["missing_themes"] == ["old"]
    assert (await _call(client, "global_theme", theme=["mine"]))["success"]
    assert _snapshot(hass)["missing_themes"] == []


async def test_theme_admin_only(
    hass: HomeAssistant, client, hass_ws_client, hass_read_only_access_token
):
    """Only an administrator saves themes or chooses the global one."""
    user = await hass_ws_client(hass, hass_read_only_access_token)
    reply = await _call(user, "save_theme", definition=BLUE)
    assert reply["error"]["code"] == "unauthorized"
    reply = await _call(user, "global_theme", theme=None)
    assert reply["error"]["code"] == "unauthorized"
