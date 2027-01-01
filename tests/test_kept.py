"""What somebody uses of the library stays as it was after an update, until they take the new."""

from datetime import timedelta
from pathlib import Path
from typing import Any

import pytest
import yaml
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.core import HomeAssistant

from custom_components.tangram_studio import registry
from custom_components.tangram_studio.const import (
    CONF_DELETE,
    CONF_STARTS_NEW,
    DATA_REGISTRY,
    KEPT_STORAGE_KEY,
)
from custom_components.tangram_studio.kept import library_used, load_before

from .test_init import _add_entry


def _tangram(name: str, icon: str, **more: Any) -> dict[str, Any]:
    return {"tangram": name, "level": "card", "render": {"type": "button", "icon": icon, **more}}


ROOM = {
    "tangram": "std_room",
    "level": "card",
    "render": {"type": "section", "cards": [{"type": "tangram", "tangram": "light"}]},
}


def _theme(name: str, colour: str) -> dict[str, Any]:
    return {"theme": name, "values": {"tint-color": colour}}


def _write(folder: Path, files: dict[str, Any]) -> None:
    for name, content in files.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(content))


FIRST = {
    "tangrams/std_light.yaml": _tangram("std_light", "one"),
    "tangrams/std_fan.yaml": _tangram("std_fan", "one"),
    "tangrams/std_room.yaml": ROOM,
    "themes/soft.yaml": _theme("soft", "red"),
    "themes/tile.yaml": _theme("tile", "red"),
}
SECOND = {
    "tangrams/std_light.yaml": _tangram("std_light", "two"),
    "tangrams/std_fan.yaml": _tangram("std_fan", "two"),
    "themes/soft.yaml": _theme("soft", "blue"),
    "before/tangrams/std_light.1.yaml": _tangram("std_light", "one"),
    "before/tangrams/std_fan.1.yaml": _tangram("std_fan", "one"),
    "before/themes/soft.1.yaml": _theme("soft", "red"),
    "before/changed.yaml": {
        "tangrams": {"std_light": ["A new icon"], "std_fan": ["A new icon"]},
        "themes": {"soft": ["It is blue"]},
    },
}
THIRD = {
    "tangrams/std_light.yaml": _tangram("std_light", "three"),
    "before/tangrams/std_light.2.yaml": _tangram("std_light", "two"),
    "before/changed.yaml": {
        "tangrams": {"std_light": ["A new icon", "Another"], "std_fan": ["A new icon"]},
        "themes": {"soft": ["It is blue"]},
    },
}


class House:
    """A Home Assistant whose library can be updated, and whose dashboard can be changed."""

    def __init__(self, hass: HomeAssistant, client: Any, folder: Path) -> None:
        """Start with the first release of the library."""
        self.hass, self.client, self.folder = hass, client, folder

    async def call(self, kind: str, **data: Any) -> dict[str, Any]:
        """Send one of the integration's commands."""
        await self.client.send_json_auto_id({"type": f"tangram_studio/{kind}", **data})
        return await self.client.receive_json()

    async def update(self, files: dict[str, Any]) -> None:
        """Install another release."""
        await self.hass.async_add_executor_job(_write, self.folder, files)
        await self.hass.services.async_call("tangram_studio", "reload", blocking=True)

    async def show(self, *cards: dict[str, Any]) -> None:
        """Put these cards on the dashboard, in place of what was there."""
        dashboard = self.hass.data[LOVELACE_DATA].dashboards[None]
        await dashboard.async_save({"views": [{"cards": list(cards)}]})

    def icon(self, name: str) -> str:
        """The icon that every user's cards of this tangram have."""
        return self.registry.snapshot["tangrams"][name]["definition"]["render"]["icon"]

    async def restart(self, *, starts_new: bool = False) -> None:
        """Read everything again from what was stored, as a new run does."""
        # The run before has ended, and its timer with it.
        self.registry.async_stop()
        fresh = registry.TangramRegistry(self.hass, Path(self.hass.config.path("tangram")))
        fresh.starts_new = starts_new
        await fresh.async_reload()
        self.hass.data[DATA_REGISTRY] = fresh

    @property
    def registry(self) -> Any:
        """The registry."""
        return self.hass.data[DATA_REGISTRY]

    async def newer(self, *, admin: bool = True) -> dict[str, Any]:
        """What is offered to a user."""
        user = await self.hass.auth.async_create_user(
            "Somebody", group_ids=["system-admin" if admin else "system-users"]
        )
        found = self.registry.async_snapshot_for(user).get("newer", {})
        return {kind: ids for kind, ids in found.items() if ids}


