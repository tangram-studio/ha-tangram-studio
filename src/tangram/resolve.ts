import {
  COMPONENT_LEVEL,
  actionSchema,
  issues,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
  commandsOptionsSchema,
  styleSchema,
  textLineSchema,
  type ComponentConfig,
  type ComponentType,
} from "../schema/components";
import { conditionsSchema } from "../schema/conditions";
import {
  foundName,
  alike,
  fullestOf,
  inGroups,
  isLive,
  kindOfLive,
  mark,
  partsOfLive,
  takesEntity,
  type Live,
} from "../schema/found";
import { isMap } from "../ha/maps";
import { warn } from "../schema/deprecated";
import { byNewNames, namesBefore, oldNames, type History, type HISTORY } from "./history";
import { fillText } from "./texts";
import { asThemeNames, themeList } from "./themes";
import { CHILDREN, checkComponent, isTemplate, markChecked, normalize } from "../schema/check";
import {
  isMet,
  acceptedTypes,
  acceptsInWords,
  definitionSchema,
  asFields,
  hasFields,
  impliedType,
  instanceSchema,
  type Definition,
  type ListParam,
  type Param,
} from "../schema/tangram";

export interface RegistryEntry {
  /** Where it is defined, for people: a file, or the Studio. */
  file: string;
  /**
   * `shipped` is an original (`std_light`), `standard` its plain name (`light`) for as long as nobody
   * has changed it.
   */
  origin?: "shipped" | "standard" | "file" | "studio";
  /** Changes with every change of it. */
  revision?: string;
  /** Whether the Studio can write the file it is in. */
  writable?: boolean;
  /** One of the library's from before an update, kept as it was: a newer card may use it. */
  earlier?: boolean;
  /** Why it cannot be put together with the tangram it extends. */
  problem?: string;
  /** Whole: what it extends is already in it. */
  definition: unknown;
}
/** Old names of renamed tangrams. Not a key like the others: lists of tangrams don't show them. */
export const ALIASES = Symbol("aliases");
export type Tangrams = Record<string, RegistryEntry> & {
  [ALIASES]?: Record<string, string>;
  [HISTORY]?: History;
};

/** The id a name stands for, which may be an old one; undefined if there is no such tangram. */
export function idOf(name: string, tangrams: Tangrams): string | undefined {
  if (Object.hasOwn(tangrams, name)) return name;
  const aliases = tangrams[ALIASES] ?? {};
  const target = Object.hasOwn(aliases, name) ? aliases[name]! : undefined;
  return target !== undefined && Object.hasOwn(tangrams, target) ? target : undefined;
}

export type Resolved = { ok: true; config: ComponentConfig } | { ok: false; errors: string[] };

type Node = Record<string, unknown>;

class ResolveError extends Error {
  constructor(readonly errors: string[]) {
    super(errors.join("\n"));
  }
}

interface Scope {
  where: string;
  params: Node;
  slots: Record<string, unknown[]>;
  definition?: Definition;
  stack: string[];
  /** The items of the `$each` loops this part is inside, by the name each gives them. */
  items?: Record<string, { value: unknown; index: number }>;
  /** Inside another project's card, whose own code may say `${...}`: only known names are filled in. */
  foreign?: boolean;
  /** How many repeats over a filter's entities this is inside, its callers' too. */
  made?: number;
}

const BLOCKS = {
  style: styleSchema,
  slider: sliderOptionsSchema,
  menu: menuOptionsSchema,
  stepper: stepperOptionsSchema,
  commands: commandsOptionsSchema,
};
// Computed values are allowed wherever a plain one is.
const COMPUTABLE = ["string", "icon", "color", "boolean", "number", "enum", "entity", "area"];

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const own = (object: object, key: string): boolean => Object.hasOwn(object, key);
const plainly = (id: string): string => id.replace(/^std_/, "");

/** The name in `{ $param: name }` or `{ $slot: name }`, or undefined for any other mapping. */
function reference(
  node: Node,
  kind: "$param" | "$slot" | "$item" | "$index",
  where: string,
): string | undefined {
  if (!own(node, kind)) return undefined;
  const name = node[kind];
  if (Object.keys(node).length !== 1 || typeof name !== "string") {
    throw new ResolveError([`${where}: ${kind} must stand alone, as { ${kind}: name }`]);
  }
  return name;
}

const withoutTemplates = (value: unknown): unknown =>
  isNode(value)
    ? Object.fromEntries(Object.entries(value).filter(([, child]) => !isTemplate(child)))
    : value;

function checkParam(param: Exclude<Param, ListParam>, value: unknown): string | undefined {
  if (isTemplate(value) && COMPUTABLE.includes(param.type)) return undefined;
  // A value per state: each of its values is checked as the parameter's own.
  if (isMap(value) && COMPUTABLE.includes(param.type)) {
    const values = [
      ...Object.values(value.map),
      ...(value.default === undefined ? [] : [value.default]),
    ];
    for (const one of values) {
      const why = checkParam(param, one);
      if (why) return `${why}, in each of its values`;
    }
    return undefined;
  }
  const text = typeof value === "string";
  switch (param.type) {
    case "string":
    case "template":
    case "color":
      return text ? undefined : "must be text";
    case "area":
      return text && value ? undefined : "must be an area id";
    case "icon":
      return text && /^[a-z0-9-]+:[a-z0-9-]+$/i.test(value) ? undefined : "must be an icon";
    case "boolean":
      return typeof value === "boolean" ? undefined : "must be true or false";
    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) return "must be a number";
      if (param.min !== undefined && value < param.min) return `must be at least ${param.min}`;
      if (param.max !== undefined && value > param.max) return `must be at most ${param.max}`;
      return undefined;
    case "enum":
      return text && param.options.includes(value)
        ? undefined
        : `must be one of ${param.options.join(", ")}`;
    case "text_line":
      // `false` (or `[]`) is no line, as a button's `subtitle: false`.
      return value === false || textLineSchema.safeParse(value).success
        ? undefined
        : "must be a line of text, or false for none";
    case "conditions": {
      const parsed = conditionsSchema.safeParse(value);
      return parsed.success ? undefined : `is not valid: ${issues(parsed.error).join("; ")}`;
    }
    case "style":
    case "slider":
    case "menu":
    case "stepper":
    case "commands": {
      const parsed = BLOCKS[param.type].safeParse(withoutTemplates(value));
      if (!parsed.success) return `is not valid: ${issues(parsed.error).join("; ")}`;
      const allowed: readonly string[] | undefined = param.options;
      const extra = Object.keys(value as Node).filter((key) => allowed && !allowed.includes(key));
      return extra.length ? `does not offer ${extra.join(", ")}` : undefined;
    }
    case "action":
      return actionSchema.safeParse(value).success ? undefined : "must be an action";
    case "entity": {
      if (!text || !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(value)) return "must be an entity id";
      const domains = param.domain === undefined ? [] : [param.domain].flat();
      return domains.length === 0 || domains.includes(value.split(".")[0]!)
        ? undefined
        : `must be a ${domains.join(" or ")} entity`;
    }
  }
}

