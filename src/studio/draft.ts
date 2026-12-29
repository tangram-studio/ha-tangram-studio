import { CHILDREN, isNode, type Node } from "../schema/check";
import { HEADER_PARTS, SAMPLE_PICTURE, STACK_PARTS } from "../schema/components";
import {
  acceptedTypes,
  impliedType,
  rootPart,
  type Param,
  type SlotAccepts,
} from "../schema/tangram";
import { without } from "../tangram/extend";
import { ofLevel } from "../tangram/level";
import { idOf, type Tangrams } from "../tangram/resolve";
import {
  FOUND,
  foundName,
  isLive,
  kindOfLive,
  takesEntity,
  type Live,
  type LiveKind,
} from "../schema/found";
import { severalOf } from "../editor/parts-model";
import { fillText, namesInText } from "../tangram/texts";

// What the Studio does to a tangram while it is being edited. Every function returns a new draft,
// so undo is a list of drafts. A draft may be invalid at any moment; nothing here assumes otherwise.

export type Path = (string | number)[];
export type Draft = Node;

export const getAt = (root: unknown, path: Path): unknown =>
  path.reduce<unknown>(
    (value, key) =>
      (Array.isArray(value) || isNode(value)) && Object.hasOwn(value, key)
        ? (value as Node)[key]
        : undefined,
    root,
  );

// Not `slider` and the like, where an empty mapping means "on".
const DROPPED_WHEN_EMPTY = new Set(["style", "params", "slots", "grid_options"]);

/** Sets, or removes when the value is undefined. Some mappings go when they become empty. */
export function setAt<T>(root: T, path: Path, value: unknown): T {
  if (path.length === 0) return value as T;
  const [key, ...rest] = path as [string | number, ...Path];
  if (Array.isArray(root)) {
    const list = root.slice() as unknown[];
    if (rest.length === 0 && value === undefined) list.splice(Number(key), 1);
    else list[Number(key)] = setAt(list[Number(key)], rest, value);
    return list as T;
  }
  const node: Node = isNode(root) ? { ...root } : {};
  const next = setAt(node[key] as unknown, rest, value);
  const emptied =
    value === undefined &&
    DROPPED_WHEN_EMPTY.has(String(key)) &&
    isNode(next) &&
    Object.keys(next).length === 0;
  if (next === undefined || emptied) delete node[key];
  else node[key] = next;
  return node as T;
}

/** The name in `{ $param: name }`, or undefined. */
export const paramOf = (value: unknown): string | undefined =>
  isNode(value) && typeof value.$param === "string" && Object.keys(value).length === 1
    ? value.$param
    : undefined;
export const slotOf = (value: unknown): string | undefined =>
  isNode(value) && typeof value.$slot === "string" && Object.keys(value).length === 1
    ? value.$slot
    : undefined;

/** What a `$each` or a `$find` goes through, or undefined for anything else. */
export const sourceOf = (value: unknown): unknown =>
  isNode(value) ? (value.$each ?? value.$find) : undefined;
/** Whether what is in it has an item of a list: a `$each`, or a `$find`. */
export const isLoop = (value: unknown): value is Node =>
  isNode(value) && ("$each" in value || "$find" in value);
/** The same loop through another list. */
export const throughList = (node: Node, list: unknown): Node => ({
  ...node,
  ["$find" in node ? "$find" : "$each"]: list,
});

/** The list parameter in `{ $each: name, ... }` or `{ $find: name, ... }`, or undefined. */
export const eachOf = (value: unknown): string | undefined => {
  const list = sourceOf(value);
  return typeof list === "string" ? list : undefined;
};

/** The parameter in `{ $if: name, render }`, or undefined. */
export const ifOf = (value: unknown): string | undefined =>
  isNode(value) && typeof value.$if === "string" ? value.$if : undefined;

/** What `{ $item: name.field }` names, with a default or without, or undefined. */
export const itemOf = (value: unknown): string | undefined =>
  isNode(value) &&
  typeof value.$item === "string" &&
  Object.keys(value).every((key) => key === "$item" || key === "default")
    ? value.$item
    : undefined;

/** Whether a parameter or an item gives the value, instead of it being written here. */
export const isGiven = (value: unknown): boolean =>
  paramOf(value) !== undefined || itemOf(value) !== undefined;

/** The one text a line is, and where in it: `{ text }`, alone or as the only item. */
export function textIn(line: unknown): { path: Path; value: unknown } | undefined {
  const alone = Array.isArray(line) && line.length === 1;
  const item: unknown = alone ? line[0] : line;
  return isNode(item) && "text" in item && Object.keys(item).length === 1
    ? { path: alone ? [0, "text"] : ["text"], value: item.text }
    : undefined;
}

/** What gives a line its whole text, where an input or an item does; else the line itself. */
export const givenLine = (line: unknown): unknown => {
  const text = textIn(line)?.value;
  return isGiven(text) ? text : line;
};

/** Whether this is a part that is repeated (`$each`), of a found item (`$find`), or shown only if (`$if`). */
export const isAround = (value: unknown): value is Node =>
  isLoop(value) || (isNode(value) && "$if" in value);

/** Whether a parameter, slot or loop is mentioned anywhere inside. */
export const hasReference = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.some(hasReference)
    : isNode(value) &&
      (paramOf(value) !== undefined ||
        slotOf(value) !== undefined ||
        isAround(value) ||
        "$item" in value ||
        "$index" in value ||
        Object.values(value).some(hasReference));

/** What becomes of a text; `template` for one that reads the parameters as `params` too. */
type Rewrite = (text: string, template: boolean) => string;

const isTemplateKey = (key: string | number | undefined): boolean =>
  key === "template" || key === "value_template";

function mapNodes(
  value: unknown,
  change: (node: Node) => unknown,
  text: Rewrite = (same) => same,
  under?: string,
): unknown {
  if (typeof value === "string") return text(value, isTemplateKey(under));
  if (Array.isArray(value)) {
    return value
      .map((item: unknown) => mapNodes(item, change, text))
      .filter((item) => item !== undefined);
  }
  if (!isNode(value)) return value;
  const changed = change(value);
  if (changed !== value) return changed;
  const result: Node = {};
  for (const [key, child] of Object.entries(value)) {
    const next = mapNodes(child, change, text, key);
    if (next !== undefined) result[key] = next;
  }
  return result;
}

