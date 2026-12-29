import { firstMenu } from "../schema/menus";
import { isNode, isTemplate, type Node } from "../schema/check";
import { isMap } from "../ha/maps";
import { WEEKDAYS, conditionSchema, isServer, type Condition } from "../schema/conditions";
import { issues } from "../schema/components";
import { hasReference, paramOf } from "../studio/draft";
import { fieldValue, type OptionGroup } from "./component-form";
import { repeatWords } from "./filter-model";
import { labelFor, type Field } from "./forms";

// What the editors of conditions, conditional options and menu entries do to the configuration.

export const CONDITION_KINDS = [
  "state",
  "numeric_state",
  "available",
  "count",
  "template",
  "screen",
  "width",
  "time",
  "user",
  "location",
  "server",
  "and",
  "or",
  "not",
] as const;
export type ConditionKind = (typeof CONDITION_KINDS)[number];

export const KIND_LABELS: Record<ConditionKind, string> = {
  state: "State",
  numeric_state: "Number",
  available: "Available",
  count: "How many fit",
  template: "Template",
  screen: "Screen size",
  width: "Card width",
  time: "Time",
  user: "User",
  location: "Where you are",
  server: "Sun, zone or other",
  and: "All of these",
  or: "Any of these",
  not: "None of these",
};

export const KIND_ICONS: Record<ConditionKind, string> = {
  state: "mdi:toggle-switch-outline",
  numeric_state: "mdi:numeric",
  available: "mdi:lan-connect",
  count: "mdi:counter",
  template: "mdi:code-braces",
  screen: "mdi:monitor",
  width: "mdi:arrow-left-right",
  time: "mdi:clock-outline",
  user: "mdi:account",
  location: "mdi:map-marker-outline",
  server: "mdi:home-assistant",
  and: "mdi:set-all",
  or: "mdi:set-center",
  not: "mdi:cancel",
};

/** The kind of a condition; `server` is any that Home Assistant checks, in its automation format. */
export const kindIn = (condition: unknown): ConditionKind | undefined =>
  isServer(condition)
    ? "server"
    : isNode(condition) && isKind(condition.condition)
      ? condition.condition
      : undefined;

export const WEEKDAY_LABELS: Record<string, string | undefined> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};
/** The days as chosen, in the order of the week. */
export const asWeek = (days: readonly string[]): string[] =>
  WEEKDAYS.filter((day) => days.includes(day));

/** Where a person can be, as their state says it. */
const WHERE: Record<string, string | undefined> = { home: "Home", not_home: "Away" };
export const placeName = (place: string): string => WHERE[place] ?? place;

export const isKind = (kind: unknown): kind is ConditionKind =>
  CONDITION_KINDS.includes(kind as ConditionKind);
export const isGroup = (kind: unknown): boolean =>
  kind === "and" || kind === "or" || kind === "not";

export const SCREENS = [
  { value: "(max-width: 767px)", label: "Phone" },
  { value: "(min-width: 768px) and (max-width: 1023px)", label: "Tablet" },
  { value: "(min-width: 1024px) and (max-width: 1279px)", label: "Desktop" },
  { value: "(min-width: 1280px)", label: "Wide" },
];

/** Valid from the start, so that adding one breaks nothing. */
export function newCondition(kind: ConditionKind, state = "on"): Node {
  switch (kind) {
    case "state":
      return { condition: kind, state };
    case "numeric_state":
      return { condition: kind, above: 0 };
    case "available":
      return { condition: kind };
    case "count":
      return { condition: kind, filter: { domain: "light", state: "on" } };
    case "template":
      return { condition: kind, template: "{{ true }}" };
    case "screen":
      return { condition: kind, media_query: SCREENS[0]!.value };
    case "width":
      return { condition: kind, below: 250 };
    case "time":
      return { condition: kind, after: "08:00", before: "22:00" };
    case "user":
      return { condition: kind, users: [] };
    case "location":
      return { condition: kind, locations: ["home"] };
    case "server":
      return { condition: "sun", after: "sunset" };
    default:
      return { condition: kind, conditions: [] };
  }
}

/** Another kind of condition, with what both have in common. */
export function asKind(from: Node, kind: ConditionKind): Node {
  if (isGroup(kind) && Array.isArray(from.conditions)) {
    return { condition: kind, conditions: from.conditions };
  }
  const to = newCondition(kind);
  const kept = ["state", "numeric_state", "available"];
  if (!kept.includes(String(from.condition)) || !kept.includes(kind)) return to;
  for (const key of kind === "available" ? ["entity"] : ["entity", "attribute"]) {
    if (from[key] !== undefined) to[key] = from[key];
  }
  return to;
}

