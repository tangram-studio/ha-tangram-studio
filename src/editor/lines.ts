import { TIME_FORMATS } from "../schema/components";
import { labelFor } from "./forms";

// A line of text as a list of items, each of one kind, for the editor that shows them as rows.

type Config = Record<string, unknown>;
const isConfig = (value: unknown): value is Config =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What an item can show, in the order the editor offers it. */
export const LINE_KINDS = [
  "text",
  "state",
  "attribute",
  "name",
  "device",
  "last_changed",
  "last_updated",
  "count",
  "combine",
  "area",
  "floor",
  "temperature",
  "map",
  "template",
] as const;
export type LineKind = (typeof LINE_KINDS)[number];

export const LINE_LABELS: Record<LineKind, string> = {
  text: "Text",
  state: "State",
  attribute: "Attribute",
  name: "Name",
  device: "Device's name",
  last_changed: "Time of the last change",
  last_updated: "Time of the last update",
  count: "How many fit",
  combine: "Average, lowest, highest or sum",
  area: "Area's name",
  floor: "Floor's name",
  temperature: "Area's temperature",
  map: "Words for each state",
  template: "Template",
};

/** What an item is called once it is there: a combined one by what it shows, such as "Average". */
export function labelOfItem(item: unknown, kind: LineKind): string {
  if (kind === "count") return "How many";
  if (kind !== "combine") return LINE_LABELS[kind];
  const to = isConfig(item) ? (item.to ?? "average") : "average";
  return typeof to === "string" ? labelFor(to) : LINE_LABELS.combine;
}

/** The options each kind takes beside its own. */
export const LINE_OPTIONS: Record<LineKind, readonly string[]> = {
  text: ["italic"],
  template: ["italic"],
  name: ["entity", "prefix", "suffix", "italic"],
  device: ["entity", "prefix", "suffix", "italic"],
  state: ["entity", "format", "prefix", "suffix", "italic"],
  last_changed: ["entity", "format", "prefix", "suffix", "italic"],
  last_updated: ["entity", "format", "prefix", "suffix", "italic"],
  attribute: ["entity", "format", "prefix", "suffix", "italic"],
  count: ["one", "many", "none", "prefix", "suffix", "italic"],
  combine: ["to", "attribute", "none", "prefix", "suffix", "italic"],
  area: ["prefix", "suffix", "italic"],
  floor: ["prefix", "suffix", "italic"],
  temperature: ["prefix", "suffix", "italic"],
  map: ["default", "entity", "attribute", "prefix", "suffix", "italic"],
};
export { TIME_FORMATS };

/** Kinds that read an entity by their own name: `{ state: sensor.x }`, or `true` for its own. */
const NAMED = new Set<LineKind>(["name", "device", "state", "last_changed", "last_updated"]);

export const itemsOfLine = (line: unknown): unknown[] =>
  line === undefined || line === null || line === false ? [] : ([line].flat() as unknown[]);

/** As short as it can be written: one item by itself, and none as nothing. */
export const lineOfItems = (items: readonly unknown[]): unknown =>
  items.length > 1 ? [...items] : items[0];

export function kindOfItem(item: unknown): LineKind | undefined {
  if (typeof item === "string") return NAMED.has(item as LineKind) ? (item as LineKind) : undefined;
  if (!isConfig(item)) return undefined;
  // Two may name an attribute, so they are asked about first.
  return (["map", "combine", ...LINE_KINDS] as const).find((kind) => Object.hasOwn(item, kind));
}

/** One option of an item: its `entity` is the value of a kind that is written by its name. */
export function optionOfItem(item: unknown, option: string): unknown {
  const kind = kindOfItem(item);
  if (!kind || !isConfig(item)) return undefined;
  if (option !== "entity" || !NAMED.has(kind)) return item[option];
  return item[kind] === true ? undefined : item[kind];
}

/** Where an option of an item is, for a parameter that sets it. */
export const placeInItem = (item: unknown, option: string): string => {
  const kind = kindOfItem(item);
  return option === "entity" && kind && NAMED.has(kind) ? kind : option;
};

const short = (item: Config, kind: LineKind): unknown =>
  NAMED.has(kind) && item[kind] === true && Object.keys(item).length === 1 ? kind : item;

/** The item with an option set, or without it when it is empty. */
export function withItemOption(item: unknown, option: string, value: unknown): unknown {
  const kind = kindOfItem(item);
  if (!kind) return item;
  const node: Config = isConfig(item) ? { ...item } : { [kind]: true };
  const place = placeInItem(item, option);
  const empty = value === undefined || value === null || value === "" || value === false;
  if (!empty) node[place] = value;
  // What makes it the kind it is stays, empty.
  else if (place === kind) node[place] = NAMED.has(kind) ? true : kind === "map" ? {} : "";
  else delete node[place];
  return short(node, kind);
}

/** The kinds whose own value is a filter, and what one starts with. */
const FILTERED = new Set<LineKind>(["count", "combine"]);
const START: Partial<Record<LineKind, Config>> = {
  count: { domain: "light", state: "on" },
  combine: { device_class: "temperature" },
};

/** An item of another kind, with what both can have. */
export function asItemKind(item: unknown, to: LineKind): unknown {
  const from = kindOfItem(item);
  if (from === to) return item;
  const value = isConfig(item) && from ? item[from] : undefined;
  const words = (one: LineKind | undefined) => one === "text" || one === "template";
  let next: unknown = {
    [to]: NAMED.has(to)
      ? true
      : FILTERED.has(to)
        ? from && FILTERED.has(from)
          ? value
          : START[to]
        : to === "map"
          ? {}
          : words(to) && words(from)
            ? value
            : "",
  };
  if (!isConfig(item)) return short(next as Config, to);
  for (const option of LINE_OPTIONS[to])
    next = withItemOption(next, option, optionOfItem(item, option));
  return short(next as Config, to);
}

/** Forms leave cleared fields behind as empty values; an absent key is what they mean. */
export function clean(config: Config): Config {
  return Object.fromEntries(
    Object.entries(config).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}
