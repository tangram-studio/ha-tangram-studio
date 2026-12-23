import { clean } from "./lines";

type Config = Record<string, unknown>;
// A toggle that is absent means on for these; the form must not show them as off.
export const SLIDER_ON = { enabled: true, haptic: true, free: true };

const BLOCKS = new Set(["style", "slider", "menu", "stepper", "commands"]);
export const STEPPER_ON = { enabled: true, haptic: true };
const ON: Record<string, Config> = {
  slider: SLIDER_ON,
  menu: { enabled: true, show_arrow: true },
  stepper: STEPPER_ON,
  commands: { enabled: true },
};

type Params = Record<string, { type: string; default?: unknown }>;

const isConfig = (value: unknown): value is Config =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What the form shows: the given values over the tangram's defaults, block options one by one. */
export function withDefaults(declared: Params | undefined, given: Config): Config {
  const shown: Config = { ...given };
  for (const [name, { type, default: value }] of Object.entries(declared ?? {})) {
    const own = given[name];
    if (BLOCKS.has(type)) {
      shown[name] = {
        ...(ON[type] ?? {}),
        ...(isConfig(value) ? value : {}),
        ...(isConfig(own) ? own : {}),
      };
    } else if (own === undefined && value !== undefined) shown[name] = value;
  }
  return shown;
}

/** A list goes through the form as a copy. */
const same = (a: unknown, b: unknown): boolean =>
  a === b || (Array.isArray(a) && JSON.stringify(a) === JSON.stringify(b));

/** Keeps what the user set and leaves defaults to the tangram, so changing one still reaches here. */
export function changed(value: Config, given: Config, shown: Config): Config {
  const result: Config = {};
  for (const [key, v] of Object.entries(clean(value))) {
    if (isConfig(v) && !("action" in v)) {
      const block = changed(
        v,
        isConfig(given[key]) ? given[key] : {},
        isConfig(shown[key]) ? shown[key] : {},
      );
      if (Object.keys(block).length) result[key] = block;
    } else if (Object.hasOwn(given, key) || !same(v, shown[key])) result[key] = v;
  }
  return result;
}