/**
 * A list parameter's value with each item's defaults filled in, or the problems with it. Items are
 * counted from 1, as people count them.
 */
function bindList(
  param: ListParam,
  value: unknown,
  name: string,
): { value: unknown; errors: string[] } {
  if (!Array.isArray(value)) return { value, errors: [`input "${name}" must be a list`] };
  const errors: string[] = [];
  if (param.min !== undefined && value.length < param.min) {
    errors.push(`input "${name}" needs at least ${param.min}, got ${value.length}`);
  }
  if (param.max !== undefined && value.length > param.max) {
    errors.push(`input "${name}" takes at most ${param.max}, got ${value.length}`);
  }
  const items = value.map((given: unknown, index) => {
    const at = `${name} ${index + 1}`;
    if (!hasFields(param.of)) {
      const bound = bindValue(param.of, given, at);
      errors.push(...bound.errors);
      return bound.value;
    }
    const item = asFields(param.of, given);
    if (!isNode(item)) {
      errors.push(`input "${at}" needs its fields: ${Object.keys(param.of).join(", ")}`);
      return item;
    }
    const fields = param.of;
    for (const key of Object.keys(item)) {
      if (!own(fields, key)) {
        errors.push(
          `input "${at}" has no field "${key}" (fields: ${Object.keys(fields).join(", ")})`,
        );
      }
    }
    const out: Node = {};
    for (const [key, field] of Object.entries(fields)) {
      const given = own(item, key) && item[key] != null ? item[key] : field.default;
      if (given === undefined) {
        if (field.required) errors.push(`input "${at}" needs "${key}"`);
        continue;
      }
      const bound = bindValue(field, given, `${at}.${key}`);
      errors.push(...bound.errors);
      out[key] = bound.value;
    }
    return out;
  });
  return { value: items, errors };
}

/** One parameter's value, checked, with a block laid over its default. */
function bindValue(
  param: Param,
  value: unknown,
  name: string,
): { value: unknown; errors: string[] } {
  if (param.type === "list") return bindList(param, value, name);
  const isBlock = own(BLOCKS, param.type);
  const problem = isBlock && value === param.default ? undefined : checkParam(param, value);
  return {
    value: isBlock && isNode(value) ? { ...(param.default as Node | undefined), ...value } : value,
    errors: problem ? [`input "${name}" ${problem}`] : [],
  };
}

function bindParams(definition: Definition, given: Node, where: string): Node {
  const declared = definition.params ?? {};
  const errors: string[] = [];
  for (const name of Object.keys(given)) {
    if (!own(declared, name)) {
      const known = Object.keys(declared).join(", ") || "none";
      errors.push(`${where}: unknown input "${name}" (declared: ${known})`);
    }
  }
  const bound: Node = {};
  for (const [name, param] of Object.entries(declared)) {
    const value = own(given, name) && given[name] != null ? given[name] : param.default;
    if (value === undefined) {
      if (param.required) errors.push(`${where}: input "${name}" is required`);
      continue;
    }
    const result = bindValue(param, value, name);
    errors.push(...result.errors.map((error) => `${where}: ${error}`));
    bound[name] = result.value;
  }
  if (errors.length) throw new ResolveError(errors);
  return bound;
}

function bindSlots(
  definition: Definition,
  given: Record<string, unknown[]>,
  where: string,
): Record<string, unknown[]> {
  const declared = definition.slots ?? {};
  const errors: string[] = [];
  for (const name of Object.keys(given)) {
    if (!own(declared, name)) {
      const known = Object.keys(declared).join(", ") || "none";
      errors.push(`${where}: unknown slot "${name}" (declared: ${known})`);
    }
  }
  const bound: Record<string, unknown[]> = {};
  for (const [name, slot] of Object.entries(declared)) {
    // An item that does not name its type is taken to be what the slot accepts, if just one thing.
    const implied = impliedType(slot.accepts);
    const types: readonly unknown[] = acceptedTypes(slot.accepts);
    const typed = (item: unknown): unknown =>
      item instanceof Later
        ? item
        : isLive(item)
          ? {
              ...item,
              render: Array.isArray(item.render) ? item.render.map(typed) : typed(item.render),
              ...(isNode(item.heading) && { heading: typed(item.heading) }),
              ...(isNode(item.empty) && { empty: typed(item.empty) }),
            }
          : isNode(item) && !own(item, "type") && implied
            ? { type: implied, ...item }
            : item;
    const items = (own(given, name) ? given[name]! : []).map(typed);
    if (slot.required && items.length === 0) errors.push(`${where}: slot "${name}" is required`);
    if (slot.max !== undefined && items.length > slot.max) {
      errors.push(`${where}: slot "${name}" takes at most ${slot.max}, got ${items.length}`);
    }
    const wrong = (item: unknown, index: number): string[] => {
      const parts = isLive(item) ? partsOfLive(item).map(({ part }) => part) : [item];
      return parts.every((part) => isNode(part) && types.includes(part.type))
        ? []
        : [`${where}: slot "${name}" item ${index + 1} must be a ${acceptsInWords(slot.accepts)}`];
    };
    items.forEach((item, index) => {
      if (!(item instanceof Later)) return void errors.push(...wrong(item, index));
      item.taken = (made) => {
        const parts = made.map(typed);
        const problems = parts.flatMap((part) => wrong(part, index));
        if (problems.length) throw new ResolveError(problems);
        return parts;
      };
    });
    bound[name] = items;
  }
  if (errors.length) throw new ResolveError(errors);
  return bound;
}

