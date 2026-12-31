import { isMap } from "../ha/maps";
import { z } from "zod";
import { isLive, kindOfLive, partsOfLive, type Live } from "./found";
import { upgrade } from "./deprecated";
import {
  COMPONENT_SCHEMA,
  TEMPLATED_ENTITY,
  PLACES,
  componentSchema,
  issues,
  liveSourceSchema,
  movingPlaceSchema,
  type ComponentType,
  type Template,
} from "./components";

// Almost any option may be `{ template: ... }` instead of a value. The schema describes the values,
// so a component is checked with its templates taken out, and the values they give are checked when
// they arrive (src/components/dynamic.ts).

export type Node = Record<string, unknown>;
export const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isTemplate = (value: unknown): value is Template =>
  isNode(value) && typeof value.template === "string" && Object.keys(value).length === 1;

/** Text lines have template items of their own. */
const LINES = new Set(["title", "subtitle", "value", "line"]);
/** Components inside a component; each computes its own options. */
export const CHILDREN: Record<string, ComponentType | undefined> = {
  sub_buttons: "sub_button",
  bottom: "sub_button",
  rows: "row",
  badges: "badge",
  cards: undefined,
  parts: undefined,
  header: undefined,
  tabs: "tab",
  elements: undefined,
};
/** Options that never hold a template in place of a value. */
export const isStatic = (key: string): boolean =>
  LINES.has(key) ||
  key in CHILDREN ||
  key === "type" ||
  key === "card" ||
  key === "when" ||
  key === "visibility" ||
  key === "grid_options";

/** The lists of parts that may be left out. */
const LISTS: Record<string, string | undefined> = {
  list: "rows",
  badges: "badges",
  group: "cards",
  tab: "cards",
};

/**
 * The parts in a list, each with where it is: of a live repeat, what it repeats and what stands
 * there while there is nothing to repeat over.
 */
export const partsIn = (list: unknown[]): { at: (string | number)[]; part: Node }[] =>
  list.flatMap((item, index) =>
    isLive(item)
      ? partsOfLive(item).map(({ at, part }) => ({ at: [index, ...at], part }))
      : isNode(item)
        ? [{ at: [index], part: item }]
        : [],
  );

/** A part without its place, which only one on a canvas or a picture has: its schema has none. */
const unplaced = (key: string, part: Node): Node => {
  if (key !== "elements") return part;
  const own = { ...part };
  delete own.place;
  if (Array.isArray(own.when))
    own.when = own.when.map((entry: unknown) => {
      if (!isNode(entry) || !isNode(entry.set)) return entry;
      const set = { ...entry.set };
      delete set.place;
      return { ...entry, set };
    });
  return own;
};

/** What a part's place may become, by a map in it or by its `when`. */
function checkPlaces(part: Node, at: string): string[] {
  const { place } = part;
  const moves = (Array.isArray(part.when) ? part.when : []).flatMap((entry: unknown, index) =>
    isNode(entry) && isNode(entry.set) && "place" in entry.set
      ? [{ to: entry.set.place, where: `${at}.when.${index}.set.place` }]
      : [],
  );
  const becomes = [
    ...(isMap(place) ? [{ to: place as unknown, where: `${at}.place` }] : []),
    ...moves,
  ];
  if (place === "band" && moves.length)
    return [`${moves[0]!.where}: a part in the band stays there; hide it, and show another`];
  return becomes.flatMap(({ to, where }) =>
    (isMap(to) ? [...Object.values(to.map), ...("default" in to ? [to.default] : [])] : [to])
      .filter((one) => !movingPlaceSchema.safeParse(strip(one)).success)
      .map((one) =>
        one === "band"
          ? `${where}: a part cannot move to the band; hide it, and show another there`
          : `${where}: is ${PLACES.join(", ")}, or a block with at, x, y, width and height`,
      ),
  );
}

/** Where a card stands is its wrapper's: Home Assistant's card inside does not read them. */
const PLACING = ["grid_options", "visibility"] as const;

/**
 * Components checked whole, with their children, normalized: a tangram's result, inside the one
 * that uses it. Its own checks are not run again there: they found nothing, and on a section of 34
 * sockets running them again took a third of resolving it. Only the schema reads it again.
 */
const checked = new WeakSet<object>();
export const markChecked = (config: Node): void => void checked.add(config);

/**
 * Inside a button, a sub-button need not repeat its type. An `ha_card`'s card may carry its own
 * `grid_options` and `visibility`, as on a dashboard; they are moved to the `ha_card`.
 */
