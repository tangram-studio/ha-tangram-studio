import type { Hass } from "../ha/types";
import type { ButtonConfig } from "../schema/components";

/**
 * A button's configuration with its `area`'s name and icon where it gives none. An area that is not
 * there says so under its id.
 */
export function withArea(hass: Hass, config: ButtonConfig): ButtonConfig {
  if (!config.area) return config;
  const area = hass.areas?.[config.area];
  const missing = hass.areas !== undefined && !area;
  return {
    ...config,
    name: config.name ?? area?.name ?? config.area,
    // Home Assistant's own for an area without one.
    icon: config.icon ?? area?.icon ?? "mdi:texture-box",
    ...(missing && { subtitle: { text: "Area not found" } }),
  };
}