/** What may put any number of parts in the list it stands in. */
const standsForMany = (render: unknown): boolean =>
  Array.isArray(render) ||
  (isNode(render) &&
    (own(render, "$each") ||
      own(render, "$slot") ||
      (own(render, "$if") && standsForMany(render.render))));

/** One item of a list, which may be there any number of times. */
function expandItem(item: unknown, scope: Scope, tangrams: Tangrams, at: string): unknown[] {
  const slot = isNode(item) ? reference(item, "$slot", `${scope.where}: ${at}`) : undefined;
  if (slot !== undefined) return slotItems(slot, scope, at, tangrams);
  if (isNode(item) && own(item, "$each"))
    return isLive(item) ? live(item, scope, tangrams, at) : each(item, scope, tangrams, at);
  // A condition around a repeat, or around several parts, is asked once, for all of it.
  if (isNode(item) && own(item, "$if") && standsForMany(item.render)) {
    if (expand({ ...item, render: true }, scope, tangrams, at) === undefined) return [];
    return [item.render]
      .flat()
      .flatMap((part: unknown) => expandItem(part, scope, tangrams, `${at}.render`));
  }
  const expanded = expand(item, scope, tangrams, at);
  if (expanded === undefined) return [];
  const several = isNode(item) && own(item, "$find") && Array.isArray(expanded);
  return several ? (expanded as unknown[]) : [expanded];
}

/**
 * Fill in a template in a single pass. Values that come from parameters and slots were expanded in
 * the caller's scope already and are inserted as they are, so text that happens to look like a
 * reference is never evaluated in the wrong scope.
 */
function expand(value: unknown, scope: Scope, tangrams: Tangrams, at: string): unknown {
  if (Array.isArray(value)) {
    // Only the lists of the tangram asked about itself, not of one inside it or of a loop's part.
    const from = sources && scope.stack.length === 1 && !scope.items ? ([] as number[]) : undefined;
    if (from) sources!.set(at, from);
    return value.flatMap((item, index) => {
      const made = expandItem(item, scope, tangrams, `${at}.${index}`);
      from?.push(...made.map(() => index));
      return made;
    });
  }
  if (typeof value === "string") return withTexts(value, scope, at);
  if (!isNode(value)) return value;

  const param = reference(value, "$param", `${scope.where}: ${at}`);
  if (param !== undefined) {
    if (!own(scope.definition?.params ?? {}, param)) {
      throw new ResolveError([`${scope.where}: ${at}: $param "${param}" is not declared`]);
    }
    return scope.params[param];
  }
  if (own(value, "$each")) {
    throw new ResolveError([`${scope.where}: ${at}: $each repeats a part, so it stands in a list`]);
  }
  if (own(value, "$if")) return given(value, scope, tangrams, at);
  if (own(value, "$find")) return find(value, scope, tangrams, at);
  if (own(value, "$item")) return itemOrDefault(value, scope, tangrams, at);
  const index = reference(value, "$index", `${scope.where}: ${at}`);
  if (index !== undefined) {
    const place = loop(index, scope, at).index + 1;
    if (Number.isNaN(place))
      throw new ResolveError([`${scope.where}: ${at}: what a filter finds has no $index`]);
    return place;
  }
  const slot = reference(value, "$slot", `${scope.where}: ${at}`);
  if (slot !== undefined) {
    const items = slotItems(slot, scope, at, tangrams);
    if (items.length > 1) {
      throw new ResolveError([`${scope.where}: ${at}: slot "${slot}" holds one item here`]);
    }
    return items[0];
  }

  const result: Node = {};
  for (const [key, child] of Object.entries(value)) {
    const where = at ? `${at}.${key}` : key;
    const inside = key === "card" && value.type === "ha_card" ? { ...scope, foreign: true } : scope;
    const expanded =
      (key === "template" || key === "value_template") && typeof child === "string"
        ? withParams(withTexts(child, scope, where), scope)
        : key === "slots" && value.type === "tangram"
          ? expandSlots(value, scope, tangrams, where)
          : expand(child, inside, tangrams, where);
    if (key === "tangram" && value.type === "tangram" && isNode(child)) {
      result[key] = fromLibrary(expanded, scope, tangrams);
      continue;
    }
    if (expanded !== undefined) result[key] = expanded;
  }
  return result.type === "tangram" ? resolveNested(result, scope, tangrams, at) : result;
}

/**
 * What an input of the library's names, such as `light` for a room's cards: the library's, changed or
 * not. Where somebody's own tangram has that name and does not extend it, the original is meant.
 */
function fromLibrary(name: unknown, scope: Scope, tangrams: Tangrams): unknown {
  const { tangram, extends: base } = scope.definition ?? {};
  if (typeof name !== "string" || ![tangram, base].some((id) => id?.startsWith("std_")))
    return name;
  const original = `std_${name}`;
  if (!own(tangrams, original)) return name;
  if (!own(tangrams, name)) return original;
  const { definition } = tangrams[name]!;
  return isNode(definition) && definition.extends === original ? name : original;
}

/**
 * `{ $each: { filter: ... }, as: name, empty: ..., render: part }`: the part for each entity that fits
 * the filter, or each of the `areas` or `floors`, while the card is drawn, so it stays in the list as
 * it is, with its part resolved. In the part, `{ $item: name }` is the entity's id, the area's or the
 * floor's, known only then: until then, a mark. With `split: 4` it is a list of four marks.
 */