export function normalize(config: Node): Node {
  if (checked.has(config)) return config;
  const result: Node = { ...upgrade(config) };
  if (result.type === "ha_card" && isNode(result.card)) {
    const card: Node = { ...result.card };
    for (const key of PLACING) {
      if (card[key] === undefined) continue;
      if (
        key === "visibility" &&
        Array.isArray(result.visibility) &&
        Array.isArray(card.visibility)
      ) {
        result.visibility = [...card.visibility, ...result.visibility];
      } else if (result[key] === undefined) {
        result[key] = card[key];
      }
      delete card[key];
    }
    result.card = card;
  }
  const own = LISTS[String(result.type)];
  if (own && result[own] === undefined) result[own] = [];
  for (const [key, type] of Object.entries(CHILDREN)) {
    const list = result[key];
    if (!Array.isArray(list)) continue;
    const part = (item: unknown) =>
      isNode(item) && !isTemplate(item)
        ? normalize(type && item.type === undefined ? { type, ...item } : item)
        : item;
    result[key] = list.map((item: unknown) =>
      isLive(item)
        ? {
            ...item,
            render: Array.isArray(item.render) ? item.render.map(part) : part(item.render),
            ...(item.heading !== undefined && { heading: part(item.heading) }),
            ...(item.empty !== undefined && { empty: part(item.empty) }),
          }
        : part(item),
    );
  }
  return result;
}

function strip(value: unknown, key?: string): unknown {
  // What other options need is there, whatever the template gives.
  if (isTemplate(value))
    return key === "entity" ? TEMPLATED_ENTITY : key === "area" ? "templated" : undefined;
  if (isMap(value)) return undefined;
  if (Array.isArray(value)) return value.map((item) => strip(item));
  if (!isNode(value)) return value;
  const result: Node = {};
  for (const [k, child] of Object.entries(value)) {
    const plain = strip(child, k);
    if (plain !== undefined) result[k] = plain;
  }
  return result;
}

/**
 * What the schema reads: without templates, and with a part of each live repeat in its place, as its
 * parts are what the list has to take. `turn` says which of them, where there are several.
 */
function stripComponent(config: Node, turn = 0): Node {
  const result: Node = {};
  for (const [key, value] of Object.entries(config)) {
    if (key in CHILDREN && Array.isArray(value)) {
      result[key] = value.map((item: unknown) => {
        const part = isLive(item) ? turnOf(item, turn)?.part : item;
        return isNode(part) ? stripComponent(part, turn) : part;
      });
    } else {
      const plain = isStatic(key) ? value : strip(value, key);
      if (plain !== undefined) result[key] = plain;
    }
  }
  return result;
}
const turnOf = (live: Live, turn: number) => {
  const parts = partsOfLive(live);
  return parts[turn] ?? parts[0];
};
/** How many turns it takes to read every part of every live repeat in it. */
const turnsOf = (config: Node): number =>
  Math.max(
    1,
    ...Object.keys(CHILDREN).flatMap((key) => {
      const list = config[key];
      if (!Array.isArray(list)) return [];
      return [
        ...list.map((item) => (isLive(item) ? partsOfLive(item).length : 1)),
        ...partsIn(list).map(({ part }) => (checked.has(part) ? 1 : turnsOf(part))),
      ];
    }),
  );

/** Where a path of what the schema read is in the configuration: inside a live repeat's part. */
function writtenAt(config: Node, path: PropertyKey[], turn: number): PropertyKey[] {
  let at: unknown = config;
  return path.flatMap((key) => {
    at = isNode(at) || Array.isArray(at) ? (at as Node)[String(key)] : undefined;
    const one = isLive(at) ? turnOf(at, turn) : undefined;
    if (!one) return [key];
    at = one.part;
    return [key, ...one.at];
  });
}

/** Lays options over others: blocks one option at a time, everything else whole. */
export function overlay(base: Node, over: Node): Node {
  const result: Node = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const old = result[key];
    result[key] =
      BLOCK_KEYS.has(key) && isNode(value) && isNode(old) && !isTemplate(value) && !isTemplate(old)
        ? { ...old, ...value }
        : value;
  }
  return result;
}
/** The options that a `when` entry merges into, key by key, rather than replaces. */
export const BLOCK_KEYS = new Set(["style", "slider", "menu", "stepper", "commands"]);