/** What the form cannot show, and leaves to YAML. */
export const editable = (condition: unknown): condition is Node =>
  isNode(condition) &&
  kindIn(condition) !== undefined &&
  (!isGroup(condition.condition) || Array.isArray(condition.conditions)) &&
  (condition.condition !== "state" || !isNode(condition.state) || !isNode(condition.state_not));

const several = (value: unknown): string =>
  [value]
    .flat()
    .map((item) => (paramOf(item) === undefined ? String(item) : `{${paramOf(item)}}`))
    .join(" or ");

/** A condition in words. */
export function summary(condition: unknown, name: (entity: string) => string): string {
  const kind = kindIn(condition);
  if (!isNode(condition) || !kind) return "Condition";
  const param = paramOf(condition.entity);
  const entity =
    param !== undefined
      ? `{${param}}`
      : typeof condition.entity === "string"
        ? name(condition.entity)
        : "Its entity";
  const what =
    condition.attribute === undefined ? entity : `${entity} › ${several(condition.attribute)}`;
  const parts: string[] = [];
  switch (kind) {
    case "state":
      if (condition.state !== undefined) parts.push(`is ${several(condition.state)}`);
      if (condition.state_not !== undefined) parts.push(`is not ${several(condition.state_not)}`);
      return `${what} ${parts.join(" and ")}`.trim();
    case "numeric_state":
      if (condition.above !== undefined) parts.push(`above ${several(condition.above)}`);
      if (condition.below !== undefined) parts.push(`below ${several(condition.below)}`);
      return `${what} ${parts.join(" and ")}`.trim();
    case "available":
      return `${entity} is available`;
    case "count": {
      const { above, below } = condition;
      if (above !== undefined) parts.push(`more than ${several(above)}`);
      if (below !== undefined) parts.push(`fewer than ${several(below)}`);
      const filter = isNode(condition.filter) ? condition.filter : {};
      const fits = repeatWords({ filter }).replace(/^each /, "");
      if (above === undefined && (below === undefined || below === 1))
        return `${below === 1 ? "No" : "Any"} ${fits}`;
      return `${parts.join(" and ")}: ${fits}`.replace(/^./, (one) => one.toUpperCase());
    }
    case "template":
      return `Template: ${several(condition.template)}`;
    case "screen": {
      const screen = SCREENS.find(({ value }) => value === condition.media_query);
      return `Screen: ${screen?.label ?? several(condition.media_query)}`;
    }
    case "width": {
      const narrower =
        condition.below === undefined ? [] : [`narrower than ${several(condition.below)} px`];
      const wider =
        condition.above === undefined ? [] : [`wider than ${several(condition.above)} px`];
      const said = [...wider, ...narrower].join(" and ");
      return said ? `Card ${said}` : "Card width not set";
    }
    case "time": {
      const said = [
        ...(condition.after === undefined ? [] : [`from ${several(condition.after)}`]),
        ...(condition.before === undefined ? [] : [`to ${several(condition.before)}`]),
        ...(Array.isArray(condition.weekdays) && condition.weekdays.length
          ? [
              `on ${condition.weekdays.map((day) => WEEKDAY_LABELS[String(day)] ?? String(day)).join(", ")}`,
            ]
          : []),
      ];
      return said.length ? `Time ${said.join(" ")}` : "Time not set";
    }
    case "location": {
      const { target, away } = condition;
      const zones = isNode(target) ? [target.entity_id ?? []].flat() : [];
      const places = [
        ...[condition.locations ?? []].flat().map((one) => placeName(String(one))),
        ...zones.map((id) => name(String(id))),
        ...(away === true ? ["Away"] : []),
      ];
      return `You are: ${places.join(" or ") || "not set"}`;
    }
    case "server":
      return typeof condition.alias === "string"
        ? condition.alias
        : `${labelFor(String(condition.condition))}, checked by Home Assistant`;
    case "user": {
      const count = Array.isArray(condition.users) ? condition.users.length : 0;
      return count === 1 ? "1 user" : `${count} users`;
    }
    default: {
      const inner = Array.isArray(condition.conditions) ? condition.conditions : [];
      return `${KIND_LABELS[kind]} (${inner.length})`;
    }
  }
}

/** Several conditions in one line: "Card narrower than 300 px, and any light that is on". */
export const joined = (said: readonly string[]): string =>
  said
    .map((one, index) =>
      index ? one.replace(/^(Any|No|More than|Fewer than) /, (first) => first.toLowerCase()) : one,
    )
    .join(", and ");