@pytest.fixture
async def house(hass: HomeAssistant, hass_ws_client, tmp_path: Path) -> House:
    """A house with the first release."""
    folder = registry.SHIPPED_FOLDER  # an empty one: conftest.py
    hass.config.config_dir = str(tmp_path)
    await hass.async_add_executor_job(_write, folder, FIRST)
    await _add_entry(hass)
    return House(hass, await hass_ws_client(hass), folder)


LIGHT = {"type": "custom:tangram-card", "tangram": "light"}


async def test_only_what_is_used_is_kept(house: House, hass_storage) -> None:
    """A card on a dashboard stays as it was; what nobody uses is the new one at once."""
    await house.show(LIGHT)
    await house.update(SECOND)
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "two")
    assert await house.newer() == {
        "tangrams": {
            "std_light": {
                "definition": _tangram("std_light", "two"),
                "changed": ["A new icon"],
            }
        }
    }
    assert await house.newer(admin=False) == {}
    assert hass_storage[KEPT_STORAGE_KEY]["data"]["kept"]["tangrams"] == {"std_light": 1}
    # One that is used only from now on is new.
    await house.show(LIGHT, {"type": "custom:tangram-card", "tangram": "fan"})
    await house.update({})
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "two")


async def test_taking_the_new_one(house: House) -> None:
    """A press takes the new one, for good; the next change is offered again."""
    await house.show(LIGHT)
    await house.update(SECOND)
    assert (await house.call("use_new", tangrams=["std_light"]))["success"]
    assert house.icon("std_light") == "two"
    assert await house.newer() == {}
    await house.update({})
    assert house.icon("std_light") == "two"
    await house.update(THIRD)
    assert house.icon("std_light") == "two"
    assert (await house.newer())["tangrams"]["std_light"]["changed"] == ["Another"]


async def test_two_changes_are_one_step(house: House) -> None:
    """One who never took the first change stays with the first, and is told of both."""
    await house.show(LIGHT)
    await house.update(SECOND)
    await house.update(THIRD)
    assert house.icon("std_light") == "one"
    assert (await house.newer())["tangrams"]["std_light"]["changed"] == ["A new icon", "Another"]


async def test_one_inside_another_is_used(house: House) -> None:
    """A room holds lights, so its lights stay as they were."""
    await house.show({"type": "custom:tangram-card", "tangram": "room"})
    await house.update(SECOND)
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "two")


async def test_themes_too(house: House) -> None:
    """A theme that every card has, or one card, stays; another is new."""

    def colour() -> str:
        return house.registry.snapshot["themes"]["soft"]["definition"]["values"]["tint-color"]

    assert (await house.call("global_theme", theme="soft"))["success"]
    await house.update(SECOND)
    assert colour() == "red"
    assert (await house.newer())["themes"]["soft"]["changed"] == ["It is blue"]
    assert (await house.call("use_new", themes=["soft"]))["success"]
    assert colour() == "blue"


async def test_a_major_release_moves_everyone(house: House) -> None:
    """With the earlier files gone there is nothing to keep, and a later change starts afresh."""
    await house.show(LIGHT)
    await house.update(SECOND)
    await house.update({"before/changed.yaml": {}, **FIRST})
    await house.update({"tangrams/std_light.yaml": _tangram("std_light", "major")})
    assert house.icon("std_light") == "major"
    assert await house.newer() == {}
    await house.update(
        {
            "tangrams/std_light.yaml": _tangram("std_light", "after"),
            "before/tangrams/std_light.1.yaml": _tangram("std_light", "major"),
            "before/changed.yaml": {"tangrams": {"std_light": ["Later"]}},
        }
    )
    assert house.icon("std_light") == "major"


