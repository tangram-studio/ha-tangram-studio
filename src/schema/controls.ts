/** What a slider can control, per domain; the first is the default. Other domains are read-only. */
export const CONTROLS = {
  light: ["brightness", "color_temp", "hue", "saturation", "color"],
  cover: ["position", "tilt"],
  valve: ["position"],
  fan: ["speed"],
  media_player: ["volume"],
  climate: ["temperature", "target_temp_low", "target_temp_high", "humidity"],
  water_heater: ["temperature"],
  humidifier: ["humidity"],
  number: ["value"],
  input_number: ["value"],
} as const satisfies Record<string, readonly string[]>;

export type Control = (typeof CONTROLS)[keyof typeof CONTROLS][number];
export const ALL_CONTROLS = [...new Set(Object.values(CONTROLS).flat())] as [Control, ...Control[]];

/** A colour is no number to count up from, so only a slider with `stops` takes it. */
export const STEPPER_CONTROLS = ALL_CONTROLS.filter((control) => control !== "color") as [
  Control,
  ...Control[],
];

export const controlsOf = (domain: string): readonly Control[] =>
  Object.hasOwn(CONTROLS, domain) ? CONTROLS[domain as keyof typeof CONTROLS] : [];