function live(node: Node, scope: Scope, tangrams: Tangrams, at: string): Node[] {
  const where = `${scope.where}: ${at}`;
  const extra = Object.keys(node).filter(
    (key) =>
      !["$each", "split", "rest_first", "as", "heading", "empty", "more", "render"].includes(key),
  );
  if (extra.length)
    throw new ResolveError([
      `${where}: $each over what Home Assistant has now takes only split, rest_first, as, heading, empty, more and render, not ${extra.join(", ")}`,
    ]);
  if (!own(node, "render")) throw new ResolveError([`${where}: $each needs a render`]);
  const from = expand(node.$each, scope, tangrams, `${at}.$each`) as Node;
  const empty = expand(node.empty, scope, tangrams, `${at}.empty`);
  const more = expand(node.more, scope, tangrams, `${at}.more`);
  const heading = expand(node.heading, scope, tangrams, `${at}.heading`);
  const kind = kindOfLive({ ...(node as Live), $each: from });
  const found = kind !== "attribute";
  const filter = isNode(from.filter) ? from.filter : {};
  const domain =
    kind === "areas" ? "area" : kind === "floors" ? "floor" : [filter.domain].flat()[0];
  const depth = scope.made ?? 0;
  const split = splitOf(node, scope, tangrams, at);
  const restFirst = isRestFirst(node, scope, tangrams, at);
  if (split !== undefined && !found)
    throw new ResolveError([`${where}: split is not for an attribute's list, which makes rows`]);
  const stands = (place?: number) =>
    mark(typeof domain === "string" ? domain : undefined, depth, place);
  const value =
    split === undefined ? stands() : Array.from({ length: split }, (_, place) => stands(place));
  const as = asName(node.as ?? foundName(node as Live), where);
  const inner = found ? { ...withItem(scope, as, value, NaN), made: depth + 1 } : scope;
  // What a list's items are where they do not say.
  const keys = at.split(".").filter((key) => key !== "render" && !/^\d+$/.test(key));
  const list = keys.at(-1) ?? "";
  if (!own(CHILDREN, list) && keys.at(-2) !== "slots")
    throw new ResolveError([
      `${where}: $each over what Home Assistant has now repeats a part, not a value`,
    ]);
  const implied = CHILDREN[list];
  const notAnother = (path: string): string =>
    `${scope.where}: ${path}: what repeats over a filter has a part here, not another $each`;
  // A tangram's own part has the entity its inputs give it. A button has the area found, too.
  const withFound = (part: Node, from: unknown): Node => {
    if (split !== undefined) return part;
    if (part.entity !== undefined || !isNode(from) || from.type === "tangram") return part;
    if (fromTangram.has(part)) return part;
    const type = part.type ?? implied ?? "row";
    if (kind === "filter" && takesEntity(type)) return { entity: value, ...part };
    if (kind === "areas" && type === "button") return { area: value, ...part };
    return part;
  };
  const one = (given: unknown, path: string): Node[] => {
    if (isLive(given) || (isNode(given) && own(given, "$each")))
      throw new ResolveError([notAnother(path)]);
    const part = expand(given, inner, tangrams, path);
    let from = given;
    while (isNode(from) && own(from, "$if")) from = from.render;
    // Shown only if something is given, and it is not.
    if (part === undefined && from !== given) return [];
    if (!isNode(part)) throw new ResolveError([`${scope.where}: ${path}: needs a part`]);
    return [withFound(part, from)];
  };
  const { render } = node;
  const some = (given: unknown, path: string): Node[] => {
    if (Array.isArray(given)) return given.flatMap((part, index) => some(part, `${path}.${index}`));
    if (isNode(given) && own(given, "$if") && standsForMany(given.render))
      return expand({ ...given, render: true }, inner, tangrams, path) === undefined
        ? []
        : some(given.render, `${path}.render`);
    const slot = isNode(given) ? reference(given, "$slot", `${scope.where}: ${path}`) : undefined;
    // What was put in the slot, each as if it were written here.
    if (slot !== undefined)
      return slotItems(slot, inner, path, tangrams).flatMap((part) => {
        if (isLive(part)) throw new ResolveError([notAnother(path)]);
        return isNode(part) ? [withFound(part, part)] : [];
      });
    return one(given, path);
  };
  const parts = some(render, `${at}.render`);
  if (!parts.length) return [];
  return [
    {
      $each: from,
      ...(split !== undefined && { split }),
      ...(restFirst && { rest_first: true }),
      ...(heading !== undefined && { heading }),
      ...(empty !== undefined && { empty }),
      ...(more !== undefined && { more }),
      render: Array.isArray(render) || parts.length > 1 ? parts : parts[0]!,
    },
  ];
}

/** The most that a part can be given at a time. */
export const MOST_AT_A_TIME = 24;

/** How many a part is given at a time, `split: 4`; undefined where it is for each. */
function splitOf(node: Node, scope: Scope, tangrams: Tangrams, at: string): number | undefined {
  const split = expand(node.split, scope, tangrams, `${at}.split`);
  if (split === undefined || split === null) return undefined;
  if (!Number.isInteger(split) || Number(split) < 1 || Number(split) > MOST_AT_A_TIME)
    throw new ResolveError([
      `${scope.where}: ${at}: split is a whole number from 1 to ${MOST_AT_A_TIME}`,
    ]);
  return Number(split);
}

/** Whether what `split` leaves over comes first, `rest_first: true`. */
function isRestFirst(node: Node, scope: Scope, tangrams: Tangrams, at: string): boolean {
  if (!own(node, "rest_first")) return false;
  const where = `${scope.where}: ${at}`;
  if (!own(node, "split"))
    throw new ResolveError([`${where}: rest_first goes with split, which is not there`]);
  const first = expand(node.rest_first, scope, tangrams, `${at}.rest_first`) ?? false;
  if (typeof first !== "boolean") throw new ResolveError([`${where}: rest_first is true or false`]);
  return first;
}

/** What a `$each` or a `$find` calls its item; undefined for anything else. */
function itemName(node: Node): string | undefined {
  const source = node.$each ?? node.$find;
  if (source === undefined) return undefined;
  if (typeof node.as === "string") return node.as;
  if (isLive(node)) return foundName(node);
  const path = isNode(source) ? source.$item : source;
  return typeof path === "string" ? path.split(".").at(-1) : undefined;
}

/** What a loop calls its item. */
function asName(as: unknown, where: string): string {
  if (typeof as !== "string" || !/^[a-z][a-z0-9_]*$/.test(as))
    throw new ResolveError([`${where}: as must be a lower-case name`]);
  return as;
}