async def test_let_go_once_unused(house: House, freezer: Any) -> None:
    """Taken off the dashboards for a month, nothing keeps it as it was."""
    await house.show(LIGHT)
    await house.update(SECOND)
    await house.registry.async_free_unused()
    assert house.icon("std_light") == "one"
    await house.show()
    await house.registry.async_free_unused()
    # For now it only is not offered.
    assert (house.icon("std_light"), await house.newer()) == ("one", {})
    freezer.tick(timedelta(days=20))
    await house.restart()
    await house.registry.async_free_unused()
    assert house.icon("std_light") == "one"
    freezer.tick(timedelta(days=11))
    await house.registry.async_free_unused()
    assert (house.icon("std_light"), await house.newer()) == ("two", {})


async def test_a_card_that_comes_back_is_as_it_was(house: House, freezer: Any) -> None:
    """Its time without a use starts afresh, and the new version is offered again."""
    await house.show(LIGHT)
    await house.update(SECOND)
    for _ in range(3):
        await house.show()
        await house.registry.async_free_unused()
        freezer.tick(timedelta(days=20))
        await house.show(LIGHT)
        await house.registry.async_free_unused()
    assert house.icon("std_light") == "one"
    assert list(await house.newer()) == ["tangrams"]


async def test_kept_where_uses_cannot_be_read(house: House, tmp_path: Path, freezer: Any) -> None:
    """A file that cannot be read may use anything, so all of it is kept until it can."""
    await house.hass.async_add_executor_job(_write, tmp_path / "tangram", {"a.yaml": ["no"]})
    await house.update(SECOND)
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "one")
    await house.hass.async_add_executor_job((tmp_path / "tangram" / "a.yaml").unlink)
    await house.registry.async_free_unused()
    freezer.tick(timedelta(days=31))
    await house.registry.async_free_unused()
    assert (house.icon("std_light"), house.icon("std_fan")) == ("two", "two")


def test_a_bad_earlier_file_is_left_out(tmp_path: Path, caplog: pytest.LogCaptureFixture) -> None:
    """With one missing, all have the new version, and the log says why."""
    _write(tmp_path, {"changed.yaml": {"tangrams": {"std_light": ["A new icon"]}}})
    assert load_before(tmp_path) == {"tangrams": {}, "themes": {}}
    assert "std_light" in caplog.text


def test_own_of_the_same_name_is_not_the_librarys() -> None:
    """A whole tangram of one's own called light uses nothing of the library's light."""
    shipped = {
        "tangrams": {"std_light": {"definition": FIRST["tangrams/std_light.yaml"]}},
        "themes": {"tile": {}, "soft": {}},
        "history": {"tangrams": {"lamp": "light"}},
    }
    used = library_used([{"views": [LIGHT]}], ["light"], [], shipped)
    assert used == {"tangrams": set(), "themes": {"tile"}}
    extending = [LIGHT, {"tangram": "light", "extends": "std_light", "theme": ["soft"]}]
    used = library_used(extending, ["light"], [], shipped)
    assert used == {"tangrams": {"std_light"}, "themes": {"tile", "soft"}}
    # By the name it had before.
    old = library_used([{**LIGHT, "tangram": "lamp"}], [], [], shipped)
    assert old["tangrams"] == {"std_light"}
    # A card of a single component has the default look too.
    assert library_used([{"views": []}], [], [], shipped) == {"tangrams": set(), "themes": {"tile"}}


def test_a_theme_through_a_parameter() -> None:
    """One that a card is given, or that a tangram offers, is used."""
    themed = {"tangram": "std_a", "params": {"look": {"default": "soft"}}, "render": {}}
    shipped = {
        "tangrams": {"std_a": {"definition": themed}},
        "themes": {"tile": {}, "soft": {}, "glass": {}},
    }
    used = library_used([{**LIGHT, "tangram": "a"}], [], [], shipped)
    assert used["themes"] == {"tile", "soft"}
    card = {**LIGHT, "tangram": "mine", "params": {"look": "glass"}}
    used = library_used([card], ["mine"], [], shipped)
    assert used["themes"] == {"tile", "glass"}


@pytest.mark.parametrize(
    "theme",
    [
        {"map": {"on": "soft"}, "default": "glass"},
        {"template": "{{ 'soft' if is_state('sun.sun', 'above_horizon') else \"glass\" }}"},
        ["glass", "soft"],
    ],
)
def test_a_theme_that_changes_is_used(theme: Any) -> None:
    """Every one that it may be, through a map or a template too."""
    shipped = {"tangrams": {}, "themes": {"tile": {}, "soft": {}, "glass": {}, "dusk": {}}}
    used = library_used([{**LIGHT, "theme": theme}], [], [], shipped)
    assert used["themes"] == {"tile", "soft", "glass"}


