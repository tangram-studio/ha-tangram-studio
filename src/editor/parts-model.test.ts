import { expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { acceptedTypes, impliedType } from "../schema/tangram";
import { partLabel, typeOfPart } from "./parts-model";

const hass = {
  states: { "light.a": { attributes: { friendly_name: "Lamp" } } },
} as unknown as Hass;

it("names a part by what tells it apart", () => {
  expect(partLabel({ name: "Kettle", entity: "light.a" }, hass, "sub_button")).toBe("Kettle");
  expect(partLabel({ entity: "light.a" }, hass, "sub_button")).toBe("Sub-button: Lamp");
  expect(partLabel({ entity: "light.b" }, hass, "row")).toBe("Row: light.b");
  expect(partLabel({ type: "button", title: { text: "Hi" } }, hass)).toBe("Hi");
  expect(partLabel({ icon: "mdi:star" }, hass, "sub_button")).toBe("Sub-button");
  expect(partLabel({ type: "tangram", tangram: "x" }, hass)).toBe("Tangram x");
  expect(partLabel({ type: "ha_card", card: { type: "heading" } }, hass)).toBe("Card: heading");
});

it("edits only parts it knows; a nested tangram is YAML", () => {
  expect(typeOfPart({ icon: "x" }, "sub_button")).toBe("sub_button");
  expect(typeOfPart({ type: "button" })).toBe("button");
  expect(typeOfPart({ type: "tangram", tangram: "x" }, "sub_button")).toBeUndefined();
  expect(typeOfPart("x")).toBeUndefined();
});

it("a slot for cards takes anything that can stand in a section", () => {
  expect(acceptedTypes("sub_button")).toEqual(["sub_button"]);
  expect(acceptedTypes("card")).toContain("ha_card");
  expect(acceptedTypes(["row", "divider", "row"])).toEqual(["row", "divider"]);
  expect(acceptedTypes(["card", "divider"])).toContain("stack");
  expect(acceptedTypes(["card", "divider"])).toContain("divider");
  expect(impliedType("row")).toBe("row");
  expect(impliedType(["row"])).toBe("row");
  // A divider is nothing but its type, so it is always written; the rest can leave theirs out.
  expect(impliedType(["row", "divider"])).toBe("row");
  expect(impliedType(["row", "badge"])).toBeUndefined();
  expect(impliedType("divider")).toBe("divider");
  expect(impliedType("card")).toBeUndefined();
});