const PLAIN: ReadonlySet<string> = new Set(["string", "number", "boolean"]);

/**
 * `{ $if: name, render: part }`: the part while the parameter, or a field of a loop's item
 * (`$if: { $item: room.lights }`), is given (a list: has items; a
 * boolean: is true), and nothing otherwise, so a part of an optional parameter goes away with it.
 * With `is: value`, or a list of them, only while it is that.
 */
function given(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const where = `${scope.where}: ${at}`;
  const extra = Object.keys(node).filter((key) => !["$if", "is", "render"].includes(key));
  if (extra.length)
    throw new ResolveError([`${where}: $if takes only is and render, not ${extra.join(", ")}`]);
  if (!own(node, "render")) throw new ResolveError([`${where}: $if needs a render`]);
  const asked = node.$if;
  const wanted = node.is === undefined ? [] : [node.is].flat();
  if (own(node, "is") && !(wanted.length && wanted.every((one) => PLAIN.has(typeof one))))
    throw new ResolveError([`${where}: is takes one plain value, or a list of them`]);
  let value: unknown;
  if (isNode(asked) && own(asked, "$item")) {
    value = itemValue(reference(asked, "$item", where)!, scope, at);
  } else {
    if (typeof asked !== "string" || !own(scope.definition?.params ?? {}, asked)) {
      const [name, ...fields] = typeof asked === "string" ? asked.split(".") : [];
      const meant =
        fields.length && own(scope.items ?? {}, name!)
          ? `; a field of an item is { $item: ${String(asked)} }`
          : "";
      const said = typeof asked === "string" ? asked : JSON.stringify(asked);
      throw new ResolveError([`${where}: $if: input "${said}" is not declared${meant}`]);
    }
    const param = scope.definition!.params![asked]!;
    const unknown =
      param.type === "enum" && wanted.find((one) => !param.options.includes(String(one)));
    if (unknown) throw new ResolveError([`${where}: is: "${asked}" is never "${String(unknown)}"`]);
    value = scope.params[asked];
  }
  if (!isMet(value, node.is)) return undefined;
  return expand(node.render, scope, tangrams, at);
}

interface Items {
  /** What the list is called: a parameter, or the last word of `{ $item: room.lights }`. */
  name: string;
  /** What one of its items is called in the part. */
  as: string;
  /** Those that `where` keeps. */
  items: unknown[];
  /** `where`, with its values filled in. */
  wanted: Node;
}

/** What a `$each` or a `$find` goes through: `list`, `where` and `as`. */
function itemsOf(
  node: Node,
  kind: "$each" | "$find",
  scope: Scope,
  tangrams: Tangrams,
  at: string,
): Items {
  const where = `${scope.where}: ${at}`;
  const keys = [
    kind,
    "as",
    "where",
    ...(kind === "$find" ? ["default"] : ["split", "rest_first", "heading"]),
    "render",
  ];
  const extra = Object.keys(node).filter((key) => !keys.includes(key));
  if (extra.length) {
    const known = `${keys.slice(1, -1).join(", ")} and ${keys.at(-1)}`;
    throw new ResolveError([`${where}: ${kind} takes only ${known}, not ${extra.join(", ")}`]);
  }
  if (!own(node, "render")) throw new ResolveError([`${where}: ${kind} needs a render`]);
  const source = node[kind];
  let list: unknown;
  let name: string;
  let of: ListParam["of"] | undefined;
  if (typeof source === "string") {
    const param = scope.definition?.params?.[source];
    if (!param || !own(scope.definition?.params ?? {}, source)) {
      throw new ResolveError([`${where}: ${kind}: input "${source}" is not declared`]);
    }
    if (param.type !== "list") {
      throw new ResolveError([`${where}: ${kind}: input "${source}" is not a list`]);
    }
    list = scope.params[source] ?? [];
    name = source;
    ({ of } = param);
  } else if (isNode(source) && own(source, "$item")) {
    const path = reference(source, "$item", where)!;
    list = itemValue(path, scope, at) ?? [];
    name = path.split(".").at(-1)!;
  } else {
    throw new ResolveError([
      `${where}: ${kind} takes a list input's name, { $item: ... } or a filter`,
    ]);
  }
  if (!Array.isArray(list)) throw new ResolveError([`${where}: ${kind}: ${name} is not a list`]);
  const as = asName(node.as ?? name, `${where}: ${kind}`);
  if (node.where === undefined) return { name, as, items: list, wanted: {} };
  if (!isNode(node.where) || !Object.keys(node.where).length) {
    throw new ResolveError([`${where}: where takes fields of the items, each with a value`]);
  }
  const wanted: Node = {};
  for (const [field, asked] of Object.entries(node.where)) {
    if (of && !(hasFields(of) && own(of, field))) {
      throw new ResolveError([`${where}: where: the items of ${name} have no field "${field}"`]);
    }
    const value = expand(asked, scope, tangrams, `${at}.where.${field}`);
    if (typeof value === "object" && value !== null) {
      throw new ResolveError([
        `${where}: where: ${field} is compared as it is written, so it takes one plain value`,
      ]);
    }
    wanted[field] = value;
  }
  const items = list.filter(
    (item) =>
      isNode(item) && Object.entries(wanted).every(([field, value]) => item[field] === value),
  );
  return { name, as, items, wanted };
}

/** A part with an item of a loop in it. */
const withItem = (scope: Scope, as: string, value: unknown, index: number): Scope => ({
  ...scope,
  items: { ...scope.items, [as]: { value, index } },
});

/**
 * `{ $each: list, as: name, render: part }`: the part once for each item of the list, where
 * `{ $item: name }` (or `name.field`) is the item and `{ $index: name }` its place, from 1. The list
 * is a list parameter's name, or `{ $item: ... }` for a list inside an outer loop's item. With
 * `where: { field: value }`, only for the items that have those values. With `split: 4`, once for
 * every four of them, and the item is the list of those; `rest_first` puts a shorter group before the
 * others. `heading` is a part before them, there only
 * while something is made.
 */
