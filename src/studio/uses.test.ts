import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { tellUse, valueWords } from "./uses";

const hass = {
  states: { "light.lamp": { entity_id: "light.lamp", attributes: { friendly_name: "Lamp" } } },
  areas: { den: { name: "The den" } },
} as unknown as Hass;
const tell = (params: Record<string, unknown>, slots = {}, more = {}) =>
  tellUse({ params, slots, ...more }, hass, (value) => valueWords(value, hass));

describe("a use, told from the others", () => {
  it("is called by its title, with its icon drawn and its lists counted", () => {
    expect(
      tell({ title: "Kitchen", icon: "mdi:fridge", lights: ["a", "b", "c"] }, { cards: [{}, {}] }),
    ).toEqual({ name: "Kitchen", icon: "mdi:fridge", about: "Lights: 3 · Cards: 2" });
  });
  it("or by its entity or its area", () => {
    expect(tell({ columns: 2, entity: "light.lamp" })).toEqual({
      name: "Lamp",
      about: "Columns: 2",
    });
    expect(tell({ area: "den" }).name).toBe("The den");
  });
  it("or says that nothing is its own", () => {
    expect(tell({})).toEqual({ name: "As it comes", about: "" });
    expect(tell({}, {}, { through: true }).name).toBe("Through an input");
    expect(tell({}, { cards: [{}] })).toEqual({ name: "No name of its own", about: "Cards: 1" });
  });
});
