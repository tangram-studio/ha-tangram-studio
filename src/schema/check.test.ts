import { expect, test } from "vitest";
import { checkComponent } from "./check";

const said = (config: Record<string, unknown>) => checkComponent(config).join("\n");

test("says how a text is written where a word stands alone", () => {
  expect(said({ type: "button", title: "Hello there" })).toContain("{ text: Hello there }");
});

test("says how a template is written, and leaves alone those that Home Assistant reads", () => {
  expect(said({ type: "button", name: "{{ states('sun.sun') }}" })).toContain("{ template:");
  const action = {
    action: "perform-action",
    perform_action: "light.turn_on",
    data: { a: "{{ 1 }}" },
  };
  expect(said({ type: "button", tap_action: action })).toBe("");
});

test("says that a list holds rows, where a button is put in one", () => {
  expect(said({ type: "list", rows: [{ type: "button" }] })).toContain("put a button in a stack");
});

test("lets a part's conditions move it, but not to or from the band of a picture", () => {
  const on = (place: unknown, to: unknown, type = "canvas") =>
    said({
      type,
      elements: [
        {
          type: "icon",
          icon: "mdi:fan",
          place,
          when: [{ if: { condition: "state", entity: "fan.a", state: "on" }, set: { place: to } }],
        },
      ],
    });
  expect(on("left", { at: "right", x: { map: { on: 4 } } })).toBe("");
  expect(on("left", "tops")).toContain("elements.0.when.0.set.place: is top_left");
  expect(on("left", "band", "picture")).toContain("cannot move to the band");
  expect(on("band", "left", "picture")).toContain("in the band stays there");
  const map = { type: "icon", icon: "mdi:fan", place: { map: { on: "tops" } } };
  expect(said({ type: "canvas", elements: [map] })).toContain("elements.0.place: is top_left");
  // A part that is nowhere has no place to change.
  const when = [
    { if: { condition: "state", entity: "fan.a", state: "on" }, set: { place: "left" } },
  ];
  expect(said({ type: "stack", parts: [{ type: "icon", icon: "mdi:fan", when }] })).not.toBe("");
});

test("takes a picture's shape as a number, and says when YAML made one of 16:9", () => {
  const shape = (aspect_ratio: unknown) => said({ type: "picture", image: "/a.jpg", aspect_ratio });
  expect(shape(1.5)).toBe("");
  // YAML 1.1 reads 16:9 as minutes and seconds.
  expect(shape(969)).toContain('"16:9"');
});

test("says how a condition is written", () => {
  const when = [{ if: "light.desk", set: { name: "On" } }];
  expect(said({ type: "button", when })).toContain("condition: state");
});

test("names the way to a card of Home Assistant's in a group", () => {
  expect(said({ type: "group", cards: [{ type: "weather-forecast" }] })).toContain("ha_card");
});

test("takes another card among small buttons and rows, and says how one is written", () => {
  const card = { type: "ha_card", card: { type: "custom:mini-graph-card" } };
  const icon = { icon: "mdi:fan" };
  expect(
    said({ type: "button", sub_buttons: [icon, card], bottom: [{ ...card, width: 90 }] }),
  ).toBe("");
  expect(said({ type: "row", entity: "light.a", sub_buttons: [card] })).toBe("");
  expect(said({ type: "heading", sub_buttons: [card] })).toBe("");
  expect(said({ type: "list", rows: [{ entity: "light.a" }, card] })).toBe("");
  expect(said({ type: "badges", badges: [card] })).not.toBe("");
  expect(said({ type: "button", bottom: [{ type: "custom:mini-graph-card" }] })).toContain(
    "ha_card",
  );
  // One that names no type is still a small button, or a row.
  expect(said({ type: "button", sub_buttons: [{ rows: [] }] })).toContain("rows");
});
