/** The lists a menu can offer, by attribute: where the current value is and how to set one. */
export interface MenuSource {
  domains: readonly string[];
  /** The attribute holding the current value, or undefined when it is the state. */
  current?: string;
  service: string;
  field: string;
}

export const MENUS: Record<string, MenuSource> = {
  options: { domains: ["select", "input_select"], service: "select_option", field: "option" },
  hvac_modes: { domains: ["climate"], service: "set_hvac_mode", field: "hvac_mode" },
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
};

export const MENU_LISTS = Object.keys(MENUS) as [string, ...string[]];

export const menusOf = (domain: string): string[] =>
  MENU_LISTS.filter((list) => MENUS[list]!.domains.includes(domain));
