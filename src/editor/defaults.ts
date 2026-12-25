import { same } from "../schema/same";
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

const isEmpty = (value: unknown): boolean => value === undefined || value === null || value === "";

/**
 * What is given, with one parameter as its field now has it. What the tangram has by itself stays
 * its own, so that changing it there still reaches here: of a block of options, each one by itself.
 */
export function withParam(
  declared: Params | undefined,
  given: Config,
  name: string,
  value: unknown,
): Config {
  const { [name]: own, ...rest } = given;
  if (isEmpty(value)) return rest;
  const shown = withDefaults(declared, given)[name];
  if (!BLOCKS.has(declared?.[name]?.type ?? "") || !isConfig(value)) {
    return own === undefined && same(value, shown) ? rest : { ...rest, [name]: value };
  }
  const before = isConfig(own) ? own : {};
  const was = isConfig(shown) ? shown : {};
  const kept = Object.fromEntries(
    Object.entries(clean(value)).filter(
      ([key, one]) => Object.hasOwn(before, key) || !same(one, was[key]),
    ),
  );
  // An empty one that was given, such as a slider switched on, is still given.
  const stays = Object.keys(kept).length > 0 || (own !== undefined && !Object.keys(before).length);
  return stays ? { ...rest, [name]: kept } : rest;
}