function each(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown[] {
  const { as, items } = itemsOf(node, "$each", scope, tangrams, at);
  const split = splitOf(node, scope, tangrams, at);
  const restFirst = isRestFirst(node, scope, tangrams, at);
  const rows = split === undefined ? undefined : inGroups(items, split, restFirst);
  const groups = rows ?? items;
  const fullest = fullestOf(rows ?? []);
  const made = groups.flatMap((value, index) => {
    const inner = withItem(scope, as, value, index);
    return [node.render]
      .flat()
      .flatMap((part) => expandItem(part, inner, tangrams, `${at}.${index}`))
      .flat()
      .map((part) => (rows ? alike(part, rows[index]!.length, fullest) : part));
  });
  return made.length && own(node, "heading")
    ? [...expandItem(node.heading, scope, tangrams, `${at}.heading`), ...made]
    : made;
}

/**
 * `{ $find: list, where: { field: value }, as: name, render: part }`: the part once, for the first
 * item that has those values. Where none has them, `default`, or else an error, as it is most
 * likely a wrong name.
 */
function find(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const { name, as, items, wanted } = itemsOf(node, "$find", scope, tangrams, at);
  if (node.where === undefined)
    throw new ResolveError([`${scope.where}: ${at}: $find needs a where`]);
  if (items.length) return expand(node.render, withItem(scope, as, items[0], 0), tangrams, at);
  if (own(node, "default"))
    return node.default === null
      ? undefined
      : expand(node.default, scope, tangrams, `${at}.default`);
  const asked = Object.entries(wanted).map(([field, value]) =>
    value === undefined ? `no ${field}` : `${field} ${JSON.stringify(value)}`,
  );
  throw new ResolveError([
    `${scope.where}: ${at ? `${at}: ` : ""}${name} has no item with ${asked.join(" and ")}`,
  ]);
}

/** The loop called `name` that this part is inside. */
function loop(name: string, scope: Scope, at: string): { value: unknown; index: number } {
  const found = scope.items && own(scope.items, name) ? scope.items[name] : undefined;
  if (!found) {
    const known = Object.keys(scope.items ?? {}).join(", ") || "none here";
    throw new ResolveError([`${scope.where}: ${at}: no $each is called "${name}" (${known})`]);
  }
  return found;
}

/** `name` or `name.field.field`: an item of a loop, or a field of one. */
/**
 * A template written in a tangram's render, a condition's `value_template` too, reads the tangram's
 * parameters as `params`, given to it as a `set` at its start (finding 58). Only a template that names `params` gets one, so others stay as written.
 */
function withParams(template: string, scope: Scope): string {
  if (!scope.definition || !/\bparams\b/.test(template)) return template;
  const json = JSON.stringify(scope.params).replaceAll("\\", "\\\\").replaceAll("'", "\\'");
  return `{% set params = '${json}' | from_json %}${template}`;
}

/**
 * A text with the parameters and items it names filled in: `"Lights in ${room}"`. One that was not
 * given leaves nothing. A dashboard's own text, outside any tangram, is never read this way.
 */
function withTexts(text: string, scope: Scope, at: string): string {
  if (!scope.definition) return text;
  return fillText(text, (path) => {
    const name = path.split(".")[0]!;
    const isItem = !!scope.items && own(scope.items, name);
    if (!isItem && !own(scope.definition!.params ?? {}, path)) {
      if (scope.foreign) return undefined;
      throw new ResolveError([
        `${scope.where}: ${at}: "\${${path}}" names no input, and no item of a $each here`,
      ]);
    }
    const value = isItem ? itemValue(path, scope, at) : scope.params[path];
    if (value == null) return "";
    if (typeof value === "object") {
      throw new ResolveError([
        `${scope.where}: ${at}: "\${${path}}" is not a text or a number, so it cannot stand in a text`,
      ]);
    }
    return String(value as string | number | boolean);
  });
}

/** `{ $item: name.field }`, or with `default: value` for an item that leaves the field out. */
function itemOrDefault(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const where = `${scope.where}: ${at}`;
  const path = node.$item;
  const extra = Object.keys(node).filter((key) => key !== "$item" && key !== "default");
  if (extra.length || typeof path !== "string") {
    throw new ResolveError([`${where}: $item takes a name and, if wanted, a default`]);
  }
  const value = itemValue(path, scope, at);
  return value === undefined && own(node, "default")
    ? expand(node.default, scope, tangrams, `${at}.default`)
    : value;
}

function itemValue(path: string, scope: Scope, at: string): unknown {
  const [name, ...fields] = path.split(".");
  let value = loop(name!, scope, at).value;
  for (const field of fields) {
    value = isNode(value) && own(value, field) ? value[field] : undefined;
  }
  return value;
}

/**
 * What was put in a slot. What reads the item of a repeat the slot stands in is filled in only here,
 * as if it were written in the caller with that item.
 */
function slotItems(name: string, scope: Scope, at: string, tangrams: Tangrams): unknown[] {
  if (!own(scope.definition?.slots ?? {}, name)) {
    throw new ResolveError([`${scope.where}: ${at}: $slot "${name}" is not declared`]);
  }
  return (scope.slots[name] ?? []).flatMap((item) => {
    if (!(item instanceof Later)) return [item];
    const items = { ...item.scope.items };
    for (const one of item.names) if (scope.items?.[one]) items[one] = scope.items[one];
    const made = scope.made ?? item.scope.made;
    const inner: Scope = { ...item.scope, items, ...(made !== undefined && { made }) };
    return item.taken(expandItem(item.item, inner, tangrams, item.at));
  });
}

/** A part put in a slot that reads the item of a repeat the slot stands in, before that is known. */
class Later {
  /** Checks what comes of it, as the slot does with any other part. */
  taken: (items: unknown[]) => unknown[] = (items) => items;
  constructor(
    readonly item: unknown,
    readonly names: readonly string[],
    readonly scope: Scope,
    readonly at: string,
  ) {}
}

/** The items a tangram's slots stand in, by the slot: what a part put there can read. */
const givenBySlots = new WeakMap<object, Map<string, readonly string[]>>();
function itemsOfSlots(definition: Node): Map<string, readonly string[]> {
  const known = givenBySlots.get(definition);
  if (known) return known;
  const found = new Map<string, readonly string[]>();
  const visit = (value: unknown, items: readonly string[]): void => {
    if (Array.isArray(value)) return value.forEach((one) => visit(one, items));
    if (!isNode(value)) return;
    if (typeof value.$slot === "string") {
      found.set(value.$slot, [...new Set([...(found.get(value.$slot) ?? []), ...items])]);
      return;
    }
    const name = itemName(value);
    for (const [key, child] of Object.entries(value))
      visit(child, name !== undefined && key === "render" ? [...items, name] : items);
  };
  visit(definition.render, []);
  givenBySlots.set(definition, found);
  return found;
}

/** Whether something names one of these items: `$item`, `$index` or `${light.name}` in a text. */
function readsItem(value: unknown, names: readonly string[]): boolean {
  if (typeof value === "string")
    return names.some((name) => new RegExp(String.raw`\$\{${name}[.}]`).test(value));
  if (Array.isArray(value)) return value.some((one) => readsItem(one, names));
  if (!isNode(value)) return false;
  const named = value.$item ?? value.$index;
  return (
    (typeof named === "string" && names.includes(named.split(".")[0]!)) ||
    Object.values(value).some((one) => readsItem(one, names))
  );
}

/** What a use puts in its slots, with what has to wait for the item of a repeat left for later. */
function expandSlots(use: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const { slots } = use;
  const name = expand(use.tangram, scope, tangrams, `${at}.tangram`);
  const id = typeof name === "string" ? idOf(name, tangrams) : undefined;
  const definition = id === undefined ? undefined : tangrams[id]!.definition;
  const given = isNode(definition) ? itemsOfSlots(definition) : undefined;
  if (!isNode(slots) || !given) return expand(slots, scope, tangrams, at);
  const old: Readonly<Record<string, string | undefined>> = oldNames(id!, tangrams).slots;
  return Object.fromEntries(
    Object.entries(slots).map(([slot, items]) => {
      const names = given.get(old[slot] ?? slot) ?? [];
      const here = `${at}.${slot}`;
      if (!Array.isArray(items) || !names.length || !readsItem(items, names))
        return [slot, expand(items, scope, tangrams, here)];
      return [
        slot,
        items.flatMap((item: unknown, index) =>
          readsItem(item, names)
            ? [new Later(item, names, scope, `${here}.${index}`)]
            : expandItem(item, scope, tangrams, `${here}.${index}`),
        ),
      ];
    }),
  );
}

/** What tangrams drew, whose parts have the entity their own inputs gave them. */
const fromTangram = new WeakSet<object>();

/** What a tangram draws, put inside another card: a section is a group there. */
function inCard(config: Node, where: string): Node {
  if (config.type !== "section") return config;
  const outside = (config.cards as Node[]).find(
    ({ type }) => type === "popup" || type === "nav_bar",
  );
  if (outside)
    throw new ResolveError([
      `${where}: it draws a section with a ${String(outside.type)} in it, which cannot be inside another card`,
    ]);
  return { ...config, type: "group" };
}

/** `node` is a nested reference whose params and slots are already expanded in `scope`. */
function resolveNested(node: Node, scope: Scope, tangrams: Tangrams, at: string): unknown {
  const parsed = instanceSchema.safeParse(node);
  const where = at ? `${scope.where}: ${at}` : scope.where;
  if (!parsed.success) throw new ResolveError(issues(parsed.error).map((e) => `${where}: ${e}`));
  const {
    tangram,
    params = {},
    slots = {},
    visibility,
    grid_options,
    place,
    theme,
    style,
  } = parsed.data;
  const { hidden, when } = parsed.data;
  const drawn = applyTangram(tangram, params, slots, scope, tangrams, where) as Node;
  // At the root of a card or of another tangram it is drawn as it is; anywhere else it is inside one.
  const result = at === "" || at === "render" ? drawn : inCard(drawn, where);
  const placed = {
    ...result,
    ...(visibility && { visibility: [...((result.visibility as unknown[]) ?? []), ...visibility] }),
    ...(grid_options && { grid_options }),
    ...(place !== undefined && { place }),
    // Over the tangram's own theme: a look starts afresh there, an add-on goes on top of it.
    ...(theme && { theme: asThemeNames([...themeList(result.theme), ...themeList(theme)]) }),
    ...(style && { style: isNode(result.style) ? { ...result.style, ...style } : style }),
    ...(hidden !== undefined && { hidden }),
    ...(when && { when: [...((result.when as unknown[]) ?? []), ...when] }),
  };
  fromTangram.add(placed);
  // Where it is placed is no part of its own checks; what it changes on the part is.
  if (!theme && !style && hidden === undefined && !when) markChecked(placed);
  return placed;
}

function applyTangram(
  name: string,
  params: Node,
  slots: Record<string, unknown[]>,
  caller: Scope,
  tangrams: Tangrams,
  where: string,
): ComponentConfig {
  const id = idOf(name, tangrams);
  if (id === undefined) throw new ResolveError([`${where}: there is no tangram "${name}"`]);
  if (caller.stack.includes(id)) {
    throw new ResolveError([`${where}: cycle: ${[...caller.stack, id].join(" → ")}`]);
  }
  const entry = tangrams[id]!;
  if (entry.problem) throw new ResolveError([`${entry.file}: ${entry.problem}`]);

  const parsed = parsedDefinition(entry.definition);
  if (!parsed.success) {
    throw new ResolveError(
      issues(parsed.error, "", undefined, entry.definition).map(
        (error) => `${entry.file}: ${error}`,
      ),
    );
  }
  const definition = parsed.data;
  // Of the library's, one that was renamed is given by its old name still.
  const old = oldNames(id, tangrams);
  const said = (what: string) => (from: string, to: string) =>
    warn(`${plainly(id)}: ${what} ${from} was replaced by ${to}; write ${to} instead`);
  params = byNewNames(params, old.params, said("input"));
  slots = byNewNames(slots, old.slots, said("slot"));
  if (entry.earlier) {
    const before = namesBefore(id, tangrams);
    params = byNewNames(params, before.params);
    slots = byNewNames(slots, before.slots);
    const known = <T>(given: Record<string, T>, declared: object | undefined, what: string) =>
      Object.fromEntries(
        Object.entries(given).filter(([name]) => {
          if (own(declared ?? {}, name)) return true;
          warn(
            `${plainly(id)}: the version kept from before has no ${what} "${name}"; it is left out`,
          );
          return false;
        }),
      );
    params = known(params, definition.params, "input");
    slots = known(slots, definition.slots, "slot");
  }
  asked?.(id, params, slotsAsWritten(slots));

  const scope: Scope = {
    where: entry.file,
    params: bindParams(definition, params, where),
    slots: bindSlots(definition, slots, where),
    definition,
    stack: [...caller.stack, id],
    ...(caller.made !== undefined && { made: caller.made }),
  };
  // An action's default may name another input, as "open everything in this area" does. What an
  // instance gives is never read so.
  const bound = scope.params;
  scope.params = { ...bound };
  for (const [name, param] of Object.entries(definition.params ?? {})) {
    if (param.type !== "action" || param.default === undefined) continue;
    if (bound[name] !== param.default) continue;
    const from: Scope = { ...scope, params: bound };
    scope.params[name] = expand(param.default, from, tangrams, `params.${name}.default`);
  }
  const config = validate(expand(definition.render, scope, tangrams, "render"), entry.file);
  const made = COMPONENT_LEVEL[config.type];
  if (definition.level !== undefined && definition.level !== made) {
    throw new ResolveError([
      `${entry.file}: it says level: ${definition.level}, but a ${config.type} is a ${made}; leave level out, as what it draws says it`,
    ]);
  }
  return config;
}

/** Each definition is checked once: 28 sockets use the same one. A change makes a new object. */
const definitions = new WeakMap<object, ReturnType<typeof definitionSchema.safeParse>>();

function parsedDefinition(definition: unknown) {
  if (!isNode(definition)) return definitionSchema.safeParse(definition);
  let parsed = definitions.get(definition);
  if (!parsed) definitions.set(definition, (parsed = definitionSchema.safeParse(definition)));
  return parsed;
}

function validate(value: unknown, where: string): ComponentConfig {
  const type = isNode(value) ? value.type : undefined;
  if (typeof type !== "string" || !own(COMPONENT_LEVEL, type)) {
    const known = (Object.keys(COMPONENT_LEVEL) as ComponentType[]).join(", ");
    throw new ResolveError([`${where}: unknown component "${String(type)}" (known: ${known})`]);
  }
  const config = normalize(value as Node);
  const problems = checkComponent(config);
  if (problems.length) throw new ResolveError(problems.map((error) => `${where}: ${error}`));
  markChecked(config);
  return config as ComponentConfig;
}

function attempt(run: () => ComponentConfig): Resolved {
  try {
    return { ok: true, config: run() };
  } catch (error) {
    if (error instanceof ResolveError) return { ok: false, errors: error.errors };
    throw error;
  }
}

const rootScope = (): Scope => ({ where: "card", params: {}, slots: {}, stack: [] });

/**
 * What each configuration resolved to, per set of tangrams: a new set (any change) starts afresh.
 * A section's cards each resolve the whole section (the section strategy), and the same card can
 * resolve again on every snapshot or setConfig, so this turns a section of 40 cards from 40
 * resolves into one. A result is shared: it is read, never changed.
 */
const resolved = new WeakMap<Tangrams, Map<string, Resolved>>();

function remembered(kind: string, input: unknown, tangrams: Tangrams, run: () => Resolved) {
  let known = resolved.get(tangrams);
  if (!known) resolved.set(tangrams, (known = new Map()));
  const key = `${kind}:${JSON.stringify(input)}`;
  let result = known.get(key);
  if (!result) known.set(key, (result = run()));
  return result;
}

/** Resolve a dashboard instance: `{ tangram, params, slots }`. */
export function resolveInstance(instance: unknown, tangrams: Tangrams): Resolved {
  return remembered("instance", instance, tangrams, () =>
    attempt(() => {
      const node = isNode(instance) ? { ...instance, type: "tangram" } : instance;
      return validate(expand(node, rootScope(), tangrams, ""), "card");
    }),
  );
}

/** Slots with what waits for an item as it was written. */
const slotsAsWritten = (slots: Record<string, unknown[]>): Record<string, unknown[]> =>
  Object.fromEntries(
    Object.entries(slots).map(([name, items]) => [
      name,
      items.map((item) => (item instanceof Later ? item.item : item)),
    ]),
  );

/** Told of every tangram used while one configuration resolves (`givenIn`). */
let asked: ((id: string, params: Node, slots: Record<string, unknown[]>) => void) | undefined;

/**
 * What the first use of a tangram inside a configuration gives it, with the values of the
 * parameters, slots and loops around that use filled in.
 */
export function givenIn(
  id: string,
  config: Node,
  tangrams: Tangrams,
): { params: Node; slots: Node } | undefined {
  let found: { params: Node; slots: Node } | undefined;
  asked = (used, params, slots) => {
    if (used === id) found ??= { params, slots };
  };
  try {
    const node = typeof config.tangram === "string" ? { ...config, type: "tangram" } : config;
    attempt(() => validate(expand(node, rootScope(), tangrams, ""), "card"));
  } finally {
    asked = undefined;
  }
  return found;
}

/** Filled in with where the items of each list come from, while `sourcesIn` resolves. */
let sources: Sources | undefined;
/** For a list in a tangram's render (`render.cards`): the item each one drawn was made from. */
export type Sources = Map<string, number[]>;

/**
 * Which item of each of its lists an instance's tangram made the ones drawn from: `$each` makes any
 * number, `$if` and a slot may make none.
 */
export function sourcesIn(instance: Node, tangrams: Tangrams): Sources {
  const found: Sources = new Map();
  sources = found;
  try {
    attempt(() =>
      validate(expand({ ...instance, type: "tangram" }, rootScope(), tangrams, ""), "card"),
    );
  } finally {
    sources = undefined;
  }
  return found;
}

/** Resolve a component used directly, which may still contain tangrams inside it. */
export function resolveComponent(config: unknown, tangrams: Tangrams): Resolved {
  return remembered("component", config, tangrams, () =>
    attempt(() => validate(expand(config, rootScope(), tangrams, ""), "card")),
  );
}
