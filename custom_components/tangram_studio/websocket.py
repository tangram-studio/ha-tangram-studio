"""Websocket API for dashboards and the Studio."""

from __future__ import annotations

from typing import Any

import probatio
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DATA_REGISTRY
from .registry import Snapshot, TangramError


@callback
@websocket_api.websocket_command({probatio.Required("type"): "tangram_studio/subscribe"})
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the registry now and again after every change."""
    registry = hass.data[DATA_REGISTRY]

    @callback
    def forward(snapshot: Snapshot) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], snapshot))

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
