import { allFound } from "../ha/entity-filter";
import type { Hass } from "../ha/types";
import type { LiveSource } from "../schema/components";
import {
  alike,
  fullestOf,
  inGroups,
  isLive,
  kindOfLive,
  replaceGroup,
  replaceMarks,
  type Live,
} from "../schema/found";

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What a list with nothing in it says when it is not told what to say. */
export const NOTHING = "Nothing to show";

const made = new WeakMap<object, Map<string, object>>();
const entities = new WeakMap<object, string>();

/**
 * What a part is made from, for one entity: the same object each time, so that a part whose entity
 * still fits is left as it is when others come and go.
 */
export function forEntity<T extends object>(from: T, entity: string): T {
  let known = made.get(from);
  if (!known) made.set(from, (known = new Map()));
  let part = known.get(entity) as T | undefined;
  if (!part) {
    part = replaceMarks(from, entity) as T;
    known.set(entity, part);
    entities.set(part, entity);
  }
  return part;
}

const groups = new WeakMap<object, Map<number, { of: string; part: object }>>();

/**
 * What a part is made from, for one group of entities: the same object while the group at its place
 * is the same. A group is known by its place, so a row stays when one of its entities changes.
 */
function forGroup<T extends object>(
  from: T,
  group: readonly string[],
  place: number,
  fullest: number,
): T {
  let known = groups.get(from);
  if (!known) groups.set(from, (known = new Map()));
  const of = `${fullest} ${group.join(" ")}`;
  const before = known.get(place);
  if (before?.of === of) return before.part as T;
  const part = alike(replaceGroup(from, group) as T, group.length, fullest);
  known.set(place, { of, part });
  entities.set(part, `group ${place}`);
  return part;
}

/**
 * Tells the parts of a list apart: a repeated one by its entity, any other by its place among those
 * that are not, so that neither is drawn anew when the other kind comes and goes.
 */
export function keysOf(parts: readonly object[]): string[] {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    const entity = entities.get(part) ?? "";
    const count = seen.get(entity) ?? 0;
    seen.set(entity, count + 1);
    return `${entity}#${count}`;
  });
}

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
  if (!isNode(value)) return value;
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
 * A row for each item of the list an entity's attribute holds: a text item is the row's title; a
 * mapping gives the fields `title` and `subtitle` name. None while it is not a list.
 */
function rowsOfAttribute(hass: Hass, from: LiveSource, row: Node): Node[] {
  const items: unknown = hass.states[from.entity!]?.attributes[from.attribute!];
  if (!Array.isArray(items)) return [];
  return items.map((item: unknown, index) => {
    const field = (name: string | undefined) =>
      name !== undefined && isNode(item) ? asText(item[name]) : undefined;
    const title = isNode(item) ? field(from.title) : asText(item);
    const subtitle = field(from.subtitle);
    return {
      value: false,
      ...(withItem(row, jinjaSet("item", item) + jinjaSet("index", index)) as Node),
      ...(title !== undefined && { title: { text: title } }),
      ...(subtitle !== undefined && { subtitle: { text: subtitle } }),
    };
  });
}

/** What a repeat draws now, and how many more there are than its `max`. */
function drawn(hass: Hass, live: Live): { parts: Node[]; more: number } {
  const from = live.$each as LiveSource;
  const parts = [live.render].flat();
  const over = (count: number) => Math.max(0, count - (from.max ?? count));
  if (kindOfLive(live) === "attribute") {
    const all = parts.map((part) => rowsOfAttribute(hass, from, part));
    return {
      parts: all.flatMap((rows) => rows.slice(0, from.max)),
      more: over(all[0]?.length ?? 0),
    };
  }
  const all = allFound(hass, from);
  const ids = all.slice(0, from.max);
  const more = over(all.length);
  if (live.split !== undefined) {
    const groups = inGroups(ids, live.split, live.rest_first);
    const fullest = fullestOf(groups);
    return {
      parts: groups.flatMap((group, place) =>
        parts.map((part) => forGroup(part, group, place, fullest)),
      ),
      more,
    };
  }
  return { parts: ids.flatMap((id) => parts.map((part) => forEntity(part, id))), more };
}

const line = (text: string): Node => ({
  type: "row",
  title: { text, italic: true },
  value: false,
  overflow: "wrap",
});
/** A text in the place of a list's parts, as a part that list takes; none where it takes no text. */
const TEXT: Record<string, ((text: string) => Node) | undefined> = {
  rows: line,
  parts: line,
  header: line,
  cards: (text) => ({ type: "list", grid_options: { columns: 12 }, rows: [line(text)] }),
  badges: (text) => ({ type: "badge", title: { text, italic: true } }),
  sub_buttons: (text) => ({
    type: "sub_button",
    title: { text, italic: true },
    show_icon: false,
    background: "transparent",
  }),
  elements: (text) => ({ type: "text", position: "bottom", title: { text, italic: true } }),
};
TEXT.bottom = TEXT.sub_buttons;

/** How many more there are: among rows in line with their titles, so with an icon where they have one. */
const others = (key: string, text: string, like: Node): Node | undefined =>
  key === "rows"
    ? {
        ...line(text),
        title: { text },
        color: "disabled",
        ...(like.show_icon === false ? { show_icon: false } : { icon: "mdi:dots-horizontal" }),
      }
    : TEXT[key]?.(text);

/** Lists that say so when nothing at all is in them. */
const LISTS = ["rows", "parts", "cards", "badges"];
const SAYS_SO = new Set(LISTS);
/** What a list can hold and still have nothing in it. */
const SETTING = new Set(["heading", "spacer", "divider"]);

/** Whether a component has nothing in its list now: only what repeats nothing, or holds nothing. */
export function hasNothing(hass: Hass, config: Node): boolean {
  const lists = LISTS.map((key) => config[key]).filter(Array.isArray) as unknown[][];
  return lists.flat().every((item) => {
    if (isLive(item)) return !drawn(hass, item).parts.length;
    if (!isNode(item)) return true;
    return SETTING.has(String(item.type)) || (item.hide_empty === true && hasNothing(hass, item));
  });
}

/**
 * A list's parts as they are now: in place of each live repeat, its part for each entity that fits,
 * or what stands there while none do.
 */
export function partsNow(hass: Hass, key: string, list: readonly unknown[]): unknown[] {
  if (!list.some(isLive)) return list as unknown[];
  const found = list.map((item) => (isLive(item) ? drawn(hass, item) : undefined));
  const each = list.map((item, index) => found[index]?.parts ?? [item]);
  let bare =
    SAYS_SO.has(key) &&
    each.every((parts, index) =>
      isLive(list[index])
        ? !parts.length && list[index].empty === undefined
        : isNode(parts[0]) &&
          (SETTING.has(String(parts[0].type)) ||
            (parts[0].hide_empty === true && hasNothing(hass, parts[0]))),
    );
  return each.flatMap((parts, index) => {
    const item = list[index];
    if (!isLive(item)) return parts;
    if (parts.length) {
      const more = found[index]!.more;
      const count = new Intl.NumberFormat(hass.locale?.language).format(more);
      const said =
        more && item.more
          ? others(key, item.more.replaceAll("{count}", count), parts[0] as Node)
          : undefined;
      return [...(item.heading ? [item.heading] : []), ...parts, ...(said ? [said] : [])];
    }
    const empty = item.empty ?? (bare ? NOTHING : undefined);
    bare = false;
    if (typeof empty !== "string") return empty ? [empty] : [];
    const text = TEXT[key]?.(empty);
    return text ? [text] : [];
  });
}
