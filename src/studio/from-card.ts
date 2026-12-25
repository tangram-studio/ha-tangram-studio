import { clean } from "../editor/lines";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { expose, getAt, setAt, setParam, type Draft, type Path } from "./draft";
import type { Dashboard } from "./usage";

// A card as it is on a dashboard, made a tangram: one of ours as the component it is, any other in
// `ha_card`. What it is about, and what it is called, become inputs: those differ from use to use.

/** Where a card stands and when it is shown: that stays with the card on the dashboard. */
export const PLACE = ["grid_options", "layout_options", "view_layout", "visibility", "card_mod"];

/** Blocks of a component, in which what is left empty says nothing. */
const BLOCKS = ["style", "slider", "menu", "stepper", "commands"];
/** What another card is called, by the option its text is in. */
const TEXTS = ["name", "title", "heading"];
const OURS = "custom:tangram-";
/** Cards and sections that are a use of a tangram already. */
const USES = ["custom:tangram", "custom:tangram-card"];

/** Whether it is a tangram's use already, so there is nothing to make of it. */
export const isUse = (card: Node): boolean =>
  USES.includes(String(card.type)) || (String(card.type).startsWith(OURS) && "tangram" in card);

const isEntityId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z_]+\.[a-z0-9_]+$/.test(value);

/** Where a card names an entity: `entity`, or an item of `entities`. */
function entitiesIn(value: unknown, key?: string, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const one of value) entitiesIn(one, key, found);
  else if (isNode(value))
    for (const [name, one] of Object.entries(value)) entitiesIn(one, name, found);
  else if ((key === "entity" || key === "entities") && isEntityId(value)) found.add(value);
  return found;
}

/** Every place that is this value and nothing else. */
function placesOf(value: unknown, wanted: string, path: Path = []): Path[] {
  if (value === wanted) return [path];
  if (Array.isArray(value)) return value.flatMap((one, i) => placesOf(one, wanted, [...path, i]));
  if (!isNode(value)) return [];
  return Object.entries(value).flatMap(([key, one]) => placesOf(one, wanted, [...path, key]));
}

/** What a card draws, as the render of a tangram. */
function renderOf(card: Node): Node {
  const options = Object.entries(clean(card)).filter(([key]) => !PLACE.includes(key));
  const type = String(card.type);
  if (!type.startsWith(OURS)) return { type: "ha_card", card: Object.fromEntries(options) };
  return {
    ...Object.fromEntries(
      options.map(([key, value]) => [
        key,
        BLOCKS.includes(key) && isNode(value) ? clean(value) : value,
      ]),
    ),
    type: type.slice(OURS.length).replaceAll("-", "_"),
  };
}

/** A card as a tangram, and what the card gives it. */
export function tangramOf(card: Node, id: string): { draft: Draft; params: Node } {
  const render = renderOf(card);
  const at: Path = render.type === "ha_card" ? ["card"] : [];
  const own = getAt(render, at) as Node;
  let draft: Draft = { tangram: id, render };
  const params: Node = {};

  const within = entitiesIn(own);
  const main = isEntityId(own.entity) ? own.entity : within.size === 1 ? [...within][0] : undefined;
  if (main !== undefined) {
    const places = placesOf(render, main);
    // The card's own first: its name is the input's.
    const first = places.find((path) => path.at(-1) === "entity") ?? places[0]!;
    const one = expose(draft, first, { type: "entity" }, "entity");
    const all = {
      ...one.draft,
      render: places.reduce(
        (now, path) => setAt(now, path, { $param: one.name }),
        one.draft.render,
      ),
    } as Draft;
    // An option that takes no input keeps the entity it has.
    draft = definitionSchema.safeParse(all).success ? all : one.draft;
    params[one.name] = main;
  }

  const texts: [Path, string][] = at.length
    ? TEXTS.map((name): [Path, string] => [[...at, name], name])
    : [
        [["name"], "name"],
        [["title", "text"], "title"],
      ];
  for (const [path, name] of texts) {
    const text = getAt(draft.render, path);
    // A template says something else in each use by itself.
    if (typeof text !== "string" || !text || text.includes("{{") || text.includes("{%")) continue;
    const made = expose(draft, path, { type: "string" }, name);
    // Without it a use has none, rather than this card's.
    draft = setParam(made.draft, made.name, { type: "string" });
    params[made.name] = text;
  }
  return { draft, params };
}

/** One view of a dashboard, with the cards on it that are no tangram's use yet. */
export interface ViewCards {
  /** The dashboard and the view, in words. */
  where: string;
  cards: Node[];
}

/** The cards of each view, a stack before the cards in it. */
export function viewsOf(dashboards: readonly Dashboard[]): ViewCards[] {
  return dashboards.flatMap(({ title, config }) => {
    const views = isNode(config) && Array.isArray(config.views) ? config.views : [];
    return views.flatMap((view: unknown, index) => {
      if (!isNode(view)) return [];
      const cards: Node[] = [];
      const visit = (value: unknown): void => {
        if (!isNode(value)) return;
        if (typeof value.type === "string" && !isUse(value)) cards.push(value);
        inside(value).forEach(visit);
      };
      const sections = Array.isArray(view.sections) ? view.sections.filter(isNode) : [];
      [view, ...sections].flatMap(inside).forEach(visit);
      if (!cards.length) return [];
      const name = view.title ?? view.path ?? `view ${index + 1}`;
      return [{ where: `${title} › ${String(name as string)}`, cards }];
    });
  });
}

/** The cards a card, a section or a view holds. Parts of ours are the Studio's own to take out. */
const inside = (holder: Node): unknown[] =>
  typeof holder.type === "string" && holder.type.startsWith(OURS)
    ? []
    : [...(Array.isArray(holder.cards) ? (holder.cards as unknown[]) : []), holder.card];
