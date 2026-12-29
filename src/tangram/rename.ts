import { isNode, type Node } from "../schema/check";
import { fillText } from "./texts";

// An input or a slot of a tangram under another name, everywhere that the tangram reads it: what the
// Studio does when someone renames one, and what is done to people's own when the library's has a
// new name (history.ts).

type Draft = Node;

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

/** What becomes of a text; `template` for one that reads the parameters as `params` too. */
export type Rewrite = (text: string, template: boolean) => string;

export const isTemplateKey = (key: string | number | undefined): boolean =>
  key === "template" || key === "value_template";

export function mapNodes(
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

/** `params.name`, `params['name']` or `params.get('name')`, as a template reads a parameter. */
export const readIn = (name: string): RegExp =>
  new RegExp(
    String.raw`\bparams(?:\.${name}\b|\[\s*(["'])${name}\1\s*\]|\.get\(\s*(["'])${name}\2\s*\))`,
    "g",
  );

export const paramsOf = (draft: Draft): Node => (isNode(draft.params) ? draft.params : {});
export const slotsOf = (draft: Draft): Node => (isNode(draft.slots) ? draft.slots : {});
export const withRecord = (draft: Draft, key: "params" | "slots", record: Node): Draft => {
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

/** The rest of a loop, where its own item is not known: `where`, and what stands for none. */
export const besides = (node: Node, map: (value: unknown) => unknown): Node =>
  Object.fromEntries(
    ["where", "split", "rest_first", "default", "heading", "empty", "more"]
      .filter((key) => key in node)
      .map((key) => [key, map(node[key])]),
  );

/** The draft with a parameter or slot renamed, or taken away, in what its variants give. */
export function inVariants(
  draft: Draft,
  key: "params" | "slots",
  from: string,
  to?: string,
): Draft {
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

export const renamed = (record: Node, from: string, to: string): Node =>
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
