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
