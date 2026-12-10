import { entitiesThatFit } from "../ha/entity-filter";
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
 * A list's rows as they are now. From a filter, one per entity that fits, whose templates read it
 * as `entity`, as any row's do. From an entity's attribute, one per item: a text item is the row's
 * title; a mapping gives the fields `title` and `subtitle` name. Nothing while it is not a list.
 */
export function rowsFrom(hass: Hass, from: RowsFrom): RowConfig[] {
  if (from.filter) {
    return entitiesThatFit(hass, from.filter, from.sort)
      .slice(0, from.max)
      .map(({ entity_id }) => ({ ...from.row, type: "row", entity: entity_id }));
  }
  if (from.entity === undefined || from.attribute === undefined) return [];
  const items: unknown = hass.states[from.entity]?.attributes[from.attribute];
  if (!Array.isArray(items)) return [];
  return items.slice(0, from.max).map((item: unknown, index) => {
    const field = (name: string | undefined) =>
      name !== undefined && isMapping(item) ? asText(item[name]) : undefined;
    const title = isMapping(item) ? field(from.title) : asText(item);
    const subtitle = field(from.subtitle);
    const row = from.row && withItem(from.row, jinjaSet("item", item) + jinjaSet("index", index));
    return {
      value: false,
      ...(row as object),
      type: "row",
      ...(title !== undefined && { title: { text: title } }),
      ...(subtitle !== undefined && { subtitle: { text: subtitle } }),
    } as RowConfig;
  });
}

/** What a list without rows says when it is not told what to say. */
const NOTHING = "Nothing to show";

/**
 * The row in place of a list's made rows while there are none: the one given, or a text in italics.
 * Without either, a list with rows of its own is not empty, and shows just those.
 */
export function emptyRow(from: RowsFrom, ownRows: number): RowConfig | undefined {
  const empty = from.empty ?? (ownRows ? undefined : NOTHING);
  if (typeof empty !== "string") return empty && { ...empty, type: "row" };
  return { type: "row", title: { text: empty, italic: true }, value: false, wrap: true };
}