@pytest.mark.parametrize("theme", [True, 3, {"a": 1}, [1, None], None])
async def test_another_cards_theme_may_be_anything(house: House, theme: Any) -> None:
    """What other cards call a theme never stops the library from loading."""
    await house.show(LIGHT, {"type": "custom:other", "theme": theme})
    await house.update(SECOND)
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "two")


async def test_an_error_in_telling_keeps_all(
    house: House, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    """Whatever goes wrong there, the library loads, and nothing changes."""
    monkeypatch.setattr(registry, "library_used", lambda *_: 1 / 0)
    await house.update(SECOND)
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "one")
    assert "ZeroDivisionError" in caplog.text


async def test_kept_after_a_restart(house: House) -> None:
    """What was kept, and what was taken, is so in the next run."""
    await house.show(LIGHT, {"type": "custom:tangram-card", "tangram": "fan"})
    await house.update(SECOND)
    assert (await house.call("use_new", tangrams=["std_fan"]))["success"]
    await house.restart()
    assert (house.icon("std_light"), house.icon("std_fan")) == ("one", "two")


async def test_the_update_comes_with_a_restart(house: House) -> None:
    """One added at the first release, and updated while it was off."""
    await house.show(LIGHT)
    await house.hass.async_add_executor_job(_write, house.folder, SECOND)
    await house.restart(starts_new=True)
    assert house.icon("std_light") == "one"


async def test_a_new_one_starts_with_what_is_new(house: House, hass_storage) -> None:
    """Added after a change, it has nothing to keep; from before versions, it has the first."""
    entry = house.hass.config_entries.async_entries("tangram_studio")[0]
    assert entry.data == {CONF_STARTS_NEW: True}
    await house.show(LIGHT)
    await house.hass.async_add_executor_job(_write, house.folder, SECOND)
    hass_storage.pop(KEPT_STORAGE_KEY)
    await house.restart(starts_new=True)
    assert house.icon("std_light") == "two"
    hass_storage.pop(KEPT_STORAGE_KEY)
    await house.restart()
    assert house.icon("std_light") == "one"


async def test_added_again(house: House) -> None:
    """Removed with everything of it, then added again in the same run, it is new."""
    await house.show(LIGHT)
    await house.update(SECOND)
    entries = house.hass.config_entries
    entry = entries.async_entries("tangram_studio")[0]
    entries.async_update_entry(entry, options={CONF_DELETE: True})
    await entries.async_remove(entry.entry_id)
    await _add_entry(house.hass)
    assert house.icon("std_light") == "two"


async def test_down_and_up_again(house: House) -> None:
    """Back to an earlier release and up again: it is as that release had it, and offered again."""
    await house.show(LIGHT)
    await house.update(SECOND)
    assert (await house.call("use_new", tangrams=["std_light"]))["success"]
    await house.update({**FIRST, "before/changed.yaml": {}})
    assert house.icon("std_light") == "one"
    await house.update(SECOND)
    assert house.icon("std_light") == "one"
    assert "std_light" in (await house.newer())["tangrams"]


async def test_a_renamed_one_stays_kept(house: House) -> None:
    """What was kept or taken under the old name is so under the new one."""
    await house.show(LIGHT, {"type": "custom:tangram-card", "tangram": "fan"})
    await house.update(SECOND)
    assert (await house.call("use_new", tangrams=["std_fan"]))["success"]
    await house.hass.async_add_executor_job((house.folder / "tangrams/std_light.yaml").unlink)
    await house.hass.async_add_executor_job((house.folder / "tangrams/std_fan.yaml").unlink)
    await house.update(
        {
            "history.yaml": {"tangrams": {"light": "lamp", "fan": "air"}},
            "tangrams/std_lamp.yaml": _tangram("std_lamp", "two"),
            "tangrams/std_air.yaml": _tangram("std_air", "two"),
            "before/tangrams/std_lamp.1.yaml": _tangram("std_lamp", "one"),
            "before/tangrams/std_air.1.yaml": _tangram("std_air", "one"),
            "before/changed.yaml": {"tangrams": {"std_lamp": ["A new icon"], "std_air": ["Same"]}},
        }
    )
    assert (house.icon("std_lamp"), house.icon("std_air")) == ("one", "two")