function find(
  value: unknown,
  is: (value: unknown, key: string | number | undefined) => boolean,
  path: Path = [],
): Path[] {
  if (is(value, path.at(-1))) return [path];
  if (Array.isArray(value)) return value.flatMap((item, i) => find(item, is, [...path, i]));
  if (!isNode(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => find(child, is, [...path, key]));
}

/** `params.name`, `params['name']` or `params.get('name')`, as a template reads a parameter. */
const readIn = (name: string): RegExp =>
  new RegExp(
    String.raw`\bparams(?:\.${name}\b|\[\s*(["'])${name}\1\s*\]|\.get\(\s*(["'])${name}\2\s*\))`,
    "g",
  );
/** What is left of a template without the parameters it reads by name still names `params`. */
const readsAll = (template: string): boolean =>
  /\bparams\b(?!\.(?!get\b|items\b|keys\b|values\b)[a-z_]|\[\s*["']|\.get\(\s*["'])/.test(template);

/** Whether a parameter is used anywhere inside. */
const usesInside = (value: unknown, name: string): boolean =>
  find(value, (one, key) => uses(one, key, name)).length > 0;

/** Whether a value uses a parameter itself: names it, repeats over it, or depends on it. */
const uses = (value: unknown, key: string | number | undefined, name: string): boolean =>
  typeof value === "string"
    ? namesInText(value, name) || (isTemplateKey(key) && readIn(name).test(value))
    : paramOf(value) === name || eachOf(value) === name || ifOf(value) === name;

export const usesOfParam = (draft: Draft, name: string): Path[] =>
  find(draft.render, (value, key) => uses(value, key, name));
export const usesOfSlot = (draft: Draft, name: string): Path[] =>
  find(draft.render, (value) => slotOf(value) === name);

export const paramsOf = (draft: Draft): Node => (isNode(draft.params) ? draft.params : {});
const slotsOf = (draft: Draft): Node => (isNode(draft.slots) ? draft.slots : {});
const withRecord = (draft: Draft, key: "params" | "slots", record: Node): Draft => {
  const next = { ...draft, [key]: record };
  if (Object.keys(record).length === 0) delete next[key];
  // The order people write them in, whichever was added last.
  const { tangram, level, description, params, slots, render, variants, ...rest } = next;
  return Object.fromEntries(
    Object.entries({
      tangram,
      level,
      description,
      params,
      slots,
      render,
      variants,
      ...rest,
    }).filter(([, value]) => value !== undefined),
  );
};

export const slug = (text: string): string =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "_")
    .replaceAll(/^[^a-z]+|_+$/g, "");

export function unique(wanted: string, taken: readonly string[]): string {
  const base = slug(wanted) || "item";
  let name = base;
  for (let i = 2; taken.includes(name); i++) name = `${base}_${i}`;
  return name;
}

/** What a copy of a theme is called: `my_pill`, "My Pill"; the next is `my_pill_2`, "My Pill 2". */
export function copyName(
  id: string,
  name: string,
  taken: readonly string[],
): { id: string; name: string } {
  // A copy of a copy counts on, instead of saying "my" or a number twice.
  const copied = /^my_/.test(id);
  const base = copied ? id.replace(/^my_|_\d+$/g, "") : id;
  const plain = copied ? name.replace(/^My | \d+$/g, "") : name;
  const made = unique(`my_${base}`, taken);
  const number = made.slice(slug(`my_${base}`).length + 1);
  return { id: made, name: `My ${plain}${number ? ` ${number}` : ""}` };
}

const CONTAINER = new Set(["style", "slider", "menu", "stepper", "commands"]);

/**
 * Makes an option a parameter. The current value becomes the default, so nothing changes where the
 * tangram is used already; an entity has none, because it is what differs from place to place.
 */
export function expose(
  draft: Draft,
  path: Path,
  kind: Node,
  key = String(path.at(-1)),
): { draft: Draft; name: string; sample: unknown } {
  const params = paramsOf(draft);
  const parent = path.at(-2);
  // `style.padding` is called padding, and `slider.control` slider_control.
  const wanted =
    typeof parent === "string" && CONTAINER.has(parent) && parent !== "style"
      ? `${parent}_${key}`
      : key;
  const name = unique(wanted, Object.keys(params));
  const value = getAt(draft.render, path);
  const param: Node = { ...kind };
  if (param.type === "entity") {
    if (typeof value === "string" && value.includes(".")) param.domain = value.split(".")[0];
    param.required = true;
  } else if (value !== undefined && value !== false) param.default = value;
  else if (value === false && param.type === "boolean") param.default = false;
  const exposed = withRecord(draft, "params", { ...params, [name]: param });
  return { draft: bind(exposed, path, name), name, sample: value };
}

export const bind = (draft: Draft, path: Path, name: string): Draft => ({
  ...draft,
  render: setAt(draft.render, path, { $param: name }),
});

/** Takes the parameter off one option, leaving its default, or what is given instead. */
export function unbind(draft: Draft, path: Path, instead?: unknown): Draft {
  const name = paramOf(getAt(draft.render, path));
  const param = name === undefined ? undefined : paramsOf(draft)[name];
  const value = isNode(param) && param.default !== undefined ? param.default : instead;
  return { ...draft, render: setAt(draft.render, path, value) };
}

export function removeParam(draft: Draft, name: string, instead?: unknown): Draft {
  const { [name]: param, ...rest } = paramsOf(draft);
  const value = isNode(param) && param.default !== undefined ? param.default : instead;
  // A loop over it goes too: without the list there is nothing to repeat. A part shown only if it
  // is given stays, with the value put in its place, while there is one.
  const plain = typeof value === "object" ? undefined : value;
  const text: Rewrite = (one, template) => {
    const filled = fillText(one, (path) =>
      path === name ? String((plain as string | number | boolean) ?? "") : undefined,
    );
    return template ? filled.replace(readIn(name), () => inJinja(value)) : filled;
  };
  const change = (node: Node): unknown =>
    paramOf(node) === name
      ? value
      : eachOf(node) === name
        ? undefined
        : ifOf(node) === name
          ? value === undefined
            ? undefined
            : mapNodes(node.render, change, text)
          : node;
  const render = mapNodes(draft.render, change, text);
  return withRecord({ ...inVariants(draft, "params", name), render }, "params", rest);
}

/** A value as a template writes it. */
const inJinja = (value: unknown): string => (value == null ? "none" : `(${JSON.stringify(value)})`);

/** The draft with a parameter or slot renamed, or taken away, in what its variants give. */
function inVariants(draft: Draft, key: "params" | "slots", from: string, to?: string): Draft {
  if (!isNode(draft.variants)) return draft;
  const variants = Object.entries(draft.variants).map(([id, variant]) => {
    if (!isNode(variant)) return [id, variant];
    const given = variant[key];
    if (!isNode(given) || !Object.hasOwn(given, from)) return [id, variant];
    const rest = Object.fromEntries(Object.entries(given).filter(([name]) => name !== from));
    return [id, { ...variant, [key]: to === undefined ? rest : renamed(given, from, to) }];
  });
  return { ...draft, variants: Object.fromEntries(variants) as Node };
}

const renamed = (record: Node, from: string, to: string): Node =>
  Object.fromEntries(Object.entries(record).map(([k, v]) => [k === from ? to : k, v]));

export function renameParam(draft: Draft, from: string, to: string): Draft {
  const params = paramsOf(draft);
  if (from === to || Object.hasOwn(params, to) || !Object.hasOwn(params, from)) return draft;
  const text: Rewrite = (one, template) => {
    const filled = fillText(one, (path) => (path === from ? `\${${to}}` : undefined));
    return template
      ? filled.replace(readIn(from), (read) => read.slice(0, 6) + read.slice(6).replace(from, to))
      : filled;
  };
  // Inside a loop whose items have the parameter's name, a text that names it means the item.
  const shadowed: Rewrite = (one, template) => {
    if (!template) return one;
    return one.replace(readIn(from), (read) => read.slice(0, 6) + read.slice(6).replace(from, to));
  };
  const rename = (node: Node): unknown => {
    if (paramOf(node) === from) return { $param: to };
    if (ifOf(node) === from)
      return { ...node, $if: to, render: mapNodes(node.render, rename, text) };
    if (!isLoop(node)) return node;
    const over = eachOf(node) === from;
    const inside = mapNodes(
      node.render,
      rename,
      (node.as ?? sourceOf(node)) === from ? shadowed : text,
    );
    // Items named after the list keep their name, so `{ $item: from }` still finds them.
    return {
      ...node,
      ...(over && { ...throughList(node, to), as: node.as ?? from }),
      ...besides(node, (value) => mapNodes(value, rename, text)),
      render: inside,
    };
  };
  const render = mapNodes(draft.render, rename, text);
  return withRecord(
    { ...inVariants(draft, "params", from, to), render },
    "params",
    // An action's default may name an input.
    Object.fromEntries(
      Object.entries(renamed(params, from, to)).map(([name, param]) => [
        name,
        isNode(param) && param.type === "action" && isNode(param.default)
          ? { ...param, default: mapNodes(param.default, rename, text) }
          : param,
      ]),
    ),
  );
}

export const setParam = (draft: Draft, name: string, param: Node): Draft =>
  withRecord(draft, "params", { ...paramsOf(draft), [name]: param });

export function removeSlot(draft: Draft, name: string): Draft {
  const rest = Object.fromEntries(Object.entries(slotsOf(draft)).filter(([key]) => key !== name));
  const render = mapNodes(draft.render, (node) => (slotOf(node) === name ? undefined : node));
  return withRecord({ ...inVariants(draft, "slots", name), render }, "slots", rest);
}

export function renameSlot(draft: Draft, from: string, to: string): Draft {
  const slots = slotsOf(draft);
  if (from === to || Object.hasOwn(slots, to) || !Object.hasOwn(slots, from)) return draft;
  const render = mapNodes(draft.render, (node) => (slotOf(node) === from ? { $slot: to } : node));
  return withRecord(
    { ...inVariants(draft, "slots", from, to), render },
    "slots",
    renamed(slots, from, to),
  );
}

export const setSlot = (draft: Draft, name: string, slot: Node): Draft =>
  withRecord(draft, "slots", { ...slotsOf(draft), [name]: slot });

/** Declares a slot and puts it in a list of the component, at its end unless a place is given. */
export function addSlot(draft: Draft, list: Path, accepts: SlotAccepts, index?: number): Draft {
  const name = unique("extra", Object.keys(slotsOf(draft)));
  return insert(setSlot(draft, name, { accepts }), list, { $slot: name }, index);
}

/** The parts of a list. What a repeat or a condition holds may be one part, written without a list. */
export const itemsIn = (render: unknown, list: Path): unknown[] => {
  const items = getAt(render, list);
  return Array.isArray(items)
    ? (items as unknown[])
    : list.at(-1) === "render" && isNode(items)
      ? [items]
      : [];
};

/** The list a part stands in and its place there; the only part of a repeat is written as its `render`. */
export const placeIn = (path: Path): { list: Path; index: number } =>
  typeof path.at(-1) === "number"
    ? { list: path.slice(0, -1), index: path.at(-1) as number }
    : { list: path, index: 0 };

/** The same draft with the only part of a repeat or a condition as a list of one, for more beside it. */
export const asList = (draft: Draft, list: Path): Draft =>
  Array.isArray(getAt(draft.render, list)) || !itemsIn(draft.render, list).length
    ? draft
    : { ...draft, render: setAt(draft.render, list, itemsIn(draft.render, list)) };

/** Where the part at `path` is once `asList` has made a list of what is at `list`. */
export const inAsList = (draft: Draft, list: Path, path: Path): Path =>
  asList(draft, list) !== draft && list.every((key, i) => path[i] === key)
    ? [...list, 0, ...path.slice(list.length)]
    : path;

const isCondition = (value: unknown): value is Node => isNode(value) && "$if" in value;

/** What holds parts itself in a list of them: a repeat (`$each`), or a condition (`$if`) on several. */
export const holdsParts = (value: unknown): value is Node =>
  isNode(value) && ("$each" in value || (isCondition(value) && Array.isArray(value.render)));

/** Whether the part at `path` stands in a list, or is the only one in a repeat there. */
export function standsInList(render: unknown, path: Path): boolean {
  if (typeof path.at(-1) === "number") return true;
  const holder = path.slice(0, -1);
  return path.at(-1) === "render" && holdsParts(getAt(render, holder)) && isListed(render, holder);
}

/** The same for what has a condition around it, which is a setting of the part and no place. */
const isListed = (render: unknown, path: Path): boolean =>
  standsInList(render, path) ||
  (path.at(-1) === "render" &&
    isCondition(getAt(render, path.slice(0, -1))) &&
    isListed(render, path.slice(0, -1)));

/** What goes where the part at `path`, in its list, does: a condition on nothing else goes with it. */
export function withCondition(render: unknown, path: Path): Path {
  const { list } = placeIn(path);
  const holder = list.slice(0, -1);
  return list.at(-1) === "render" &&
    isCondition(getAt(render, holder)) &&
    itemsIn(render, list).length < 2 &&
    isListed(render, holder)
    ? withCondition(render, holder)
    : path;
}

export function insert(draft: Draft, list: Path, item: unknown, index?: number): Draft {
  const next = itemsIn(draft.render, list).slice();
  next.splice(index ?? next.length, 0, item);
  return { ...draft, render: setAt(draft.render, list, next) };
}

export function remove(draft: Draft, path: Path): Draft {
  const { list, index } = placeIn(path);
  const left = itemsIn(draft.render, list).filter((_, i) => i !== index);
  const render = setAt(draft.render, list, left);
  const key = list.at(-1);
  // Lists that a component cannot do without stay, empty.
  const needed = ["rows", "cards", "badges", "render"].includes(String(key));
  return {
    ...draft,
    render: !left.length && !needed ? setAt(render, list, undefined) : render,
  };
}

export function move(draft: Draft, path: Path, by: number): Draft {
  const { list, index: from } = placeIn(path);
  const next = itemsIn(draft.render, list).slice();
  const to = from + by;
  if (to < 0 || to >= next.length) return draft;
  next.splice(to, 0, ...next.splice(from, 1));
  return { ...draft, render: setAt(draft.render, list, next) };
}

/** A list of components inside a component. */
export interface Group {
  key: Path;
  label: string;
  /** A type of component, `card`, or a list of these, as a slot declares. */
  accepts: SlotAccepts;
  /** The type of an item that names none, where it takes more than one. */
  implied?: string;
}

export interface TreeNode {
  path: Path;
  /** `each` repeats the parts in it, `if` shows what is in it only if a parameter is given. */
  kind: "component" | "tangram" | "slot" | "each" | "find" | "if" | "other";
  type: string;
  node: unknown;
  groups: (Group & { items: TreeNode[] })[];
  /** The one part that has a condition, is drawn for the item it finds, or repeats outside any list. */
  inner?: TreeNode;
}

/** Every part right inside this one. */
export const childrenOf = (node: TreeNode): TreeNode[] => [
  ...node.groups.flatMap((group) => group.items),
  ...(node.inner ? [node.inner] : []),
];

/**
 * The list a part is in, as its path; for one that is repeated or shown on a condition, the list
 * that what is around it is in.
 */
export function listOf(path: Path): Path {
  let at = path;
  while (at.length) {
    if (at.at(-1) === "render") at = at.slice(0, -1);
    else if (at.at(-2) === "render") at = at.slice(0, -2);
    else return at.slice(0, -1);
  }
  return at;
}

export const definitionOf = (tangrams: Tangrams, id: unknown): Node | undefined => {
  const known = typeof id === "string" ? idOf(id, tangrams) : undefined;
  if (known === undefined) return undefined;
  const { definition } = tangrams[known]!;
  return isNode(definition) ? definition : undefined;
};

export function groupsOf(node: Node, type: string, tangrams: Tangrams): Group[] {
  const accepts = ["sub_button", "divider"] as const;
  const subs: Group = { key: ["sub_buttons"], label: "Sub-buttons", accepts };
  switch (type) {
    case "button":
      return [subs, { key: ["bottom"], label: "Bottom sub-buttons", accepts }];
    case "row":
    case "heading":
      return [subs];
    case "list":
      return [{ key: ["rows"], label: "Rows", accepts: "row" }];
    case "badges":
      return [
        {
          key: ["badges"],
          label: "Badges",
          accepts: ["badge", "spacer"],
          implied: "badge",
        },
      ];
    case "nav_bar":
      return [{ key: ["badges"], label: "Badges", accepts: "badge" }];
    case "section":
    case "group":
    case "tab":
      return [{ key: ["cards"], label: "Cards", accepts: "card" }];
    case "tabs":
      return [{ key: ["tabs"], label: "Tabs", accepts: ["tab"], implied: "tab" }];
    case "popup":
      return [
        { key: ["header"], label: "Header", accepts: HEADER_PARTS },
        { key: ["cards"], label: "Cards", accepts: "card" },
      ];
    case "stack":
      return [{ key: ["parts"], label: "Parts", accepts: STACK_PARTS }];
    case "tangram":
      return Object.entries(slotsOf(definitionOf(tangrams, node.tangram) ?? {})).map(
        ([name, slot]) => ({
          key: ["slots", name],
          label: name,
          accepts: isNode(slot) ? (slot.accepts as SlotAccepts) : "card",
        }),
      );
    default:
      return [];
  }
}

/** The component as an outline. What can't be shown as one is `other`, and edited as YAML. */
export function outline(
  value: unknown,
  tangrams: Tangrams,
  implied?: string,
  path: Path = [],
  accepts: SlotAccepts = "card",
  listed = false,
): TreeNode {
  const slot = slotOf(value);
  if (slot !== undefined) return { path, kind: "slot", type: slot, node: value, groups: [] };
  if (isAround(value)) {
    const kind = "$if" in value ? "if" : "$find" in value ? "find" : "each";
    const at = [...path, "render"];
    const { render } = value;
    const inside = (item: unknown, to: Path) =>
      outline(
        item,
        tangrams,
        implied,
        to,
        accepts,
        holds || Array.isArray(render) || (listed && kind === "if"),
      );
    // In a list a repeat holds parts, as a group does, however many there are now. A condition is a
    // setting of the one part it is on, and only one written for several holds them.
    const holds = listed && kind === "each";
    const groups =
      holds || Array.isArray(render)
        ? [
            {
              key: at,
              label: kind === "if" ? "Parts" : "Each time",
              accepts,
              ...(implied !== undefined && { implied }),
              items: Array.isArray(render)
                ? render.map((item, i) => inside(item, [...at, i]))
                : isNode(render)
                  ? [inside(render, at)]
                  : [],
            },
          ]
        : [];
    const one = !holds && render !== undefined && !Array.isArray(render);
    return {
      path,
      kind,
      type: kind,
      node: value,
      groups,
      ...(one && { inner: inside(render, at) }),
    };
  }
  const type = isNode(value) ? (value.type ?? implied) : undefined;
  if (!isNode(value) || typeof type !== "string" || paramOf(value) !== undefined) {
    return { path, kind: "other", type: "other", node: value, groups: [] };
  }
  return {
    path,
    kind: type === "tangram" ? "tangram" : "component",
    type,
    node: value,
    groups: groupsOf(value, type, tangrams).map((group) => {
      const at = [...path, ...group.key];
      const items = getAt(value, group.key);
      const type = group.implied ?? impliedType(group.accepts);
      return {
        ...group,
        key: at,
        items: (Array.isArray(items) ? items : []).map((item, i) =>
          outline(item, tangrams, type, [...at, i], group.accepts, true),
        ),
      };
    }),
  };
}

/** Whether a tangram's component can stand where `accepts` is wanted. */
export function fits(id: string, accepts: SlotAccepts, tangrams: Tangrams): boolean {
  const type = typeDrawn(id, tangrams);
  return type !== undefined && (acceptedTypes(accepts) as string[]).includes(type);
}

/** The type of component a tangram draws, through the tangrams it draws it with. */
export function typeDrawn(id: unknown, tangrams: Tangrams, depth = 0): string | undefined {
  const render = definitionOf(tangrams, id)?.render;
  if (!isNode(render) || depth > 10) return undefined;
  const { type, tangram } = rootPart(render);
  if (type === "tangram") return typeDrawn(tangram, tangrams, depth + 1);
  return typeof type === "string" ? type : undefined;
}

/** The names of the loops' items that the part at `path` stands inside. */
function itemsAround(render: unknown, path: Path): string[] {
  const names: string[] = [];
  path.forEach((_, depth) => {
    const around = getAt(render, path.slice(0, depth));
    if (isLoop(around) && inRender(path, depth)) names.push(loopName(around));
  });
  return names;
}

/** A `$each` around a part. */
export interface Loop {
  /** Where the `$each` is. */
  path: Path;
  /** What its item is called. */
  name: string;
  /** What each item is, as a list parameter's `of` says it. */
  of: unknown;
  /** By the tangram whose slot the part is in, which has the repeat. */
  given?: boolean;
}

/** What a repeat over what Home Assistant has now goes through; undefined for any other. */
export const liveKind = (node: unknown): LiveKind | undefined =>
  isLive(node) ? kindOfLive(node) : undefined;

/** The one domain a filter names, where it names one. */
const domainIn = (filter: unknown): string | undefined => {
  const domain = isNode(filter) ? [filter.domain].flat() : [];
  return domain.length === 1 && typeof domain[0] === "string" ? domain[0] : undefined;
};

/** What the item of a `$each` is called. */
export const loopName = (node: Node): string => {
  const source = sourceOf(node);
  if (isLive(node)) return String(node.as ?? foundName(node));
  return String(
    node.as ??
      String(isNode(source) ? source.$item : source)
        .split(".")
        .at(-1),
  );
};

/** Whether `path` goes on into the part of what is at `depth` in it, where its item is known. */
const inRender = (path: Path, depth: number): boolean => path[depth] === "render";

/** The rest of a loop, where its own item is not known: `where`, and what stands for none. */
const besides = (node: Node, map: (value: unknown) => unknown): Node =>
  Object.fromEntries(
    ["where", "split", "rest_first", "default", "heading", "empty", "more"]
      .filter((key) => key in node)
      .map((key) => [key, map(node[key])]),
  );

/** What a name of an item, `light` or `strip.outlets`, is declared as. */
function declared(item: string, loops: readonly Loop[]): unknown {
  const [name, field] = item.split(".") as [string, string | undefined];
  const of = loops.findLast((loop) => loop.name === name)?.of;
  return field === undefined || !isNode(of) ? of : of[field];
}

/**
 * What each item of a live repeat is: an entity of its filter's domain, an area, or a floor by its
 * id. An attribute's have no kind.
 */
function ofLive(node: Node): Node | undefined {
  const kind = liveKind(node);
  if (kind === "areas") return { type: "area" };
  if (kind === "floors") return { type: "string" };
  if (kind !== "filter") return undefined;
  const domain = domainIn((node.$each as Node).filter);
  return { type: "entity", ...(domain && { domain }) };
}

/** What a part is given of them: one, or a list of so many (`split`). */
const atATime = (node: Node, of: unknown): unknown =>
  node.split === undefined ? of : { type: "list", ...(of !== undefined && { of }) };

/** The loops the part at `path` stands inside, the outermost first. */
export function loopsAt(draft: Draft, path: Path, tangrams: Tangrams = {}): Loop[] {
  const loops: Loop[] = [];
  path.forEach((key, depth) => {
    const at = path.slice(0, depth);
    const around = getAt(draft.render, at);
    // In a slot of a tangram, the items of the repeats that the slot stands in there.
    if (key === "slots" && isNode(around) && around.type === "tangram") {
      const used = definitionOf(tangrams, around.tangram);
      const slot = String(path[depth + 1]);
      const [stands] = used ? usesOfSlot(used, slot) : [];
      if (stands)
        loops.push(
          ...loopsAt(used!, stands, {}).map((loop) => ({
            ...loop,
            path: [...at, "slots", slot],
            given: true,
          })),
        );
      return;
    }
    if (!isLoop(around) || !inRender(path, depth)) return;
    const source = sourceOf(around);
    const item = itemOf(source);
    const list = item === undefined ? paramsOf(draft)[String(source)] : declared(item, loops);
    loops.push({
      path: at,
      name: loopName(around),
      of: atATime(around, isLive(around) ? ofLive(around) : isNode(list) ? list.of : undefined),
    });
  });
  return loops;
}

const isSingle = (of: unknown): of is Node => isNode(of) && typeof of.type === "string";

/** What an option at `path` can be given by the loops around it: an item, or a field of one. */
export function itemsAt(
  draft: Draft,
  path: Path,
  tangrams?: Tangrams,
): { item: string; kind: Node }[] {
  const loops = loopsAt(draft, path, tangrams);
  return loops
    .filter(({ name }, i) => loops.findLastIndex((loop) => loop.name === name) === i)
    .flatMap(({ name, of }) => {
      if (isSingle(of)) return [{ item: name, kind: of }];
      if (!isNode(of)) return [];
      return Object.entries(of).flatMap(([field, kind]) =>
        isNode(kind) ? [{ item: `${name}.${field}`, kind }] : [],
      );
    });
}

/** What a `$each` at `path` can go through: list parameters, and lists in the items around it. */
export const listsAt = (draft: Draft, path: Path): (string | { $item: string })[] => [
  ...Object.entries(paramsOf(draft))
    .filter(([, param]) => isNode(param) && param.type === "list")
    .map(([name]) => name),
  ...itemsAt(draft, path)
    .filter(({ kind }) => kind.type === "list")
    .map(({ item }) => ({ $item: item })),
];

/** The parameters that a use can leave out or turn off, so that a part can depend on them. */
export const conditionsOf = (draft: Draft): string[] =>
  Object.entries(paramsOf(draft))
    .filter(
      ([, param]) =>
        isNode(param) &&
        (param.type === "boolean" ||
          param.type === "list" ||
          (param.required !== true && param.default === undefined)),
    )
    .map(([name]) => name);

/** The value of an item, or of one of its fields, from the value of each item by name. */
export function valueOfItem(item: string, values: Readonly<Record<string, unknown>>): unknown {
  const [name, ...fields] = item.split(".") as [string, ...string[]];
  return getAt(Object.hasOwn(values, name) ? values[name] : undefined, fields);
}

/** What one item of a list is called: `light` of `lights`, else `item`. */
function singular(list: string): string {
  const last = list.split(".").at(-1)!;
  if (/ies$/.test(last)) return last.replace(/ies$/, "y");
  if (/(ch|sh|ss|x)es$/.test(last)) return last.slice(0, -2);
  return /[^s]s$/.test(last) ? last.slice(0, -1) : "item";
}

/** Whether an entity here is one and the same for every item: none, one of the house, or an input. */
const isOne = (value: unknown): boolean =>
  value === undefined || typeof value === "string" || paramOf(value) !== undefined;

/** Without the name and the icon that inputs give it: they were for the one entity it had. */
function unnamed(options: Node): Node {
  return Object.fromEntries(
    Object.entries(options).filter(
      ([key, value]) => !["name", "icon"].includes(key) || paramOf(value) === undefined,
    ),
  );
}

/** A part with each item's entity, or area, in place of its own, where the items have one. */
function ofEachItem(node: Node, name: string, of: unknown, tangrams: Tangrams): Node {
  const kind = isSingle(of) && of.type === "area" ? "area" : "entity";
  const field = isSingle(of)
    ? of.type === kind
      ? name
      : undefined
    : Object.entries(isNode(of) ? of : {})
        .filter(([, one]) => isNode(one) && one.type === "entity")
        .map(([key]) => `${name}.${key}`)[0];
  if (field === undefined) return node;
  const item = { $item: field };
  if (node.type !== "tangram") {
    // A button is about an entity or an area, and here it is about the area.
    if (kind === "area") {
      if (node.type !== "button" || !isOne(node.area) || !isOne(node.entity)) return node;
      return { ...without(unnamed(node), "entity"), area: item };
    }
    if (node.entity === undefined || !isOne(node.entity)) return node;
    return { ...(typeof node.entity === "string" ? node : unnamed(node)), entity: item };
  }
  const declared = Object.entries(paramsOf(definitionOf(tangrams, node.tangram) ?? {}));
  const input = declared.find(([, param]) => isNode(param) && param.type === kind)?.[0];
  const now = input === undefined ? undefined : getAt(node, ["params", input]);
  if (input === undefined || !isOne(now)) return node;
  const params = isNode(node.params) ? node.params : {};
  return {
    ...node,
    params: { ...(paramOf(now) === undefined ? params : unnamed(params)), [input]: item },
  };
}

/**
 * The part at `path`, right inside a `$each`, with each item's entity in place of its own. An input
 * that gave it that one, and gives nothing else, goes.
 */
export function ofItsLoop(draft: Draft, path: Path, tangrams: Tangrams): Draft {
  const node = getAt(draft.render, path);
  const loop = loopsAt(draft, path, tangrams).at(-1);
  if (!isNode(node) || !loop) return draft;
  const next = ofEachItem(node, loop.name, loop.of, tangrams);
  const made: Draft = { ...draft, render: setAt(draft.render, path, next) };
  const inputs = (one: Node) =>
    Object.values({ ...(isNode(one.params) && one.params), ...one }).flatMap(
      (value) => paramOf(value) ?? [],
    );
  const left = inputs(next);
  return inputs(node)
    .filter((name) => !left.includes(name) && Object.hasOwn(paramsOf(made), name))
    .reduce<Draft>(
      (now, name) => (usesOfParam(now, name).length ? now : removeParam(now, name)),
      made,
    );
}

/** The repeat inside a row that `splitBy` made around the part, where that is all there is in it. */
function inItsRow(node: Node): Node | undefined {
  const row = node.render;
  if (!isNode(row) || row.type !== "stack" || !Array.isArray(row.parts)) return undefined;
  const [inner, ...rest] = row.parts as unknown[];
  const known = ["type", "direction", "parts"];
  const more = rest.length > 0 || Object.keys(row).some((key) => !known.includes(key));
  if (more || !isNode(inner) || itemOf(sourceOf(inner)) !== loopName(node)) return undefined;
  return Object.keys(inner).every((key) => ["$each", "as", "render"].includes(key))
    ? inner
    : undefined;
}

/** What can be a card of its own in a row. */
const OWN_FRAME = new Set(["button", "slider", "list", "picture", "stack"]);

/**
 * The repeat at `path` with `size` items at a time. A part that was for one of them is put in a row
 * for them, repeated in it; a tangram that takes the list itself is given it. With no size it is for
 * each again, and the row that was made for it goes.
 */
export function splitBy(draft: Draft, path: Path, size: number | undefined): Draft {
  const node = getAt(draft.render, path);
  if (!isLoop(node)) return draft;
  const put = (next: Node) => ({ ...draft, render: setAt(draft.render, path, next) });
  const name = loopName(node);
  if (size === undefined) {
    const { render, ...rest } = without(without(node, "split"), "rest_first");
    const inner = inItsRow(node);
    if (!inner) return put({ ...rest, render });
    const alone = (part: unknown) => (isNode(part) ? without(part, "frame") : part);
    const made = Array.isArray(inner.render) ? inner.render.map(alone) : alone(inner.render);
    return put({ ...rest, as: loopName(inner), render: made });
  }
  const { render, ...rest } = without(node, "split");
  // `$each` is first, and the number after it, as one reads it.
  const { $each, ...others } = rest;
  if (node.split !== undefined) return put({ $each, split: size, ...others, render });
  const taken = [...Object.keys(paramsOf(draft)), ...itemsAround(draft.render, path), name];
  const as = unique("row", taken);
  const kind = liveKind(node);
  const own = (given: unknown): unknown => {
    if (!isNode(given)) return given;
    // It stays a card of its own. Its width among the cards waits for when it is one of them again.
    const part: Node = { ...given, ...(OWN_FRAME.has(String(given.type)) && { frame: true }) };
    if (part.entity !== undefined || part.area !== undefined) return part;
    // What it had by itself is written out: a list gives none.
    if (kind === "filter" && takesEntity(part.type)) return { ...part, entity: { $item: name } };
    if (kind === "areas" && part.type === "button") return { ...part, area: { $item: name } };
    return part;
  };
  return put({
    $each,
    split: size,
    ...others,
    as,
    render: {
      type: "stack",
      direction: "horizontal",
      parts: [
        {
          $each: { $item: as },
          as: name,
          render: Array.isArray(render) ? render.map(own) : own(render),
        },
      ],
    },
  });
}

/** The part's own entity, or the one a tangram there is given. */
const entityIn = (node: unknown): string | undefined =>
  isNode(node)
    ? [node.entity, ...Object.values(isNode(node.params) ? node.params : {})].find(
        (value): value is string => typeof value === "string" && /^[a-z_]+\.\w+$/.test(value),
      )
    : undefined;

/** A filter to start from, for a part like this one: every entity of its domain. */
export const filterFor = (node: unknown, entity = entityIn([node].flat()[0])): Node => ({
  filter: { domain: entity?.split(".")[0] ?? "light" },
});

/**
 * Repeats the part at `path` for each item of a list: `{ $each: list, as: item, render: part }`, or
 * for each entity that fits a filter, given as the mapping `$each` takes.
 */
export function repeat(
  draft: Draft,
  path: Path,
  list: string | { $item: string } | Node,
  tangrams: Tangrams,
): Draft {
  const node = getAt(draft.render, path);
  const taken = [...Object.keys(paramsOf(draft)), ...itemsAround(draft.render, path)];
  const item = itemOf(list);
  const live = { $each: list, render: node };
  const kind = item === undefined ? liveKind(live) : undefined;
  const filter = kind === "filter" ? (list as Node).filter : undefined;
  if (kind === "attribute")
    return { ...draft, render: setAt(draft.render, path, { $each: list, render: node }) };
  const as = unique(
    typeof list === "string" || item !== undefined
      ? singular(item ?? String(list))
      : kind === "filter"
        ? (domainIn(filter) ?? FOUND)
        : foundName(live as Live),
    taken,
  );
  const around = { $each: list, as, render: node };
  const made = { ...draft, render: setAt(draft.render, path, around) };
  return ofItsLoop(made, [...path, "render"], tangrams);
}

/** What of each item of a list can stand among values of this kind: the item, or a field of it. */
function partOfItem(of: unknown, name: string, type: unknown): string | undefined {
  if (isSingle(of)) return of.type === type ? name : undefined;
  const field = Object.entries(isNode(of) ? of : {}).find(
    ([, kind]) => isNode(kind) && kind.type === type,
  )?.[0];
  return field === undefined ? undefined : `${name}.${field}`;
}

/** The lists whose items, or a field of them, can stand among values of a kind, such as entities. */
export const listsOf = (draft: Draft, path: Path, type: unknown): (string | { $item: string })[] =>
  listsAt(draft, path).filter((list) => partOfItem(ofList(draft, path, list), "x", type));

/**
 * Adds each item of a list to the values at `path`:
 * `entity_id: [light.a, { $each: lights, as: light, render: { $item: light } }]`.
 */
export function addEach(
  draft: Draft,
  path: Path,
  list: string | { $item: string },
  type: unknown,
): Draft {
  const text = typeof list === "string" ? list : list.$item;
  const as = unique(singular(text), [
    ...Object.keys(paramsOf(draft)),
    ...itemsAround(draft.render, path),
  ]);
  const item = partOfItem(ofList(draft, path, list), as, type);
  if (item === undefined) return draft;
  const now = getAt(draft.render, path);
  const values = now === undefined || now === "" ? [] : [now].flat();
  const each = { $each: list, as, render: { $item: item } };
  return { ...draft, render: setAt(draft.render, path, [...values, each]) };
}

/** The fields of the items around a part that an item can leave out or turn off, for a `$if`. */
export const itemConditionsAt = (draft: Draft, path: Path): { $item: string }[] =>
  itemsAt(draft, path)
    .filter(
      ({ kind }) =>
        kind.type === "boolean" ||
        kind.type === "list" ||
        (kind.required !== true && kind.default === undefined),
    )
    .filter(({ item }) => item.includes("."))
    .map(({ item }) => ({ $item: item }));

/** Shows the part at `path` only if a parameter, or a field of an item, is given. */
export const showIf = (draft: Draft, path: Path, name: string | { $item: string }): Draft => ({
  ...draft,
  render: setAt(draft.render, path, {
    $if: name,
    render: getAt(draft.render, path),
  }),
});

/** The parameters that hold a list of a few fields each, so that one can be found by a field. */
export const tablesAt = (draft: Draft, path: Path): (string | { $item: string })[] =>
  listsAt(draft, path).filter((list) => {
    const of = ofList(draft, path, list);
    return isNode(of) && !isSingle(of);
  });

/** What the items of a list are declared as, at `path`. */
export const ofList = (draft: Draft, path: Path, list: unknown): unknown => {
  const item = itemOf(list);
  const kind =
    item === undefined
      ? paramsOf(draft)[String(list)]
      : itemsAt(draft, path).find((one) => one.item === item)?.kind;
  return isNode(kind) ? kind.of : undefined;
};

/** The fields of a list's items that have one plain value, so that it can be compared. */
export const fieldsOf = (of: unknown): [name: string, kind: Node][] =>
  !isNode(of) || isSingle(of)
    ? []
    : Object.entries(of).filter((one): one is [string, Node] => {
        const [, kind] = one;
        return isNode(kind) && !["list", ...BLOCK_KINDS].includes(String(kind.type));
      });
const BLOCK_KINDS = ["style", "slider", "menu", "stepper", "commands", "action", "conditions"];

/**
 * Draws the part at `path` for the one item of a list that a parameter names:
 * `{ $find: titles, where: { id: { $param: id } }, as: title, render: part }`. A parameter for its
 * first field is declared if there is none.
 */
export function findIn(
  draft: Draft,
  path: Path,
  list: string | { $item: string },
): { draft: Draft; param?: string } {
  const [field, kind] = fieldsOf(ofList(draft, path, list))[0] ?? [];
  if (field === undefined) return { draft };
  const text = typeof list === "string" ? list : list.$item;
  const params = paramsOf(draft);
  const had = params[field];
  const fits = isNode(had) && had.type === kind!.type;
  const param = fits ? field : unique(field, Object.keys(params));
  const type = without(without(kind!, "default"), "description");
  const made = fits ? draft : setParam(draft, param, { ...type, required: true });
  const taken = [...Object.keys(paramsOf(made)), ...itemsAround(made.render, path)];
  const render = setAt(made.render, path, {
    $find: list,
    where: { [field]: { $param: param } },
    as: unique(singular(text), taken),
    render: getAt(made.render, path),
  });
  return { draft: { ...made, render }, param };
}

/** A loop with another `where`, which stands before its part; none without a field. */
export function withWhere(node: Node, where: Node): Node {
  const { render, ...rest } = without(node, "where");
  return { ...rest, ...(Object.keys(where).length > 0 && { where }), render };
}

/** The items a `where` keeps, with each value in it as `valueOf` gives it. */
export const kept = (
  items: readonly unknown[],
  where: unknown,
  valueOf: (value: unknown) => unknown,
): unknown[] =>
  isNode(where)
    ? items.filter(
        (item) =>
          isNode(item) &&
          Object.entries(where).every(([field, value]) => item[field] === valueOf(value)),
      )
    : [...items];

/** Declares a list of entities, for something to repeat over. */
export function addList(draft: Draft, domain?: string): { draft: Draft; name: string } {
  const name = unique(
    domain ? severalOf(domain).replaceAll(" ", "_") : "items",
    Object.keys(paramsOf(draft)),
  );
  const of = { type: "entity", ...(domain && { domain }) };
  return { draft: setParam(draft, name, { type: "list", of }), name };
}

/** Declares a switch that is on, for a part to depend on. */
export function addSwitch(draft: Draft, what: string): { draft: Draft; name: string } {
  const name = unique(`show_${slug(what)}`, Object.keys(paramsOf(draft)));
  return {
    draft: setParam(draft, name, { type: "boolean", default: true }),
    name,
  };
}

/**
 * What a `$each` repeats, or a `$find` draws, with what `change` makes of each mention of its item in place of it: in
 * options, in texts, and in the lists of loops inside, but not where a loop inside has an item of
 * the same name.
 */
function overItems(
  render: unknown,
  name: string,
  change: {
    item: (node: Node) => unknown;
    index: () => unknown;
    text: (path: string) => string;
  },
): unknown {
  const mine = (item: unknown) => typeof item === "string" && item.split(".")[0] === name;
  const text: Rewrite = (one) =>
    fillText(one, (path) => (mine(path) ? change.text(path) : undefined));
  const visit = (node: Node): unknown => {
    if (mine(node.$item)) return change.item(node);
    if (mine(node.$index)) return change.index();
    if (isNode(node.$if) && mine(node.$if.$item)) {
      const asked = change.item(node.$if);
      const part = mapNodes(node.render, visit, text);
      if (itemOf(asked) !== undefined) return { ...node, $if: asked, render: part };
      // No longer a question: it is there, or it is not.
      const off = asked == null || asked === false || (Array.isArray(asked) && !asked.length);
      return off ? undefined : part;
    }
    if (!isLoop(node) || loopName(node) !== name) return node;
    // Its own items have the name from here on.
    const rest = { ...node, ...besides(node, (value) => mapNodes(value, visit, text)) };
    const source = sourceOf(node);
    if (!isNode(source) || !mine(source.$item)) return rest;
    const list = change.item(source);
    return itemOf(list) === undefined ? undefined : { ...throughList(rest, list), as: name };
  };
  return mapNodes(render, visit, text);
}

/** Gives the item of the `$each` or `$find` at `path` another name, there and wherever it is used. */
export function renameItem(draft: Draft, path: Path, to: string): Draft {
  const node = getAt(draft.render, path);
  if (!isLoop(node)) return draft;
  const from = loopName(node);
  const swap = (item: string) => to + item.slice(from.length);
  const render = overItems(node.render, from, {
    item: (one) => ({ ...one, $item: swap(String(one.$item)) }),
    index: () => ({ $index: to }),
    text: (item) => `\${${swap(item)}}`,
  });
  return {
    ...draft,
    render: setAt(draft.render, path, { ...node, as: to, render }),
  };
}

/**
 * Leaves the part in place of the `$each`, `$find` or `$if` around it. What the item gave is then `value`'s:
 * the item the preview shows first.
 */
export function unwrap(draft: Draft, path: Path, value?: unknown): Draft {
  let node = getAt(draft.render, path) as Node;
  if (!isAround(node)) return draft;
  if (node.split !== undefined && inItsRow(node)) {
    draft = splitBy(draft, path, undefined);
    node = getAt(draft.render, path) as Node;
    [value] = [value].flat();
  }
  let { render } = node;
  if (isLoop(node)) {
    const name = loopName(node);
    const of = (item: unknown) => valueOfItem(String(item), { [name]: value });
    render = overItems(render, name, {
      item: (one) => of(one.$item) ?? one.default,
      index: () => 1,
      text: (item) => {
        const found = of(item);
        return found == null || typeof found === "object"
          ? ""
          : String(found as string | number | boolean);
      },
    });
    // A part that left its entity to the filter keeps the one it had.
    if (liveKind(node) === "filter" && typeof value === "string" && isNode(render)) {
      const { entity, type } = render;
      const implied = CHILDREN[String(listOf(path).at(-1))];
      if (entity === undefined && takesEntity(type ?? implied))
        render = { ...render, entity: value };
    }
  }
  if (!Array.isArray(render)) return { ...draft, render: setAt(draft.render, path, render) };
  const { list, index } = placeIn(path);
  const items = itemsIn(draft.render, list).slice();
  items.splice(index, 1, ...(render as unknown[]));
  return { ...draft, render: setAt(draft.render, list, items) };
}

/** Whether the part at `from` uses the item of a loop that `to`, a list, is not inside. */
export function leavesLoop(draft: Draft, from: Path, to: Path, tangrams?: Tangrams): boolean {
  const kept = new Set(
    loopsAt(draft, [...to, 0], tangrams).map((loop) => JSON.stringify(loop.path)),
  );
  const left = loopsAt(draft, from, tangrams)
    .filter((loop) => !kept.has(JSON.stringify(loop.path)))
    .map((loop) => loop.name);
  return left.length > 0 && find(getAt(draft.render, from), (v) => namesItem(v, left)).length > 0;
}

/** Whether a value names one of these items, as `$item`, `$index` or in a text. */
const namesItem = (value: unknown, items: string[]): boolean => {
  if (typeof value === "string")
    return items.some((item) => new RegExp(String.raw`\$\{${item}[.}]`).test(value));
  if (!isNode(value)) return false;
  const name = value.$item ?? value.$index;
  return typeof name === "string" && items.includes(name.split(".")[0]!);
};

/**
 * Makes the entity of a tangram's outermost part a parameter: what differs from place to place is
 * nearly always the entity. Undefined where it has none, or a parameter gives it already.
 */
export function perEntity(
  draft: Draft,
): { draft: Draft; name: string; entity: string } | undefined {
  const { entity }: Node = isNode(draft.render) ? draft.render : {};
  if (typeof entity !== "string") return undefined;
  const { draft: exposed, name } = expose(draft, ["entity"], { type: "entity" });
  return { draft: exposed, name, entity };
}

/**
 * Makes a part of a component a tangram of its own. The parameters it uses go with it, and this
 * draft passes them on, so nothing changes on screen. Not one with a slot in it, or with the item of
 * a loop it stands in: neither can go along. A repeat or a condition goes in a group, as a tangram
 * draws one part.
 */
export function extract(
  draft: Draft,
  path: Path,
  id: string,
  type: string,
): { draft: Draft; definition: Draft; same: Draft } | undefined {
  const node = getAt(draft.render, path);
  const items = itemsAround(draft.render, path);
  const stays = (value: unknown) => slotOf(value) !== undefined || namesItem(value, items);
  if (!isNode(node) || find(node, stays).length) return undefined;
  // A template that goes through all of them needs all of them.
  const all = find(
    node,
    (value, key) => typeof value === "string" && isTemplateKey(key) && readsAll(value),
  ).length;
  const params = Object.fromEntries(
    Object.entries(paramsOf(draft)).filter(([name]) => all || usesInside(node, name)),
  );
  // Where it stands stays with the place; what it is goes with the tangram.
  const { grid_options, ...rest } = node;
  const held = "$each" in node || "$if" in node;
  const render = held ? { type: "group", cards: [node] } : { type, ...rest };
  const passed: Node = Object.fromEntries(
    Object.keys(params).map((name) => [name, { $param: name }]),
  );
  const taken = withRecord({ tangram: id, render }, "params", params);
  const own = perEntity(taken);
  if (own) passed[own.name] = own.entity;
  const instance: Node = { type: "tangram", tangram: id };
  if (Object.keys(passed).length) instance.params = passed;
  if (grid_options !== undefined) instance.grid_options = grid_options;
  return {
    draft: { ...draft, render: setAt(draft.render, path, instance) },
    definition: own?.draft ?? taken,
    // What it has to look like: as it was, or with the group around a repeat or a condition.
    same: held ? { ...draft, render: setAt(draft.render, path, render) } : draft,
  };
}

/** What a new component starts as: valid, and something to look at. */
export const starter = (type: string, entity?: string): Node => {
  switch (type) {
    case "button":
      return entity
        ? { type, entity, tap_action: { action: "toggle" } }
        : { type, title: { text: "Button" }, icon: "mdi:gesture-tap" };
    case "list":
      return { type, rows: [{ entity: entity ?? "sun.sun" }] };
    case "badges":
      return { type, badges: [{ entity: entity ?? "sun.sun" }] };
    case "section":
      return {
        type,
        cards: [{ type: "heading", title: { text: "Section" } }, starter("button", entity)],
      };
    case "ha_card":
      return { type, card: { type: "heading", heading: "Heading" } };
    case "heading":
      return { type, title: { text: "Heading" } };
    case "nav_bar":
      return {
        type,
        badges: [
          {
            icon: "mdi:home",
            title: { text: "Home" },
            tap_action: { action: "navigate", navigation_path: "#home" },
          },
          {
            icon: "mdi:sofa",
            title: { text: "Living" },
            tap_action: { action: "navigate", navigation_path: "#living" },
          },
        ],
      };
    case "group":
      return {
        type,
        cards: [{ type: "heading", title: { text: "Group" } }, starter("button", entity)],
      };
    case "tab":
      return {
        type,
        name: "Tab",
        icon: "mdi:tab",
        cards: [starter("button", entity)],
      };
    case "tabs":
      return {
        type,
        tabs: [
          {
            name: "First",
            icon: "mdi:numeric-1-box",
            cards: [starter("button", entity)],
          },
          {
            name: "Second",
            icon: "mdi:numeric-2-box",
            cards: [{ type: "heading", title: { text: "Second tab" } }],
          },
        ],
      };
    case "stack":
      return {
        type,
        parts: [
          { type: "heading", heading_style: "card", title: { text: "Stack" } },
          { type: "list", rows: [{ entity: entity ?? "sun.sun" }] },
          { type: "divider" },
          {
            type: "row",
            icon: "mdi:gesture-tap",
            title: { text: "Footer" },
            value: false,
          },
        ],
      };
    case "divider":
    case "spacer":
      return { type };
    case "graph":
      return { type, entity: entity ?? "sun.sun" };
    case "forecast":
      return { type, entity: entity ?? "weather.home" };
    case "picture":
      return {
        type,
        image: SAMPLE_PICTURE,
        aspect_ratio: "16:9",
        elements: [
          {
            type: "button",
            position: "bottom",
            title: { text: "Picture" },
            show_icon: false,
          },
        ],
      };
    case "popup":
      return {
        type,
        hash: "popup",
        header: [{ type: "button", icon: "mdi:card-outline", name: "Pop-up" }],
        cards: [starter("button", entity)],
      };
    case "sub_button":
      return { type, icon: "mdi:star-outline" };
    case "icon":
      return { type, icon: "mdi:star-outline" };
    case "text":
      return { type, title: { text: "Text" } };
    case "slider":
    case "stepper":
      return { type, entity: entity ?? "light.example" };
    case "row":
    case "badge":
      return { type, entity: entity ?? "sun.sun" };
    default:
      return { type };
  }
};

/**
 * Something to show for a parameter nobody has given a value yet. An entity parameter with no
 * domain takes one of the kinds `hinted` names first: those its tangram's variants use; with
 * `certain` it takes none, for a card that is kept rather than only looked at.
 */
export function sampleFor(
  name: string,
  param: Param,
  entities: readonly string[],
  hinted: readonly string[] = [],
  certain = false,
): unknown {
  switch (param.type) {
    case "entity": {
      if (certain && param.domain === undefined) return undefined;
      const domains = param.domain === undefined ? [] : [param.domain].flat();
      if (!domains.length) domains.push(...hinted, "light", "switch", "sensor");
      const of = (domain: string) => entities.find((id) => id.startsWith(`${domain}.`));
      const found = domains.map(of).find((id) => id !== undefined);
      return found ?? (param.domain === undefined ? entities[0] : undefined);
    }
    case "string":
      return name.charAt(0).toUpperCase() + name.slice(1).replaceAll("_", " ");
    case "number":
      return param.min ?? 1;
    case "boolean":
      return false;
    case "area":
      // One that Home Assistant starts with.
      return "living_room";
    case "icon":
      return "mdi:star-outline";
    case "color":
      return "primary";
    case "template":
      return "Example";
    case "action":
      return { action: "none" };
    case "line":
      return "name";
    case "conditions":
      return [];
    case "enum":
      return param.options[0];
    case "list": {
      // As many items as it needs at least, each with what it needs filled in.
      const count = param.min ?? 0;
      if (count === 0) return undefined;
      const item = (): unknown => {
        if (!isFieldMap(param.of)) return sampleFor(name, param.of, entities, hinted, certain);
        const fields: Node = {};
        for (const [field, of] of Object.entries(param.of)) {
          if (!of.required || of.default !== undefined) continue;
          const value = sampleFor(field, of, entities, hinted, certain);
          if (value !== undefined) fields[field] = value;
        }
        return fields;
      };
      return Array.from({ length: count }, item);
    }
    default:
      return undefined;
  }
}

const isFieldMap = (of: Param | Record<string, Param>): of is Record<string, Param> =>
  !("type" in of) || typeof (of as { type: unknown }).type !== "string";

/** The kinds of entity a tangram's variants give a parameter, in the order they first appear. */
function domainsIn(variants: unknown, name: string): string[] {
  const values = isNode(variants)
    ? Object.values(variants).map((variant) =>
        isNode(variant) && isNode(variant.params) ? variant.params[name] : undefined,
      )
    : [];
  return [
    ...new Set(
      values.flatMap((value) =>
        typeof value === "string" && /^[a-z0-9_]+\.[a-z0-9_]+$/.test(value)
          ? [value.split(".")[0]!]
          : [],
      ),
    ),
  ];
}

/**
 * Parameters and slots to draw a tangram with: what was given (`filled` for the slots), then what it
 * needs filled in, with `certain` only by entities of a kind it names.
 */
export function sampleInstance(
  definition: {
    params?: Record<string, Param> | undefined;
    slots?: unknown;
    variants?: unknown;
  },
  tangram: string,
  given: Node,
  entities: readonly string[],
  filled: Node = {},
  certain = false,
): Node {
  const params: Node = {};
  for (const [name, param] of Object.entries(definition.params ?? {})) {
    const own = given[name];
    if (own !== undefined && own !== null) params[name] = own;
    else if (
      (param.required || (param.type === "list" && (param.min ?? 0) > 0)) &&
      param.default === undefined
    ) {
      const sample = sampleFor(
        name,
        param,
        entities,
        domainsIn(definition.variants, name),
        certain,
      );
      if (sample !== undefined) params[name] = sample;
    }
  }
  const slots: Node = {};
  const declared = isNode(definition.slots) ? definition.slots : {};
  for (const [name, slot] of Object.entries(declared)) {
    if (filled[name] !== undefined) slots[name] = filled[name];
    if (!isNode(slot) || !slot.required || slots[name] !== undefined) continue;
    const types: string[] = acceptedTypes(slot.accepts);
    slots[name] = [starter(types.includes("button") ? "button" : types[0]!, entities[0])];
  }
  return { type: "custom:tangram-card", tangram, params, slots };
}

/** The required parameters, with no default, that an instance gives no value. */
export function lacking(
  definition: { params?: Record<string, Param> | undefined },
  instance: Node,
): string[] {
  const given = isNode(instance.params) ? instance.params : {};
  return Object.entries(definition.params ?? {})
    .filter(([, param]) => param.required && param.default === undefined)
    .filter(([name]) => given[name] === undefined || given[name] === null)
    .map(([name]) => name);
}

/** Whether a use cannot show a tangram: it leaves out what is needed, or names an entity not here. */
export function unusable(
  definition: { params?: Record<string, Param> | undefined },
  use: Node,
  states: Record<string, unknown>,
): boolean {
  if (lacking(definition, use).length) return true;
  const params = isNode(use.params) ? use.params : {};
  return Object.entries(definition.params ?? {}).some(([name, param]) => {
    const id = params[name];
    return (
      param.type === "entity" &&
      param.required === true &&
      typeof id === "string" &&
      !Object.hasOwn(states, id)
    );
  });
}

/** What a use of a tangram gives it, as `firstUse` finds it. */
interface Given {
  params: Node;
  slots: Node;
}

/**
 * What a new card or section starts with: what the tangram's first use gives it, then what it needs
 * filled in. An entity is only picked where the tangram names its kind: a card is pressed, so one
 * picked by guess could switch anything.
 */
const started = (definition: Definition, id: string, use: Given, entities: readonly string[]) =>
  picked(
    sampleInstance(
      definition,
      id,
      structuredClone(use.params),
      entities,
      structuredClone(use.slots),
      true,
    ),
  );
type Definition = Parameters<typeof sampleInstance>[0];
const NOTHING: Given = { params: {}, slots: {} };

/**
 * What Home Assistant's "Automatic section" dialog adds for a section tangram. Its own entries name
 * one; the Tangram entry, which picks among the standard ones and any other in its editor, starts
 * from `room`. The cards of the first use's slots are not copied into a second section.
 */
export function sectionStub(
  tangrams: Tangrams,
  entities: readonly string[],
  id = "room",
  use: Given = NOTHING,
): Node {
  const found = ofLevel(tangrams, "section").find((tangram) => tangram.id === id);
  if (!found) return { type: "custom:tangram", tangram: "" };
  const given = { params: use.params, slots: {} };
  return {
    ...started(found.definition, id, given, entities),
    type: "custom:tangram",
  };
}

/** What the dashboard keeps: no empty `params` or `slots`. */
function picked(instance: Node): Node {
  const out = { ...instance };
  for (const key of ["params", "slots"])
    if (isNode(out[key]) && !Object.keys(out[key]).length) delete out[key];
  return out;
}

/**
 * What Home Assistant's card picker adds for a card-level tangram, or a Tangram card to pick one in
 * if it is gone. The Tangram entry starts from `light`.
 */
export function cardStub(
  tangrams: Tangrams,
  entities: readonly string[],
  id = "light",
  use: Given = NOTHING,
): Node {
  const found = ofLevel(tangrams, "card").find((tangram) => tangram.id === id);
  return found
    ? started(found.definition, id, use, entities)
    : { type: "custom:tangram-card", tangram: "" };
}
