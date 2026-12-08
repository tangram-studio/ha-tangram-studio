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

/** A Jinja `set` of a value, given as JSON inside a quoted string. */
const jinjaSet = (name: string, value: unknown): string =>
  `{% set ${name} = '${JSON.stringify(value ?? null)
    .replaceAll("\\", "\\\\")
    .replaceAll("'", "\\'")}' | from_json %}`;

/**
 * The row's templates, each reading its own line as `item` and its place as `index` (from 0), so
 * each row can choose its own bullet, icon or colour. Conditions' `value_template` too.
 */
function withItem(value: unknown, prefix: string): unknown {
  if (Array.isArray(value)) return value.map((child) => withItem(child, prefix));
  if (!isMapping(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      (key === "template" || key === "value_template") && typeof child === "string"
        ? prefix + child
        : withItem(child, prefix),
    ]),
  );
}

/**
 * A list's rows from an entity's attribute, as it is now: one per item. A text item is the row's
 * title; a mapping gives the fields `title` and `secondary` name. Nothing while it is not a list.
 */
export function rowsFrom(hass: Hass, from: RowsFrom): RowConfig[] {
  const items: unknown = hass.states[from.entity]?.attributes[from.attribute];
  if (!Array.isArray(items)) return [];
  return items.slice(0, from.max).map((item: unknown, index) => {
    const field = (name: string | undefined) =>
      name !== undefined && isMapping(item) ? asText(item[name]) : undefined;
    const title = isMapping(item) ? field(from.title) : asText(item);
    const secondary = field(from.secondary);
    const row = from.row && withItem(from.row, jinjaSet("item", item) + jinjaSet("index", index));
    return {
      value: false,
      ...(row as object),
      type: "row",
      ...(title !== undefined && { title: { text: title } }),
      ...(secondary !== undefined && { secondary: { text: secondary } }),
    } as RowConfig;
  });
}
