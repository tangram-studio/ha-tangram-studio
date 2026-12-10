import { describe, expect, test } from "vitest";
import type { Hass } from "../ha/types";
import { filtersIn } from "../ha/watch";
import type { BadgesConfig, GroupConfig } from "../schema/components";
import { entitiesIn } from "../studio/mock";
import { resolveComponent } from "../tangram/resolve";
import { badgesOf, cardsOf, keyOf } from "./made";

const entity = (entity_id: string, state: string) => ({ entity_id, state, attributes: {} });
const house = (...entities: ReturnType<typeof entity>[]) =>
  ({ states: Object.fromEntries(entities.map((e) => [e.entity_id, e])) }) as unknown as Hass;
const lit = house(entity("light.a", "on"), entity("light.b", "on"), entity("light.c", "off"));
const dark = house(entity("light.a", "off"));
const filter = { domain: "light", state: "on" };

const tangrams = {
  lamp: {
    file: "lamp.yaml",
    origin: "file" as const,
    definition: {
      tangram: "lamp",
      level: "card",
      params: { light: { type: "entity", domain: "light", required: true } },
      render: {
        type: "button",
        entity: { $param: "light" },
        title: { template: "{{ states($light) }}" },
      },
    },
  },
};
function made<T>(config: object): T {
  const result = resolveComponent(config, tangrams);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.config as T;
}
const errors = (config: object) => {
  const result = resolveComponent(config, tangrams);
  return result.ok ? "" : result.errors.join("; ");
};

describe("cards_from", () => {
  const group = (cards_from: object, rest = {}) =>
    made<GroupConfig>({ type: "group", cards_from: { filter, ...cards_from }, ...rest });

  test("a button for each entity that fits, unless told otherwise", () => {
    expect(cardsOf(lit, group({}))).toMatchObject([
      { type: "button", entity: "light.a" },
      { type: "button", entity: "light.b" },
    ]);
    expect(cardsOf(lit, group({ max: 1, card: { type: "slider" } }))).toMatchObject([
      { type: "slider", entity: "light.a" },
    ]);
  });

  test("a tangram takes the entity found as a parameter, in its templates too", () => {
    const card = { type: "tangram", tangram: "lamp", params: { light: { $item: "entity" } } };
    const [first, second] = cardsOf(lit, group({ card }));
    expect(first).toMatchObject({ type: "button", entity: "light.a" });
    expect(JSON.stringify(first)).toContain("light.a");
    expect(JSON.stringify([first, second])).not.toContain("tangram_studio_found");
  });

  test("a card stays the same object while its entity fits, and is told apart by it", () => {
    const config = group({}, { cards: [{ type: "heading", title: { text: "On" } }] });
    const before = cardsOf(lit, config);
    const after = cardsOf(house(entity("light.b", "on")), config);
    expect(after[1]).toBe(before[2]);
    expect(before.map(keyOf)).toEqual([0, "light.a", "light.b"]);
  });

  test("a group inside, made for each, has its own entities", () => {
    const inside = { type: "group", cards_from: { filter: { domain: "light", state: "off" } } };
    const [outer] = cardsOf(
      lit,
      group({
        card: { ...inside, cards: [{ type: "button", entity: { $item: "entity" } }] },
      }),
    ) as GroupConfig[];
    expect(cardsOf(lit, outer!)).toMatchObject([{ entity: "light.a" }, { entity: "light.c" }]);
  });

  test("while there are none", () => {
    const text = (config: GroupConfig) => JSON.stringify(cardsOf(dark, config));
    expect(text(group({}))).toContain("Nothing to show");
    expect(text(group({ empty: "All off" }))).toContain("All off");
    const heading = { type: "heading", title: { text: "On" } };
    expect(text(group({}, { cards: [heading] }))).toContain("Nothing to show");
    const own = group({}, { cards: [{ type: "button", entity: "light.a" }] });
    expect(cardsOf(dark, own)).toHaveLength(1);
    const empty = { type: "button", title: { text: "Dark" } };
    expect(cardsOf(dark, group({ empty }))).toMatchObject([empty]);
  });

  test("is checked", () => {
    const check = (cards_from: unknown) => errors({ type: "group", cards_from });
    expect(check({ card: { type: "button" } })).toContain("cards_from.filter");
    expect(check({ filter, card: { type: "button", colour: "red" } })).toContain("cards_from.card");
    expect(check({ filter, card: { type: "popup" } })).toContain("cards_from.card");
    expect(check({ filter, empty: { type: "nope" } })).toContain("cards_from.empty");
    expect(
      check({ filter, card: { type: "button", title: { text: { $index: "entity" } } } }),
    ).toContain("$index");
  });

  test("is watched, and what stands for an entity is no entity", () => {
    const config = group({});
    expect(filtersIn(config)).toEqual([filter]);
    expect([...entitiesIn(config)]).toEqual([]);
  });
});

describe("badges_from", () => {
  const badges = (badges_from: object, rest = {}) =>
    made<BadgesConfig>({ type: "badges", badges_from: { filter, ...badges_from }, ...rest });

  test("a badge for each entity that fits, with every badge's options", () => {
    expect(badgesOf(lit, badges({ badge: { title: "name" } }))).toMatchObject([
      { type: "badge", entity: "light.a", title: "name" },
      { type: "badge", entity: "light.b", title: "name" },
    ]);
  });

  test("while there are none", () => {
    const spacer = { type: "spacer" };
    expect(JSON.stringify(badgesOf(dark, badges({}, { badges: [spacer] })))).toContain(
      "Nothing to show",
    );
    expect(badgesOf(dark, badges({}, { badges: [{ entity: "light.a" }] }))).toHaveLength(1);
    expect(badgesOf(dark, badges({ empty: { icon: "mdi:check" } }))).toMatchObject([
      { type: "badge", icon: "mdi:check" },
    ]);
  });
});

test("a row can name the entity found", () => {
  const row = { tap_action: { action: "toggle", entity: { $item: "entity" } } };
  expect(errors({ type: "list", rows_from: { filter, row: { subtitle: "state" } } })).toBe("");
  expect(errors({ type: "list", rows_from: { filter, row: { entity: "light.a" } } })).not.toBe("");
  expect(errors({ type: "list", rows_from: { filter, row } })).not.toContain("$item");
});
