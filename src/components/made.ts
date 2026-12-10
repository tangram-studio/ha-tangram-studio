import { entitiesThatFit } from "../ha/entity-filter";
import type { Hass } from "../ha/types";
import type {
  BadgeConfig,
  BadgesConfig,
  EntityFilter,
  GroupCardConfig,
  GroupConfig,
  Sort,
} from "../schema/components";
import { replaceMarks } from "../schema/found";

/** What a list without rows, or a group without cards, says when it is not told what to say. */
export const NOTHING = "Nothing to show";

const made = new WeakMap<object, Map<string, object>>();
const entities = new WeakMap<object, string>();

/**
 * What a part is made from, for one entity: the same object each time, so that a part whose entity
 * still fits is left as it is when others come and go.
 */
export function forEntity<T extends object>(from: T, entity: string): T {
  let known = made.get(from);
  if (!known) made.set(from, (known = new Map()));
  let part = known.get(entity) as T | undefined;
  if (!part) {
    part = replaceMarks(from, entity) as T;
    known.set(entity, part);
    entities.set(part, entity);
  }
  return part;
}

/** Tells parts in a list apart: a made one by its entity, any other by its place. */
export const keyOf = (part: object, index: number): string | number => entities.get(part) ?? index;

export const found = (
  hass: Hass,
  from: { filter: EntityFilter; sort?: Sort | undefined; max?: number | undefined },
): string[] =>
  entitiesThatFit(hass, from.filter, from.sort)
    .slice(0, from.max)
    .map(({ entity_id }) => entity_id);

/** A row of badges' own, and those made of the entities that fit, or what stands in their place. */
export function badgesOf(
  hass: Hass,
  { badges, badges_from: from }: Pick<BadgesConfig, "badges" | "badges_from">,
): BadgesConfig["badges"] {
  if (!from?.badge) return badges;
  const { badge } = from;
  const ids = found(hass, from);
  if (ids.length) return [...badges, ...ids.map((id) => forEntity(badge, id))];
  const empty = from.empty ?? (badges.some(({ type }) => type !== "spacer") ? undefined : NOTHING);
  if (empty === undefined) return badges;
  const instead: BadgeConfig =
    typeof empty === "string"
      ? { type: "badge", title: { text: empty, italic: true } }
      : { ...empty, type: "badge" };
  return [...badges, instead];
}

/** A group's own cards, and those made of the entities that fit, or what stands in their place. */
export function cardsOf(
  hass: Hass,
  { cards, cards_from: from }: Pick<GroupConfig, "cards" | "cards_from">,
): GroupCardConfig[] {
  if (!from?.card) return cards;
  const { card } = from;
  const ids = found(hass, from);
  if (ids.length) return [...cards, ...ids.map((id) => forEntity(card, id))];
  // A heading is the group's title: under it, the group still has nothing.
  const empty = from.empty ?? (cards.some(({ type }) => type !== "heading") ? undefined : NOTHING);
  if (empty === undefined) return cards;
  const instead: GroupCardConfig =
    typeof empty === "string"
      ? {
          type: "list",
          rows: [{ type: "row", title: { text: empty, italic: true }, value: false, wrap: true }],
        }
      : empty;
  return [...cards, instead];
}
