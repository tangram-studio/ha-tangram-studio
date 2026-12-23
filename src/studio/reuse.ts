import { isNode, type Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import type { Dashboard } from "./usage";

// What repeats on the dashboards and among the tangrams, and so belongs in a theme, a tangram or a
// parameter: the library is for reuse (2026-12-08). Shown on the Studio's list of tangrams.

/** One thing that repeats, and where. */
export interface Advice {
  kind: "look" | "cards" | "tangrams";
  /** What repeats and what to do instead, in a sentence. */
  message: string;
  /** Where: dashboards and views, or tangram ids. */
  places: string[];
}

/** Seen this many times, it is worth a theme or a tangram. */
export const OFTEN = 3;

// Options that are a look, and belong in a theme.
const LOOKS = ["style", "color", "background"];
// What may differ between two uses of one tangram: its parameters.
const OWN = ["entity", "name", "title", "subtitle", "icon", "grid_options", "visibility", "hash"];
// A card that uses a tangram.
const INSTANCES = new Set(["custom:tangram-card", "custom:tangram-badge", "custom:tangram"]);

interface Seen {
  where: string;
  type: string;
  node: Node;
}

/** Every component of ours used directly on a dashboard, nested parts too, with where it is. */
function partsOn(dashboards: readonly Dashboard[]): { cards: Seen[]; parts: Seen[] } {
  const cards: Seen[] = [];
  const parts: Seen[] = [];
  const visit = (value: unknown, where: string, inOurs: boolean): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, where, inOurs);
      return;
    }
    if (!isNode(value)) return;
    const type = typeof value.type === "string" ? value.type : "";
    // A tangram's use: what it is given is its parameters, which are meant to differ.
    if (INSTANCES.has(type) || type === "tangram") return;
    const ours = type.startsWith("custom:tangram-");
    if (ours) cards.push({ where, type, node: value });
    else if (inOurs) parts.push({ where, type: type || "part", node: value });
    for (const child of Object.values(value)) visit(child, where, inOurs || ours);
  };
  for (const { title, config } of dashboards) {
    if (!isNode(config)) continue;
    const views = Array.isArray(config.views) ? config.views : [];
    views.forEach((view: unknown, index) => {
      if (!isNode(view)) return;
      const name = String((view.title ?? view.path ?? `view ${index + 1}`) as string);
      visit(view, `${title} › ${name}`, false);
    });
  }
  return { cards, parts };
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

const shown = (value: unknown): string => {
  const text = key(value);
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};

/** The leaves where two values differ, up to `limit`. */
function differences(a: unknown, b: unknown, limit: number, at = ""): string[] {
  if (isNode(a) && isNode(b)) {
    const found: string[] = [];
    for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
      found.push(...differences(a[name], b[name], limit - found.length, `${at}.${name}`));
      if (found.length >= limit) break;
    }
    return found;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) {
    const found: string[] = [];
    for (let i = 0; i < a.length && found.length < limit; i++) {
      found.push(...differences(a[i], b[i], limit - found.length, `${at}[${i}]`));
    }
    return found;
  }
  return key(a) === key(b) ? [] : [at.replace(/^\./, "") || "(all)"];
}

/** What repeats: looks to move into a theme, cards to make a tangram of, tangrams to merge. */
export function reuseAdvice(dashboards: readonly Dashboard[], tangrams: Tangrams): Advice[] {
  const advice: Advice[] = [];
  const { cards, parts } = partsOn(dashboards);

  // The same look on several cards or parts.
  for (const option of LOOKS) {
    const having = [...cards, ...parts].filter(({ node }) => node[option] !== undefined);
    for (const same of grouped(having, ({ node }) => key(node[option]))) {
      if (same.length < OFTEN) continue;
      advice.push({
        kind: "look",
        message: `The same ${option} (${shown(same[0]!.node[option])}) is on ${same.length} components: set it once in a theme, or in a tangram they all use.`,
        places: placesOf(same),
      });
    }
  }

  // Cards of one type that differ only in what a parameter would give.
  for (const same of grouped(cards, ({ type, node }) => `${type} ${key(without(node, OWN))}`)) {
    if (same.length < OFTEN) continue;
    advice.push({
      kind: "cards",
      message: `${same.length} ${same[0]!.type.replace("custom:", "")} cards differ only in their ${OWN.filter((name) => same.some(({ node }) => node[name] !== undefined)).join(", ")}: make them one tangram, with those as parameters.`,
      places: placesOf(same),
    });
  }

  // Tangrams of one's own that differ in one value: one tangram, with that as a parameter.
  const own = Object.entries(tangrams)
    .filter(([, { origin }]) => origin !== "shipped" && origin !== "standard")
    // One that extends another says once already what they share.
    .filter(([, { definition }]) => isNode(definition) && definition.extends === undefined)
    .map(([id, entry]) => ({ id, render: (entry.definition as Node).render }));
  for (let i = 0; i < own.length; i++) {
    for (let j = i + 1; j < own.length; j++) {
      const differ = differences(own[i]!.render, own[j]!.render, 2);
      if (differ.length !== 1) continue;
      advice.push({
        kind: "tangrams",
        message: `${own[i]!.id} and ${own[j]!.id} differ only in ${differ[0]}: make them one tangram, with that as a parameter.`,
        places: [own[i]!.id, own[j]!.id],
      });
    }
  }
  return advice;
}
