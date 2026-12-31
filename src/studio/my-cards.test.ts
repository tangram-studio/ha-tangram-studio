import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import {
  demoEntities,
  demoFor,
  readCards,
  shownAs,
  withAdded,
  withMoved,
  writeCards,
} from "./my-cards-model";

const lamp = { type: "button", entity: { $param: "entity" } };
const entity = { type: "entity", domain: "light", required: true };
const tangrams = {
  std_lamp: {
    file: "std_lamp.yaml",
    origin: "standard",
    definition: {
      tangram: "std_lamp",
      params: { entity },
      render: lamp,
      variants: {
        On: {
          params: { entity: "light.std" },
          states: { "light.std": { state: "on", area: "hall" }, "light.gone": "unavailable" },
        },
        Off: { params: { entity: "light.std" }, states: { "light.std": { state: "off" } } },
      },
    },
  },
  mine: {
    file: "mine.yaml",
    origin: "studio",
    definition: { tangram: "mine", params: { entity }, render: lamp },
  },
} as unknown as Tangrams;
const card = { key: 0, tangram: "mine" };

describe("my cards", () => {
  it("adds one card for each variant, moves them and keeps them", () => {
    let cards = withAdded([], "std_lamp", ["On", "Off"]);
    cards = withAdded(cards, "mine", []);
    expect(cards.map(({ key }) => key)).toEqual([0, 1, 2]);
    expect(withMoved(cards, 2, -1).map(({ key }) => key)).toEqual([0, 2, 1]);
    expect(withMoved(cards, 0, -1)).toEqual(cards);
    expect(readCards(writeCards(cards))).toEqual(cards);
  });
  it("leaves out what is no card, whatever was kept", () => {
    for (const text of [null, "", "{", "5", '{"a":1}']) expect(readCards(text)).toEqual([]);
    const kept = [null, { tangram: 5 }, { tangram: "<b>" }, { tangram: "a", variant: 5 }];
    expect(readCards(JSON.stringify(kept))).toEqual([{ key: 2, tangram: "a" }]);
  });
  it("draws a variant with the states it has", () => {
    const off = shownAs({ key: 0, tangram: "std_lamp", variant: "Off" }, tangrams, {});
    expect(off).toMatchObject({ title: "lamp, Off", mocks: { "light.std": { state: "off" } } });
    // Renamed since: as its first.
    const gone = shownAs({ key: 0, tangram: "std_lamp", variant: "Old" }, tangrams, {});
    expect(gone).toMatchObject({ title: "lamp", mocks: { "light.std": { state: "on" } } });
  });
  it("fills one without variants with made-up entities, never the home's", () => {
    const home = { "light.home": { state: "on" } } as never;
    const { instance, mocks, problem } = shownAs(card, tangrams, home);
    const id = (instance!.params as { entity: string }).entity;
    expect(id).toMatch(/^light\./);
    expect(id).not.toBe("light.home");
    expect(mocks[id]).toBeDefined();
    expect(problem).toBeUndefined();
  });
  it("draws an entity written into the tangram as a made-up copy with its name", () => {
    const fixed = {
      ...tangrams,
      mine: {
        ...tangrams.mine,
        definition: { tangram: "mine", render: { type: "button", entity: "light.home" } },
      },
    } as unknown as Tangrams;
    const home = {
      "light.home": { state: "off", attributes: { friendly_name: "Desk", brightness: 3 } },
    } as never;
    const { mocks } = shownAs(card, fixed, home);
    expect(mocks["light.home"]).toMatchObject({ attributes: { friendly_name: "Desk" } });
    expect(mocks["light.home"]!.attributes!.brightness).not.toBe(3);
  });
  it("takes an entity chosen for it, and says when one is still to be chosen", () => {
    const own = shownAs({ ...card, entities: { entity: "light.home" } }, tangrams, {});
    expect(own.instance).toMatchObject({ params: { entity: "light.home" } });
    expect(own.mocks).toEqual({});
    expect(shownAs({ ...card, entities: { entity: "" } }, tangrams, {}).problem).toContain(
      "for Entity",
    );
    expect(shownAs({ key: 0, tangram: "nowhere" }, tangrams, {}).problem).toContain("nowhere");
  });
  it("offers the made-up entities that an input takes, in no room", () => {
    const demo = demoEntities(tangrams);
    expect(demo["light.std"]).toEqual({ state: "on" });
    expect(demo["light.gone"]).toBeUndefined();
    const lights = demoFor("light", demo);
    expect(lights.length).toBeGreaterThan(2);
    expect(lights.every(({ value }) => value.startsWith("light."))).toBe(true);
    expect(demoFor(undefined, demo).length).toBeGreaterThan(lights.length);
  });
});