/** Every problem of a normalized component, its children and its conditional options. */
export function checkComponent(config: Node, at = ""): string[] {
  const problems = checkLive(config, at);
  for (let turn = 0; turn < turnsOf(config); turn++) {
    const read = stripComponent(config, turn);
    const parsed = componentSchema.safeParse(read);
    if (!parsed.success)
      problems.push(...issues(parsed.error, at, (path) => writtenAt(config, path, turn), read));
  }
  // Said once, and by what it is: the schema may have found no fault, or another one.
  const templates = bareTemplates(config, at);
  if (templates.length)
    return [
      ...templates,
      ...problems.filter((one) => !templates.some((t) => one.startsWith(t.split(": ")[0]! + ":"))),
    ];
  if (problems.length) return [...new Set(problems)];
  return [...unknownTemplates(config, at), ...mapProblems(config, at), ...checkWhen(config, at)];
}

/** The problems of what its live repeats go through, and those of its parts. */
function checkLive(config: Node, at: string): string[] {
  const path = (...parts: (string | number)[]) => [at, ...parts].filter((p) => p !== "").join(".");
  return Object.keys(CHILDREN).flatMap((key) => {
    const list = config[key];
    if (!Array.isArray(list)) return [];
    return [
      ...list.flatMap((item, index) => {
        if (!isLive(item)) return [];
        const from = liveSourceSchema.safeParse(item.$each);
        const here = path(key, index);
        return [
          ...(from.success ? [] : issues(from.error, `${here}.$each`)),
          ...(item.empty === undefined || typeof item.empty === "string"
            ? item.empty === ""
              ? [`${here}.empty: is a text or a part, not empty itself`]
              : []
            : isNode(item.empty) && !isTemplate(item.empty)
              ? []
              : [`${here}.empty: is a text or a part`]),
          ...(item.more === undefined
            ? []
            : typeof item.more !== "string" || item.more === ""
              ? [`${here}.more: is a text`]
              : item.$each.max === undefined
                ? [`${here}.more: needs a max, as it says how many more there are`]
                : []),
          ...(item.heading === undefined || (isNode(item.heading) && !isTemplate(item.heading))
            ? []
            : [`${here}.heading: is a part`]),
          ...(kindOfLive(item) === "attribute" &&
          partsOfLive(item).some(
            ({ at: [where], part }) => where === "render" && part.type !== "row",
          )
            ? [`${here}.render: an attribute's list makes rows`]
            : []),
        ];
      }),
      ...partsIn(list).flatMap(({ at: inside, part }) =>
        checked.has(part) ? [] : checkLive(part, path(key, ...inside)),
      ),
    ];
  });
}

/** Values in maps that their option cannot take. */
function mapProblems(config: Node, at: string): string[] {
  const problems: string[] = [];
  const type = String(config.type);
  const visit = (value: unknown, path: string[]): void => {
    if (isMap(value)) {
      const values = [...Object.values(value.map), ...("default" in value ? [value.default] : [])];
      for (const given of values) {
        if (!coerce(type, path, given).ok) {
          const where = [at, ...path].filter(Boolean).join(".");
          problems.push(`${where}: the map gives ${JSON.stringify(given)}, which it cannot be`);
        }
      }
    } else if (Array.isArray(value)) value.forEach((item, i) => visit(item, [...path, String(i)]));
    else if (isNode(value) && !isTemplate(value))
      for (const [key, child] of Object.entries(value)) visit(child, [...path, key]);
  };
  for (const [key, value] of Object.entries(config)) {
    if (key in CHILDREN && Array.isArray(value)) {
      for (const { at: inside, part } of partsIn(value))
        if (!checked.has(part))
          problems.push(
            ...mapProblems(part, [at, key, ...inside].filter((p) => p !== "").join(".")),
          );
    } else if (!isStatic(key)) visit(value, [key]);
  }
  return problems;
}

/** Templates under options that don't exist; taking them out hid them from the schema. */
function unknownTemplates(config: Node, at: string): string[] {
  const problems: string[] = [];
  const visit = (value: unknown, path: string[], schema: unknown): void => {
    const inner = unwrap(schema);
    if (Array.isArray(value)) {
      const item = kind(inner) === "array" ? (inner as z.ZodArray).element : undefined;
      value.forEach((child, index) => visit(child, [...path, String(index)], item));
    } else if (isNode(value) && !isTemplate(value) && kind(inner) === "object") {
      const object = inner as z.ZodObject;
      const shape = object.shape as Node;
      for (const [key, child] of Object.entries(value)) {
        const here = [...path, key];
        if (key in shape) visit(child, here, shape[key]);
        else if (isTemplate(child) && kind(object.def.catchall) === "never") {
          problems.push(`${[at, ...here].filter(Boolean).join(".")}: there is no such option`);
        }
      }
    }
  };
  for (const [key, value] of Object.entries(config)) {
    if (key in CHILDREN && Array.isArray(value)) {
      for (const { at: inside, part } of partsIn(value))
        if (!checked.has(part))
          problems.push(
            ...unknownTemplates(
              unplaced(key, part),
              [at, key, ...inside].filter((p) => p !== "").join("."),
            ),
          );
    } else if (!isStatic(key)) {
      visit({ [key]: value }, [], COMPONENT_SCHEMA[config.type as ComponentType]);
    }
  }
  return problems;
}

