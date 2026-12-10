import { domainOf, type Hass, type HassEntity } from "../ha/types";
import { isNode, type Node } from "../schema/check";

// How the form of a list's `rows_from` reads and writes it.

/** Where the rows come from, by the keys it has. */
export const sourceOf = (from: unknown): "filter" | "attribute" | undefined =>
  !isNode(from)
    ? undefined
    : from.filter !== undefined
      ? "filter"
      : from.entity !== undefined || from.attribute !== undefined
        ? "attribute"
        : undefined;

/** The keys both sources take. */
const SHARED = ["max", "row", "empty"];

/** The other source, keeping what both take. */
export function withSource(from: unknown, source: "filter" | "attribute" | undefined): unknown {
  if (source === undefined) return undefined;
  const kept = Object.fromEntries(
    Object.entries(isNode(from) ? from : {}).filter(([key]) => SHARED.includes(key)),
  );
  return source === "filter"
    ? { filter: { domain: "light" }, ...kept }
    : { entity: "", attribute: "", ...kept };
}

/** A node with a key set, or without it when there is nothing in it. */
export function put(node: Node, key: string, value: unknown): Node {
  const nothing =
    value == null ||
    value === "" ||
    (Array.isArray(value) && !value.length) ||
    (isNode(value) && !Object.keys(value).length);
  if (!nothing) return { ...node, [key]: value };
  return Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));
}

/** One value or several, as the list a form field takes, and back: one is written without a list. */
export const several = (value: unknown): string[] =>
  value === undefined ? [] : [value].flat().map(String);
export const fewest = (value: unknown): unknown =>
  Array.isArray(value) && value.length < 2 ? value[0] : value;

/** What is asked of one attribute: values to be one of, or a range. */
export const asked = (value: unknown): { values: string[]; above?: unknown; below?: unknown } =>
  isNode(value)
    ? { values: [], above: value.above, below: value.below }
    : { values: several(value) };

/** The values worth offering for a key of the filter: those the entities of its domains have now. */
export function offered(
  hass: Hass,
  domains: string[],
  read: (entity: HassEntity) => unknown,
): string[] {
  const found = new Set<string>();
  for (const entity of Object.values(hass.states)) {
    if (!entity || (domains.length && !domains.includes(domainOf(entity.entity_id)))) continue;
    for (const value of [read(entity)].flat()) {
      if (value == null || typeof value === "object" || value === "") continue;
      // Numbers are for above and below.
      if (typeof value === "number" || Number.isFinite(Number(value))) continue;
      const text = String(value);
      if (text.length <= 40 && !/^\d{4}-\d\d-\d\d/.test(text)) found.add(text);
    }
  }
  return [...found].sort().slice(0, 100);
}

/** The attributes the entities of these domains have. */
export function attributesOf(hass: Hass, domains: string[]): string[] {
  const found = new Set<string>();
  for (const entity of Object.values(hass.states)) {
    if (!entity || (domains.length && !domains.includes(domainOf(entity.entity_id)))) continue;
    for (const name of Object.keys(entity.attributes)) found.add(name);
  }
  return [...found].sort();
}