/** What is wrong with it; nothing is said about values that a parameter gives. */
export function problemOf(condition: unknown): string | undefined {
  if (hasReference(condition)) return undefined;
  const parsed = conditionSchema.safeParse(condition);
  return parsed.success ? undefined : issues(parsed.error).join("; ");
}

/** Whether it can be told without asking Home Assistant to render a template or check it. */
export const knowable = (condition: unknown): condition is Condition =>
  problemOf(condition) === undefined &&
  !hasReference(condition) &&
  !JSON.stringify(condition).includes('"condition":"template"') &&
  !hasServer(condition);

const hasServer = (condition: unknown): boolean =>
  isServer(condition) ||
  (isNode(condition) &&
    Array.isArray(condition.conditions) &&
    condition.conditions.some(hasServer));

/** Text as a number where it is one, and not while it is still being typed, such as `1.`. */
export function bound(text: unknown): unknown {
  if (typeof text !== "string") return text;
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  return String(Number(trimmed)) === trimmed && Number.isFinite(Number(trimmed))
    ? Number(trimmed)
    : trimmed;
}

/** One value as itself, several as a list. */
export function oneOrMore(values: unknown): unknown {
  const list = [values].flat().filter((value) => value !== undefined && value !== "");
  return list.length === 0 ? undefined : list.length === 1 ? list[0] : list;
}

/** Without the keys that say nothing. */
export const without = (node: Node, ...keys: string[]): Node =>
  Object.fromEntries(
    Object.entries(node).filter(([key, value]) => value !== undefined && !keys.includes(key)),
  );

// --- lists ---------------------------------------------------------------------------------------

