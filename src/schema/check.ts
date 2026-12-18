import { isMap } from "../ha/maps";
import { z } from "zod";
import { MADE_INTO, MAKERS, isMaker } from "./found";
import { upgrade } from "./deprecated";
import {
  COMPONENT_SCHEMA,
  TEMPLATED_ENTITY,
  componentSchema,
  issues,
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

/**
 * Options whose templates the component leaves to the parts it makes from them, such as a list's
 * `rows_from` row, whose templates each row computes with its own line as `item`.
 */
export const passedOn = (key: string): boolean => isMaker(key);

/** Where a card stands is its wrapper's: Home Assistant's card inside does not read them. */
const PLACING = ["grid_options", "visibility"] as const;

/**
 * Inside a button, a sub-button need not repeat its type. A list with only `rows_from` has no rows of
 * its own, and so with badges and groups. An `ha_card`'s card may carry its own
 * `grid_options` and `visibility`, as on a dashboard; they are moved to the `ha_card`.
 */
/**
 * Components checked whole, with their children, normalized: a tangram's result, inside the one
 * that uses it. Its own checks are not run again there: they found nothing, and on a section of 34
 * sockets running them again took a third of resolving it. Only the schema reads it again.
 */
const checked = new WeakSet<object>();
export const markChecked = (config: Node): void => void checked.add(config);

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
  const into = MADE_INTO[String(result.type)];
  if (into && result[into] === undefined) result[into] = [];
  for (const { key, maker, part, at } of madeParts(result)) {
    result[key] = {
      ...(result[key] as Node),
      [at]: normalize(maker.type ? { type: maker.type, ...part } : part),
    };
  }
  for (const [key, type] of Object.entries(CHILDREN)) {
    const list = result[key];
    if (!Array.isArray(list)) continue;
    result[key] = list.map((item: unknown) =>
      isNode(item) ? normalize(type && item.type === undefined ? { type, ...item } : item) : item,
    );
  }
  return result;
}

/** What an option that makes parts holds of them: what each is made from, and what stands instead. */
function madeParts(config: Node) {
  return Object.entries(MAKERS).flatMap(([key, maker]) => {
    const from = config[key];
    if (!maker || !isNode(from)) return [];
    return [maker.item, "empty"].flatMap((at) => {
      const part = from[at];
      return isNode(part) && !isTemplate(part) ? [{ key, maker, part, at }] : [];
    });
  });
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

function stripComponent(config: Node): Node {
  const result: Node = {};
  for (const [key, value] of Object.entries(config)) {
    if (key in CHILDREN && Array.isArray(value)) {
      result[key] = value.map((item: unknown) => (isNode(item) ? stripComponent(item) : item));
    } else if (passedOn(key) && isNode(value)) {
      // Only its parts' options are worked out later: a template elsewhere in it never would be.
      const parts = madeParts({ [key]: value }).map(({ at, part }) => [at, stripComponent(part)]);
      result[key] = { ...value, ...Object.fromEntries(parts) };
    } else {
      const plain = isStatic(key) ? value : strip(value, key);
      if (plain !== undefined) result[key] = plain;
    }
  }
  return result;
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
  const parsed = componentSchema.safeParse(stripComponent(config));
  if (!parsed.success) return issues(parsed.error, at);
  return [
    ...unknownTemplates(config, at),
    ...mapProblems(config, at),
    ...checkWhen(config, at),
    ...checkMade(config, at),
  ];
}

/** The same for what parts are made from, here and in its children. */
function checkMade(config: Node, at: string): string[] {
  const path = (...parts: (string | number)[]) => [at, ...parts].filter((p) => p !== "").join(".");
  const problems = madeParts(config).flatMap(({ key, part, at: name }) =>
    checkComponent(part, path(key, name)),
  );
  for (const key of Object.keys(CHILDREN)) {
    const list = config[key];
    if (!Array.isArray(list)) continue;
    list.forEach((item, index) => {
      if (isNode(item) && !checked.has(item)) problems.push(...checkMade(item, path(key, index)));
    });
  }
  return problems;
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
      (value as Node[]).forEach((child, index) => {
        if (isNode(child) && !checked.has(child))
          problems.push(...mapProblems(child, [at, key, String(index)].filter(Boolean).join(".")));
      });
    } else if (!isStatic(key) && !passedOn(key)) visit(value, [key]);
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
      (value as Node[]).forEach((child, index) => {
        if (checked.has(child)) return;
        problems.push(
          ...unknownTemplates(child, [at, key, String(index)].filter(Boolean).join(".")),
        );
      });
    } else if (!isStatic(key) && !passedOn(key)) {
      visit({ [key]: value }, [], COMPONENT_SCHEMA[config.type as ComponentType]);
    }
  }
  return problems;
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
    list.forEach((item: Node, index) => {
      if (!checked.has(item)) problems.push(...checkWhen(item, path(key, index)));
    });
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
