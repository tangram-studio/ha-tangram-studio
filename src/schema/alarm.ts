// An alarm panel's modes: the state each leads to, its service and its feature number, with the
// icons of Home Assistant's own alarm modes (core and frontend 2026.12).

export interface AlarmMode {
  service: string;
  /** The supported-features bit it needs; disarming needs none. */
  feature?: number;
  icon: string;
  label: string;
  /** Home Assistant's own word for it, by its key, in other languages. */
  said?: string;
}

export const ALARM_MODES = {
  armed_home: {
    service: "alarm_arm_home",
    said: "ui.card.alarm_control_panel.arm_home",
    feature: 1,
    icon: "mdi:home",
    label: "Arm home",
  },
  armed_away: {
    service: "alarm_arm_away",
    said: "ui.card.alarm_control_panel.arm_away",
    feature: 2,
    icon: "mdi:lock",
    label: "Arm away",
  },
  armed_night: {
    service: "alarm_arm_night",
    said: "ui.card.alarm_control_panel.arm_night",
    feature: 4,
    icon: "mdi:moon-waning-crescent",
    label: "Arm night",
  },
  armed_vacation: {
    service: "alarm_arm_vacation",
    said: "ui.card.alarm_control_panel.arm_vacation",
    feature: 32,
    icon: "mdi:airplane",
    label: "Arm vacation",
  },
  armed_custom_bypass: {
    service: "alarm_arm_custom_bypass",
    said: "ui.card.alarm_control_panel.arm_custom_bypass",
    feature: 16,
    icon: "mdi:shield",
    label: "Custom bypass",
  },
  disarmed: {
    service: "alarm_disarm",
    said: "ui.card.alarm_control_panel.disarm",
    icon: "mdi:shield-off",
    label: "Disarm",
  },
} as const satisfies Record<string, AlarmMode>;

const modes: [string, AlarmMode][] = Object.entries(ALARM_MODES);

/** The modes an alarm panel can be put in, by its attributes. */
export function alarmModes(attributes: Record<string, unknown>): string[] {
  const supported = Number(attributes.supported_features) || 0;
  return modes
    .filter(([, { feature }]) => feature === undefined || (supported & feature) !== 0)
    .map(([mode]) => mode);
}

/** The mode a service of an alarm panel puts it in, if it is one of these. */
export const alarmModeOf = (service: string): string | undefined =>
  modes.find(([, mode]) => mode.service === service)?.[0];

/**
 * Whether Home Assistant's own cards ask for a code before this service: to disarm, whenever the
 * panel has one; to arm, only when it says arming needs it.
 */
export function wantsCode(attributes: Record<string, unknown>, service: string): boolean {
  if (!attributes.code_format || alarmModeOf(service) === undefined) return false;
  return service === "alarm_disarm" || attributes.code_arm_required === true;
}
