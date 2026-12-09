import { ALARM_MODES, alarmModes } from "./alarm";

/** The lists a menu can offer, by attribute: where the current value is and how to set one. */
export interface MenuSource {
  domains: readonly string[];
  /** The attribute holding the current value, or undefined when it is the state. */
  current?: string;
  /** The service that sets a value, given as `field`; or one for each value, which takes none. */
  service: string | Record<string, string>;
  field: string;
  /** What is offered, when no attribute of the list's name holds it. */
  offered?: (attributes: Record<string, unknown>) => string[];
  /** Icons of the values, unless the menu gives others. */
  icons?: Record<string, string>;
}

const of = <K extends "service" | "icon">(key: K): Record<string, string> =>
  Object.fromEntries(Object.entries(ALARM_MODES).map(([mode, its]) => [mode, its[key]]));

export const MENUS: Record<string, MenuSource> = {
  options: { domains: ["select", "input_select"], service: "select_option", field: "option" },
  hvac_modes: {
    domains: ["climate"],
    service: "set_hvac_mode",
    field: "hvac_mode",
    icons: {
      off: "mdi:power",
      heat: "mdi:fire",
      cool: "mdi:snowflake",
      heat_cool: "mdi:sun-snowflake-variant",
      auto: "mdi:thermostat-auto",
      dry: "mdi:water-percent",
      fan_only: "mdi:fan",
    },
  },
  preset_modes: {
    domains: ["climate", "fan"],
    current: "preset_mode",
    service: "set_preset_mode",
    field: "preset_mode",
  },
  fan_modes: {
    domains: ["climate"],
    current: "fan_mode",
    service: "set_fan_mode",
    field: "fan_mode",
  },
  swing_modes: {
    domains: ["climate"],
    current: "swing_mode",
    service: "set_swing_mode",
    field: "swing_mode",
  },
  swing_horizontal_modes: {
    domains: ["climate"],
    current: "swing_horizontal_mode",
    service: "set_swing_horizontal_mode",
    field: "swing_horizontal_mode",
  },
  source_list: {
    domains: ["media_player"],
    current: "source",
    service: "select_source",
    field: "source",
  },
  sound_mode_list: {
    domains: ["media_player"],
    current: "sound_mode",
    service: "select_sound_mode",
    field: "sound_mode",
  },
  effect_list: { domains: ["light"], current: "effect", service: "turn_on", field: "effect" },
  available_modes: { domains: ["humidifier"], current: "mode", service: "set_mode", field: "mode" },
  operation_list: {
    domains: ["water_heater"],
    current: "operation_mode",
    service: "set_operation_mode",
    field: "operation_mode",
  },
  fan_speed_list: {
    domains: ["vacuum"],
    current: "fan_speed",
    service: "set_fan_speed",
    field: "fan_speed",
  },
  activity_list: {
    domains: ["remote"],
    current: "current_activity",
    service: "turn_on",
    field: "activity",
  },
  arm_modes: {
    domains: ["alarm_control_panel"],
    service: of("service"),
    field: "arm_mode",
    offered: alarmModes,
    icons: of("icon"),
  },
};

export const MENU_LISTS = Object.keys(MENUS) as [string, ...string[]];

export const menusOf = (domain: string): string[] =>
  MENU_LISTS.filter((list) => MENUS[list]!.domains.includes(domain));

/** The values an entity offers in a list now, or undefined when it does not have the list. */
export function offeredIn(
  list: string,
  attributes: Record<string, unknown>,
): readonly string[] | undefined {
  const made = MENUS[list]?.offered?.(attributes);
  if (made) return made;
  const given = attributes[list];
  return Array.isArray(given) ? given.map(String) : undefined;
}

/** The first list that an entity of this domain really has. */
export const firstMenu = (domain: string, attributes: Record<string, unknown>) =>
  menusOf(domain).find((list) => offeredIn(list, attributes) !== undefined);
