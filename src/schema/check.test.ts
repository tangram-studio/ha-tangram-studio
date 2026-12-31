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
