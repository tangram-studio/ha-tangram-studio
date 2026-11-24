"""Websocket API for dashboards and the Studio."""

from __future__ import annotations

from typing import Any

import probatio
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import DATA_REGISTRY
from .registry import Snapshot


@callback
@websocket_api.websocket_command({probatio.Required("type"): "tangram_studio/subscribe"})
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Send the registry now and again after every reload."""
    registry = hass.data[DATA_REGISTRY]

    @callback
    def forward(snapshot: Snapshot) -> None:
        connection.send_message(websocket_api.event_message(msg["id"], snapshot))

    connection.subscriptions[msg["id"]] = registry.async_subscribe(forward)
    connection.send_result(msg["id"])
    forward(registry.snapshot)