export function moved<T>(list: readonly T[], from: number, by: number): T[] {
  const to = from + by;
  const next = list.slice();
  if (to < 0 || to >= list.length) return next;
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
export const replaced = <T>(list: readonly T[], index: number, item: T): T[] =>
  list.map((other, i) => (i === index ? item : other));
export const dropped = <T>(list: readonly T[], index: number): T[] =>
  list.filter((_, i) => i !== index);

// --- conditional options -------------------------------------------------------------------------

/** An option that conditions can change. */
export interface Target {
  key: string;
  title: string;
  field: Field;
  block: string | undefined;
}

/** Not targets; the add-ons are shown with the theme, whose option they are part of. */
const FIXED = new Set(["visibility", "when", "type", "grid_options", "add_ons"]);

export const targetsOf = (groups: readonly OptionGroup[]): Target[] =>
  groups.flatMap(({ title, block, fields }) =>
    fields
      .filter(({ name }) => !FIXED.has(name))
      .map((field) => ({
        key: block ? `${block}.${field.name}` : field.name,
        title: block ? `${title} › ${labelFor(field.name)}` : labelFor(field.name),
        field,
        block,
      })),
  );

/** The option a toggle such as "Show subtitle" stands for. */
const HIDES: Record<string, string | undefined> = {
  show_subtitle: "subtitle",
  show_value_line: "value",
  show_title: "title",
};

export function isSet(set: Node, { field, block }: Target): boolean {
  if (!block && HIDES[field.name]) return set[HIDES[field.name]!] === false;
  if (!block && set[field.name] === false && Object.values(HIDES).includes(field.name))
    return false;
  const holder = block ? set[block] : set;
  return isNode(holder) && Object.hasOwn(holder, field.name);
}

/** What a rule changes, in words: "Slider › Direction: Up, Layout: Vertical". */
export function changesText(set: Node, targets: readonly Target[]): string {
  const said = targets
    .filter((target) => isSet(set, target))
    .map(({ title, field, block }) => {
      const from = block ? set[block] : set;
      const value = isNode(from) ? from[field.name] : undefined;
      if (typeof value === "boolean") return `${title}: ${value ? "on" : "off"}`;
      if (typeof value === "number") return `${title}: ${value}`;
      return typeof value === "string" && value ? `${title}: ${labelFor(value)}` : title;
    });
  const rest = Object.keys(restOf(set, [...targets])).length;
  if (rest) said.push("other options");
  return said.length ? said.join(", ") : "Changes nothing yet";
}

/** Unlike outside of conditions, a value that is also what comes by itself has to be said. */
export function setTarget(set: Node, { field, block }: Target, value: unknown): Node {
  if (!block && HIDES[field.name]) {
    return value === false
      ? { ...set, [HIDES[field.name]!]: false }
      : without(set, HIDES[field.name]!);
  }
  let next = value;
  if (field.as === "line" && Array.isArray(next) && !next.length) next = undefined;
  if (next === null || (isNode(next) && Object.keys(next).length === 0 && !block)) next = undefined;
  if (next === "" && !("text" in (field.selector ?? {}))) next = undefined;
  if (!block) return next === undefined ? without(set, field.name) : { ...set, [field.name]: next };
  const holder = isNode(set[block]) ? set[block] : {};
  const inner =
    next === undefined ? without(holder, field.name) : { ...holder, [field.name]: next };
  // Nothing more to change in it; an empty slider would turn one on.
  return Object.keys(inner).length === 0 ? without(set, block) : { ...set, [block]: inner };
}

/** Leaves the option as it is. */
export const unsetTarget = (set: Node, target: Target): Node =>
  setTarget(set, target, !target.block && HIDES[target.field.name] ? true : undefined);

/** What a newly chosen option starts as: the opposite for a toggle, otherwise as it is now. */
export function startOf(node: Node, { field, block }: Target): unknown {
  if (!block && HIDES[field.name]) return false;
  const holder = block ? node[block] : node;
  const own = isNode(holder) ? holder[field.name] : undefined;
  if ("boolean" in (field.selector ?? {})) {
    return isTemplate(own) || isMap(own) || hasReference(own)
      ? true
      : fieldValue(node, field, block) !== true;
  }
  return isTemplate(own) || isMap(own) || hasReference(own) ? undefined : own;
}

/** Keys of a set that no target shows, to be edited as YAML. */
export function restOf(set: Node, targets: readonly Target[]): Node {
  const rest: Node = {};
  for (const [key, value] of Object.entries(set)) {
    const inner = targets.filter(({ block }) => block === key);
    if (inner.length && isNode(value) && !hasReferenceWhole(value)) {
      const left = without(value, ...inner.map(({ field }) => field.name));
      if (Object.keys(left).length || Object.keys(value).length === 0) rest[key] = left;
    } else if (!targets.some((target) => !target.block && target.field.name === key)) {
      const hidden = value === false && Object.values(HIDES).includes(key);
      if (!hidden) rest[key] = value;
    }
  }
  return rest;
}
const hasReferenceWhole = (value: Node): boolean =>
  paramOf(value) !== undefined || isTemplate(value);

/** The set with those keys replaced. */
export function withRest(set: Node, targets: readonly Target[], rest: Node): Node {
  const old = restOf(set, targets);
  const result: Node = {};
  for (const [key, value] of Object.entries(set)) {
    if (!Object.hasOwn(old, key)) result[key] = value;
    else if (isNode(value) && isNode(old[key])) {
      const shown = without(value, ...Object.keys(old[key]));
      if (Object.keys(shown).length) result[key] = shown;
    }
  }
  for (const [key, value] of Object.entries(rest)) {
    const own = result[key];
    result[key] = isNode(value) && isNode(own) ? { ...own, ...value } : value;
  }
  return result;
}

// --- menus ---------------------------------------------------------------------------------------

export interface MenuValue {
  value: string;
  shown: boolean;
  /** Not something the entity offers now. */
  extra: boolean;
}

/** The list a menu takes its values from. */
export function listOf(
  menu: Node,
  domain: string | undefined,
  attributes: Node,
): string | undefined {
  if (typeof menu.list === "string") return menu.list;
  return domain === undefined ? undefined : firstMenu(domain, attributes);
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** Every value a menu can show: chosen ones in their order, then the rest. */
export function menuValues(menu: Node, offered: readonly string[]): MenuValue[] {
  const chosen = Array.isArray(menu.options) ? strings(menu.options) : undefined;
  const named = [menu.labels, menu.icons].flatMap((record) =>
    isNode(record) ? Object.keys(record) : [],
  );
  const all = [...new Set([...(chosen ?? offered), ...offered, ...named])];
  return all.map((value) => ({
    value,
    shown: chosen ? chosen.includes(value) : offered.includes(value),
    extra: !offered.includes(value),
  }));
}

/** The menu showing these values, in this order. */
export function withValues(menu: Node, values: readonly MenuValue[], offered: readonly string[]) {
  const shown = values.filter((item) => item.shown).map(({ value }) => value);
  const asOffered =
    offered.length > 0 &&
    shown.length === offered.length &&
    shown.every((value, i) => value === offered[i]);
  return asOffered ? without(menu, "options") : { ...menu, options: shown };
}

/** The label or icon of one value. */
export function withEntry(menu: Node, key: "labels" | "icons", value: string, text: unknown): Node {
  const record = isNode(menu[key]) ? menu[key] : {};
  const empty = text === undefined || text === null || text === "";
  const next = empty ? without(record, value) : { ...record, [value]: text };
  return Object.keys(next).length ? { ...menu, [key]: next } : without(menu, key);
}