/** Options that go to Home Assistant or to CSS as they are, or hold a text with templates of its own. */
const AS_THEY_ARE = /(^|_)(action|card|when|visibility|open_when|close_when|hidden)$/;

/** Templates written as plain texts, as other cards take them: here they would be drawn as they are. */
function bareTemplates(config: Node, at: string): string[] {
  const visit = (value: unknown, path: string, key: string): string[] =>
    typeof value === "string"
      ? /\{\{|\{%/.test(value) && !LINES.has(key)
        ? [`${path}: a template is written { template: "${value.trim()}" }`]
        : []
      : Array.isArray(value)
        ? value.flatMap((one, index) =>
            isNode(one) && checked.has(one) ? [] : visit(one, `${path}.${index}`, key),
          )
        : isNode(value) && !isTemplate(value) && !LINES.has(key)
          ? Object.entries(value).flatMap(([name, one]) =>
              AS_THEY_ARE.test(name) ? [] : visit(one, path ? `${path}.${name}` : name, name),
            )
          : [];
  return visit(config, at, "");
}

function checkWhen(config: Node, at: string): string[] {
  const problems: string[] = [];
  const path = (...parts: (string | number)[]) => [at, ...parts].filter((p) => p !== "").join(".");
  if (Array.isArray(config.when)) {
    const { when, ...base } = config;
    (when as { set: Node }[]).forEach(({ set }, index) => {
      const where = path("when", index, "set");
      for (const key of ["type", "when", "visibility", "grid_options"]) {
        if (key in set) problems.push(`${where}.${key}: cannot be changed by a condition`);
      }
      if (problems.length) return;
      const merged = normalize(overlay(base, set));
      // Children the entry leaves alone were checked with the base, their own `when` included;
      // checking them again under every entry multiplied with each level of nesting.
      for (const key of Object.keys(CHILDREN)) {
        if (!(key in set) && Array.isArray(merged[key])) merged[key] = [];
      }
      problems.push(...checkComponent(merged, where));
    });
  }
  for (const key of Object.keys(CHILDREN)) {
    const list = config[key];
    if (!Array.isArray(list)) continue;
    for (const { at: inside, part } of partsIn(list))
      if (!checked.has(part)) {
        const where = path(key, ...inside);
        if (key === "elements") problems.push(...checkPlaces(part, where));
        problems.push(...checkWhen(unplaced(key, part), where));
      }
  }
  return problems;
}

/**
 * A schema's kind, read from its definition: `instanceof` on zod's classes checks every trait,
 * and this runs for every option of every card a page resolves.
 */
const kind = (schema: unknown): string | undefined =>
  (schema as { _zod?: { def?: { type?: string } } } | undefined)?._zod?.def?.type;

function unwrap(schema: unknown): unknown {
  let inner = schema;
  while (kind(inner) === "optional" || kind(inner) === "default") {
    inner = (inner as z.ZodOptional | z.ZodDefault).unwrap();
  }
  return inner;
}

/** The schema of one option, or undefined where anything goes. */
export function schemaAt(type: string, path: string[]): z.ZodType | undefined {
  let schema: unknown = COMPONENT_SCHEMA[type as ComponentType];
  for (const key of path) {
    const inner = unwrap(schema);
    schema = kind(inner) === "object" ? ((inner as z.ZodObject).shape as Node)[key] : undefined;
    if (!schema) return undefined;
  }
  return schema as z.ZodType;
}

const TRUE = new Set(["true", "on", "yes", "1"]);
const FALSE = new Set(["false", "off", "no", "0"]);

/** A template gives text, a number or a list, whatever its output looks like. Make it what the option takes. */
export function coerce(
  type: string,
  path: string[],
  value: unknown,
): { ok: boolean; value?: unknown } {
  if (value === null || value === "" || value === "None") return { ok: true };
  const schema = schemaAt(type, path);
  if (!schema) return { ok: true, value };
  const word = String(value).trim().toLowerCase();
  const candidates = [
    value,
    ...(typeof value === "object" ? [] : [String(value)]),
    ...(TRUE.has(word) ? [true] : FALSE.has(word) ? [false] : []),
    ...(word !== "" && Number.isFinite(Number(word)) ? [Number(word)] : []),
  ];
  for (const candidate of candidates) {
    if (schema.safeParse(candidate).success) return { ok: true, value: candidate };
  }
  return { ok: false };
}
