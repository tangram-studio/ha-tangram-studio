"""Config flow: a single, one-click set-up step."""

from __future__ import annotations

from typing import Any

import probatio
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback

from .const import CONF_DELETE, CONF_PICKER_LIBRARY, CONF_PICKER_MINE, CONF_STARTS_NEW, DOMAIN, NAME


class TangramStudioConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add Tangram Studio. There is nothing to set up."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Confirm, then create the single entry."""
        if user_input is None:
            return self.async_show_form(step_id="user", data_schema=probatio.Schema({}))
        return self.async_create_entry(title=NAME, data={CONF_STARTS_NEW: True})

    @staticmethod
    @callback
    def async_get_options_flow(_config_entry: ConfigEntry) -> OptionsFlow:
        """Return the options."""
        return TangramStudioOptionsFlow()


class TangramStudioOptionsFlow(OptionsFlow):
    """What the card picker lists, and what happens to the tangrams on removal."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        """Ask: people's own tangrams are listed, the library's are not, and all are kept."""
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        now = self.config_entry.options
        defaults = {CONF_PICKER_MINE: True, CONF_PICKER_LIBRARY: False, CONF_DELETE: False}
        return self.async_show_form(
            step_id="init",
            data_schema=probatio.Schema(
                {
                    probatio.Required(key, default=now.get(key, default)): bool
                    for key, default in defaults.items()
                }
            ),
        )
