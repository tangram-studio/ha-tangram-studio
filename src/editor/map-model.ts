import type { ValueMap } from "../ha/maps";
import type { Field } from "./forms";

// A value map as rows of a form, and back. Kept apart from the element so it can be tested.

export interface MapRow {
  key: string;
  value: unknown;
}

/** Fields whose value can be picked by state: one plain value, not a list or a block. */
export function mappable(field: Field): boolean {
  const selector = field.selector ?? {};
  // A theme is the same whatever the state; a `when` rule changes it.
  if (field.addOns) return false;
  if ("icon" in selector || "ui_color" in selector) return true;
  if ("text" in selector) return !(selector.text as { multiline?: boolean }).multiline;
  if ("select" in selector) return !(selector.select as { multiple?: boolean }).multiple;
  return "number" in selector;
}

export const mapRows = (map: ValueMap): MapRow[] =>
  Object.entries(map.map).map(([key, value]) => ({ key, value }));

/**
 * The map with these rows, and other settings changed. Rows with the same state keep the first;
 * a row without a state is kept as an empty key so that it can be filled in.
 */
export function withMapRows(
  map: ValueMap,
  rows: readonly MapRow[],
  changes: Partial<Pick<ValueMap, "entity" | "attribute">> = {},
): ValueMap {
  const entries: [string, unknown][] = [];
  for (const { key, value } of rows) {
    if (!entries.some(([other]) => other === key)) entries.push([key, value ?? null]);
  }
  const next: ValueMap = { ...map, ...changes, map: Object.fromEntries(entries) };
  for (const key of ["entity", "attribute", "default"] as const) {
    if (next[key] === undefined || next[key] === "") delete next[key];
  }
  return next;
}
