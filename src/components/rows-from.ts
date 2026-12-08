import type { Hass } from "../ha/types";
import type { RowConfig, RowsFrom } from "../schema/components";

const isMapping = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asText = (value: unknown): string | undefined =>
  value === undefined || value === null
    ? undefined
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);

/**
 * A list's rows from an entity's attribute, as it is now: one per item. A text item is the row's
 * title; a mapping gives the fields `title` and `secondary` name. Nothing while it is not a list.
 */
export function rowsFrom(hass: Hass, from: RowsFrom): RowConfig[] {
  const items: unknown = hass.states[from.entity]?.attributes[from.attribute];
  if (!Array.isArray(items)) return [];
  return items.slice(0, from.max).map((item: unknown) => {
    const field = (name: string | undefined) =>
      name !== undefined && isMapping(item) ? asText(item[name]) : undefined;
    const title = isMapping(item) ? field(from.title) : asText(item);
    const secondary = field(from.secondary);
    return {
      value: false,
      ...from.row,
      type: "row",
      ...(title !== undefined && { title: { text: title } }),
      ...(secondary !== undefined && { secondary: { text: secondary } }),
    } as RowConfig;
  });
}
