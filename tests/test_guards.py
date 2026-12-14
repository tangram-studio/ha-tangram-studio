"""Rules that hold across files: who may write, and the types both sides look for."""

import inspect
import re
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from homeassistant.exceptions import Unauthorized

from custom_components.tangram_studio import websocket
from custom_components.tangram_studio.usage import USES

# Reading what there is: every page with a dashboard does it, admin or not.
READ_BY_ALL = {"tangram_studio/subscribe"}

COMMANDS = {
    handler._ws_command: handler
    for _, handler in inspect.getmembers(websocket, callable)
    if hasattr(handler, "_ws_command")
}


def test_commands_are_found() -> None:
    """The commands are found, so the test below sees each."""
    assert set(COMMANDS) > READ_BY_ALL
    assert len(COMMANDS) > len(READ_BY_ALL)


@pytest.mark.parametrize("command", sorted(set(COMMANDS) - READ_BY_ALL))
def test_every_other_command_is_for_admins(command: str) -> None:
    """A user who is not an admin is refused before anything is done."""
    connection = MagicMock()
    connection.user.is_admin = False
    with pytest.raises(Unauthorized):
        COMMANDS[command](MagicMock(), connection, {"id": 1, "type": command})


def test_uses_match_the_studio() -> None:
    """A rename here and the Studio's usage list look for the same types."""
    source = (Path(__file__).parents[1] / "src" / "studio" / "usage.ts").read_text()
    listed = re.search(r"const INSTANCES = \[([^\]]*)\]", source)
    assert listed is not None
    instances = set(re.findall(r'"([^"]+)"', listed.group(1)))
    # A nested instance is `type: tangram` on both sides (`mentions` in usage.ts).
    assert {"tangram", *instances} == USES
    assert 'type === "tangram"' in source
