import { expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { acceptedTypes, impliedType } from "../schema/tangram";
import { kindsInWords, partRow, severalOf, typeOfPart } from "./parts-model";

const hass = {
  states: { "light.a": { attributes: { friendly_name: "Lamp" } } },
} as unknown as Hass;

it("shows a part by its name, and by what tells it from others", () => {
  const row = (item: unknown, implied?: string) => {
    const { title, about } = partRow(item, hass, implied);
    return about ? `${title} / ${about}` : title;
  };
  expect(row({ name: "Kettle", entity: "light.a" }, "sub_button")).toBe("Kettle / light.a");
  expect(row({ entity: "light.a" }, "sub_button")).toBe("Lamp / light.a");
  expect(row({ entity: "light.b" }, "row")).toBe("light.b");
  expect(row({ type: "button", title: { text: "Hi" } })).toBe("Hi / Button");
  expect(row({ icon: "mdi:fan-speed-1" }, "sub_button")).toBe("Fan speed 1");
  expect(row({ type: "shape", shape: "ring", entity: "light.a" })).toBe("Ring / Shape · light.a");
  expect(row({ type: "divider" }, "sub_button")).toBe("Divider");
  expect(row({}, "sub_button")).toBe("Sub-button");
  expect(row({ type: "tangram", tangram: "x", params: { entity: "light.a" } })).toBe(
    "x / Tangram · Lamp",
  );
  expect(row({ type: "tangram", tangram: "" })).toBe("Pick a tangram / Tangram");
  expect(row({ type: "ha_card", card: { type: "heading" } })).toBe("heading / Other card");
  expect(partRow({ icon: "mdi:star" }, hass, "sub_button").icon).toBe("mdi:star");
});

it("says what a list takes in words", () => {
  expect(kindsInWords("row")).toBe("row");
  expect(kindsInWords(["sub_button", "divider"])).toBe("sub-button or divider");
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

it("has words for several entities of a domain", () => {
  expect(["switch", "media_player", "person", "climate"].map(severalOf)).toEqual([
    "switches",
    "media players",
    "people",
    "thermostats",
  ]);
});
