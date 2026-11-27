// A value picked by an entity's state: `{ map: { error: red, paused: amber }, default: green }`.
// It reads the component's own entity, or `entity`, and its state, or `attribute`. A missing
// entity reads as `missing`, so it can have a value of its own too.
import type { Hass } from "./types";

export interface ValueMap {
  map: Record<string, unknown>;
  default?: unknown;
  entity?: string;
  attribute?: string;
}

const KEYS = new Set(["map", "default", "entity", "attribute", "prefix", "suffix"]);

export const isMap = (value: unknown): value is ValueMap =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  typeof (value as ValueMap).map === "object" &&
  (value as ValueMap).map !== null &&
  !Array.isArray((value as ValueMap).map) &&
  Object.keys(value).every((key) => KEYS.has(key));

/** What a map reads: the state or attribute as text, `missing` when the entity is not there. */
export function mapKey(hass: Hass, map: ValueMap, own: string | undefined): string | undefined {
  const id = map.entity ?? own;
  if (!id) return undefined;
  const stateObj = hass.states[id];
  if (!stateObj) return "missing";
  if (map.attribute === undefined) return stateObj.state;
  const value = stateObj.attributes[map.attribute];
  return value === undefined || value === null ? undefined : String(value);
}

/** The value a map gives now; `undefined` when nothing matches and there is no default. */
export function mapValue(hass: Hass, map: ValueMap, own: string | undefined): unknown {
  const key = mapKey(hass, map, own);
  if (key !== undefined && Object.hasOwn(map.map, key)) return map.map[key];
  // YAML 1.1 reads on and off as true and false, so `on: amber` arrives as `true: amber`.
  const yaml = key === "on" ? "true" : key === "off" ? "false" : undefined;
  if (yaml !== undefined && Object.hasOwn(map.map, yaml)) return map.map[yaml];
  return map.default;
}
