"""Websocket API for dashboards and the Studio."""

from __future__ import annotations

from typing import Any

import probatio
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DATA_REGISTRY, DATA_VERSION
from .registry import Snapshot, TangramError


@callback
@websocket_api.websocket_command({probatio.Required("type"): "tangram_studio/subscribe"})
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the registry now and again after every change."""
    registry = hass.data[DATA_REGISTRY]
    version = hass.data.get(DATA_VERSION)

    @callback
    def forward(_snapshot: Snapshot) -> None:
        # With the version, so a page still running an older frontend knows to load the new one.
        event = {**registry.async_snapshot_for(connection.user), "version": version}
        connection.send_message(websocket_api.event_message(msg["id"], event))

    connection.subscriptions[msg["id"]] = registry.async_subscribe(forward)
    connection.send_result(msg["id"])
    forward(registry.snapshot)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/save",
        probatio.Required("definition"): dict,
        probatio.Optional("revision"): str,
    }
)
@websocket_api.async_response
async def ws_save(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create a Studio tangram, or replace the revision that was edited."""
    try:
        revision = await hass.data[DATA_REGISTRY].async_save(msg["definition"], msg.get("revision"))
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"], {"revision": revision})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/delete",
        probatio.Required("tangram"): str,
        probatio.Required("revision"): str,
    }
)
@websocket_api.async_response
async def ws_delete(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a Studio tangram."""
    try:
        await hass.data[DATA_REGISTRY].async_delete(msg["tangram"], msg["revision"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/read_file",
        probatio.Required("tangram"): str,
    }
)
@websocket_api.async_response
async def ws_read_file(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Return the text of a tangram file."""
    try:
        result = await hass.data[DATA_REGISTRY].async_read_file(msg["tangram"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/save_file",
        probatio.Required("tangram"): str,
        probatio.Required("text"): str,
        probatio.Required("revision"): str,
        probatio.Optional("definition"): dict,
    }
)
@websocket_api.async_response
async def ws_save_file(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Write a tangram file."""
    try:
        result = await hass.data[DATA_REGISTRY].async_save_file(
            msg["tangram"], msg["text"], msg["revision"], msg.get("definition")
        )
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"], {"revision": result})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/rename",
        probatio.Required("tangram"): str,
        probatio.Required("to"): str,
        probatio.Required("revision"): str,
        probatio.Optional("update", default=False): bool,
    }
)
@websocket_api.async_response
async def ws_rename(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Give a tangram another id."""
    try:
        result = await hass.data[DATA_REGISTRY].async_rename(
            msg["tangram"], msg["to"], msg["revision"], msg["update"]
        )
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"], result)


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/save_theme",
        probatio.Required("definition"): dict,
        probatio.Optional("revision"): str,
    }
)
@websocket_api.async_response
async def ws_save_theme(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Create a Studio theme, or replace the revision that was edited."""
    try:
        revision = await hass.data[DATA_REGISTRY].async_save_theme(
            msg["definition"], msg.get("revision")
        )
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"], {"revision": revision})


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/delete_theme",
        probatio.Required("theme"): str,
        probatio.Required("revision"): str,
    }
)
@websocket_api.async_response
async def ws_delete_theme(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Delete a Studio theme."""
    try:
        await hass.data[DATA_REGISTRY].async_delete_theme(msg["theme"], msg["revision"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/global_theme",
        probatio.Required("theme"): probatio.Any(str, [str], None),
    }
)
@websocket_api.async_response
async def ws_global_theme(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Choose the theme of every tangram card, or none: a name, or a list as a card's."""
    try:
        await hass.data[DATA_REGISTRY].async_set_global_theme(msg["theme"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/use_new",
        probatio.Optional("tangrams", default=[]): [str],
        probatio.Optional("themes", default=[]): [str],
    }
)
@websocket_api.async_response
async def ws_use_new(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Take the library's new version of these, in place of the one that was kept."""
    try:
        await hass.data[DATA_REGISTRY].async_use_new(msg["tangrams"], msg["themes"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"])


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        probatio.Required("type"): "tangram_studio/theme_people",
        probatio.Required("theme"): str,
        probatio.Required("users"): [str],
    }
)
@websocket_api.async_response
async def ws_theme_people(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Choose the users whose tangram cards have an add-on, in place of everyone."""
    try:
        await hass.data[DATA_REGISTRY].async_set_theme_people(msg["theme"], msg["users"])
    except TangramError as err:
        connection.send_error(msg["id"], err.code, str(err))
    else:
        connection.send_result(msg["id"])
