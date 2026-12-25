import { expect, test } from "vitest";
import { definitionSchema } from "../schema/tangram";
import { resolveInstance } from "../tangram/resolve";
import { tangramOf, viewsOf } from "./from-card";

const drawn = (card: Record<string, unknown>) => {
  const { draft, params } = tangramOf(card, "mine");
  expect(definitionSchema.safeParse(draft).error).toBeUndefined();
  return resolveInstance(
    { tangram: "mine", params },
    { mine: { file: "mine", definition: draft } },
  );
};

test("another card goes in ha_card, about any entity and called anything", () => {
  const own = {
    type: "custom:other-card",
    entity: "light.a",
    name: "Lamp",
    tap_action: { action: "toggle", target: { entity_id: "light.a" } },
    more: [{ entity: "sensor.b" }],
  };
  const card = { ...own, grid_options: { columns: 6 } };
  const { draft, params } = tangramOf(card, "mine");
  expect(params).toEqual({ entity: "light.a", name: "Lamp" });
  expect(draft.params).toEqual({
    entity: { type: "entity", domain: "light", required: true },
    name: { type: "string" },
  });
  expect(draft.render).toEqual({
    type: "ha_card",
    card: {
      type: "custom:other-card",
      entity: { $param: "entity" },
      name: { $param: "name" },
      tap_action: { action: "toggle", target: { entity_id: { $param: "entity" } } },
      more: [{ entity: "sensor.b" }],
    },
  });
  expect(drawn(card)).toMatchObject({ config: { type: "ha_card", card: own } });
});

test("a card about one entity further in is about that; about several, about none", () => {
  const stack = (...ids: string[]) => ({
    type: "vertical-stack",
    cards: ids.map((entity) => ({ type: "tile", entity })),
  });
  expect(tangramOf(stack("light.a", "light.a"), "mine").params).toEqual({ entity: "light.a" });
  expect(tangramOf(stack("light.a", "light.b"), "mine").params).toEqual({});
  const entities = { type: "entities", entities: ["light.a"] };
  expect(tangramOf(entities, "mine").params).toEqual({ entity: "light.a" });
});

test("one of ours is the component it is, its title an input and a template left", () => {
  const { draft, params } = tangramOf(
    { type: "custom:tangram-nav-bar", badges: [], title: { text: "Rooms" } },
    "mine",
  );
  expect((draft.render as { type: string }).type).toBe("nav_bar");
  expect(params).toEqual({ title: "Rooms" });
  expect(tangramOf({ type: "markdown", title: "{{ 1 }}" }, "mine").params).toEqual({});
});

test("lists the cards of each view, those in stacks and sections too, but no tangram's use", () => {
  const tile = { type: "tile", entity: "light.a" };
  const stack = { type: "vertical-stack", cards: [tile] };
  const shown = { type: "conditional", card: tile };
  const use = { type: "custom:tangram-card", tangram: "light" };
  const group = { type: "custom:tangram-group", cards: [{ type: "button" }] };
  expect(
    viewsOf([
      {
        title: "Home",
        url: "/home",
        config: {
          views: [
            { title: "One", cards: [use, stack], sections: [{ type: "grid", cards: [group] }] },
            { path: "two", cards: [shown] },
            { title: "Used", cards: [use] },
          ],
        },
      },
      { title: "Generated", url: "/map", config: { strategy: { type: "map" } } },
    ]),
  ).toEqual([
    { where: "Home › One", cards: [stack, tile, group] },
    { where: "Home › two", cards: [shown, tile] },
  ]);
});
