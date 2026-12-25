import { kindName } from "../editor/parts-model";
import { isNode, type Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { expose, paramsOf, setParam, type Draft } from "./draft";
import type { Dashboard } from "./usage";

// Cards on the dashboards, and tangrams, that are alike but for their entity, name or icon: one
// tangram does for them all. Offered from the menu of the Studio's list.

/** Cards or tangrams that say the same but for a few options, and where they are. */
export interface Advice {
  message: string;
  /** Where: dashboards and views, or tangram ids. */
  places: string[];
  /** One tangram for them all, with those options as its inputs, and what the first gives it. */
  joined: { definition: Draft; samples: Node };
}

/** Seen this many times on dashboards, it is worth a tangram. */
export const OFTEN = 3;

/** What may differ between two uses of one tangram, and the kind of input it becomes. */
const OWN: Record<string, string> = { entity: "entity", name: "string", icon: "icon" };
/** Where a card stands and when it is shown: no part of what it is. */
const PLACE = ["grid_options", "layout_options", "view_layout", "visibility"];
// A card that uses a tangram.
const INSTANCES = new Set(["custom:tangram-card", "custom:tangram-badge", "custom:tangram"]);
/** Too little to repeat: an entity's card with nothing chosen but what differs. */
const BARE = ["type"];

interface Seen {
  where: string;
  type: string;
  node: Node;
}

/** Every component of ours used directly on a dashboard, with where it is. */
function cardsOn(dashboards: readonly Dashboard[]): Seen[] {
  const cards: Seen[] = [];
  const visit = (value: unknown, where: string): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, where);
      return;
    }
    if (!isNode(value)) return;
    const type = typeof value.type === "string" ? value.type : "";
    // A tangram's use: what it is given is meant to differ.
    if (INSTANCES.has(type) || type === "tangram") return;
    if (type.startsWith("custom:tangram-")) cards.push({ where, type, node: value });
    for (const child of Object.values(value)) visit(child, where);
  };
  for (const { title, config } of dashboards) {
    if (!isNode(config)) continue;
    const views = Array.isArray(config.views) ? config.views : [];
    views.forEach((view: unknown, index) => {
      if (!isNode(view)) return;
      const name = String((view.title ?? view.path ?? `view ${index + 1}`) as string);
      visit(view, `${title} › ${name}`);
    });
  }
  return cards;
}

/** The same text for equal values, whatever the order of their keys. */
function key(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(key).join(",")}]`;
  if (isNode(value)) {
    const entries = Object.keys(value)
      .sort()
      .map((name) => `${JSON.stringify(name)}:${key(value[name])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

const without = (node: Node, names: readonly string[]): Node =>
  Object.fromEntries(Object.entries(node).filter(([name]) => !names.includes(name)));

const grouped = <T>(items: readonly T[], by: (item: T) => string | undefined): T[][] => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const id = by(item);
    if (id !== undefined) groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  return [...groups.values()];
};

const placesOf = (seen: readonly Seen[]): string[] => [...new Set(seen.map(({ where }) => where))];

/** The options that differ, in words. */
const inWords = (names: string[]): string =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]!;

/** One tangram for parts that are alike but for some of `OWN`. */
function join(nodes: readonly Node[], given: Node = {}) {
  const differ = Object.keys(OWN).filter(
    (name) => new Set(nodes.map((node) => key(node[name]))).size > 1,
  );
  if (!differ.length) return undefined;
  const [first] = nodes as [Node];
  const samples: Node = {};
  let definition: Draft = { ...given, render: without(first, PLACE) };
  for (const option of differ) {
    const value = first[option];
    const made = expose(definition, [option], { type: OWN[option]! });
    // Each has its own: none is what the others start from.
    const param = without(paramsOf(made.draft)[made.name] as Node, ["default", "required"]);
    const domains = new Set(nodes.map((node) => String(node[option]).split(".")[0]));
    definition = setParam(made.draft, made.name, {
      ...param,
      ...(option === "entity" && {
        ...(domains.size === 1 ? {} : { domain: [...domains] }),
        ...(nodes.every((node) => node.entity !== undefined) && { required: true }),
      }),
    });
    if (value !== undefined) samples[made.name] = value;
  }
  return { differ, joined: { definition, samples } };
}

/** What repeats: cards to make a tangram of, and tangrams that one would do for. */
export function reuseAdvice(dashboards: readonly Dashboard[], tangrams: Tangrams): Advice[] {
  const advice: Advice[] = [];
  const alike = (node: Node) => key(without(node, [...Object.keys(OWN), ...PLACE]));
  const said = (node: Node) =>
    Object.keys(without(node, [...Object.keys(OWN), ...PLACE, ...BARE])).length > 0;

  const cards = cardsOn(dashboards).filter(({ node }) => said(node));
  for (const same of grouped(cards, ({ type, node }) => `${type} ${alike(node)}`)) {
    if (same.length < OFTEN) continue;
    const type = same[0]!.type.replace("custom:tangram-", "").replace("-", "_");
    const made = join(same.map(({ node }) => ({ ...node, type })));
    if (!made) continue;
    advice.push({
      message: `${same.length} ${kindName(type).toLowerCase()} cards differ only in ${inWords(made.differ)}.`,
      places: placesOf(same),
      joined: made.joined,
    });
  }

  const own = Object.entries(tangrams).flatMap(([id, { origin, definition }]) => {
    if (origin === "shipped" || origin === "standard" || !isNode(definition)) return [];
    // One that extends another says once already what they share.
    const { render, params, slots } = definition;
    if (definition.extends !== undefined || !isNode(render) || !said(render)) return [];
    return [{ id, render, given: { ...(params ? { params } : {}), ...(slots ? { slots } : {}) } }];
  });
  for (const same of grouped(own, ({ render, given }) => `${alike(render)} ${key(given)}`)) {
    if (same.length < 2) continue;
    const made = join(
      same.map(({ render }) => render),
      same[0]!.given,
    );
    if (!made) continue;
    const ids = same.map(({ id }) => id);
    advice.push({
      message: `${inWords(ids)} differ only in ${inWords(made.differ)}.`,
      places: ids,
      joined: made.joined,
    });
  }
  return advice;
}
