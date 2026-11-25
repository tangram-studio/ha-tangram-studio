import { describe, expect, it } from "vitest";
import type { Condition } from "../schema/conditions";
import { conditionSchema } from "../schema/conditions";
import { holds } from "./conditions";
import type { Hass } from "./types";

const entity = (id: string, state: string, attributes = {}) => ({
  entity_id: id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const hass = {
  states: {
    "switch.lock": entity("switch.lock", "on"),
    "sensor.t": entity("sensor.t", "21.5", { level: 80 }),
    "sensor.limit": entity("sensor.limit", "20"),
    "sensor.gone": entity("sensor.gone", "unavailable"),
    "sensor.blank": entity("sensor.blank", ""),
  },
  user: { id: "u1" },
} as unknown as Hass;

const check = (condition: unknown, template?: unknown): boolean =>
  holds(conditionSchema.parse(condition) as Condition, {
    hass,
    entity: "switch.lock",
    template: () => template,
    screen: (query) => query === "(min-width: 1px)",
  });

describe("conditions", () => {
  it.each([
    [{ condition: "state", state: "on" }, true],
    [{ condition: "state", state: ["off", "on"] }, true],
    [{ condition: "state", state_not: "on" }, false],
    [{ condition: "state", entity: "sensor.gone", state: "unavailable" }, true],
    [{ condition: "state", entity: "sensor.no", state: "unavailable" }, true],
    [{ condition: "state", entity: "sensor.t", attribute: "level", state: "80" }, true],
    [{ condition: "numeric_state", entity: "sensor.t", above: 21 }, true],
    [{ condition: "numeric_state", entity: "sensor.t", above: 21.5 }, false],
    [{ condition: "numeric_state", entity: "sensor.t", above: "sensor.limit" }, true],
    [{ condition: "numeric_state", entity: "sensor.gone", below: 5 }, false],
    // An empty state is no number, and above all not zero.
    [{ condition: "numeric_state", entity: "sensor.blank", below: 5 }, false],
    [{ condition: "available", entity: "sensor.gone" }, false],
    [{ condition: "available", entity: "sensor.no" }, false],
    [{ condition: "available" }, true],
    [{ condition: "user", users: ["u1"] }, true],
    [{ condition: "user", users: ["u2"] }, false],
    [{ condition: "screen", media_query: "(min-width: 1px)" }, true],
    [{ condition: "not", conditions: [{ condition: "state", state: "off" }] }, true],
    [
      {
        condition: "or",
        conditions: [
          { condition: "state", state: "off" },
          { condition: "user", users: ["u1"] },
        ],
      },
      true,
    ],
  ])("%j is %s", (condition, expected) => expect(check(condition)).toBe(expected));

  it("reads a template's truth, and takes one that is not known yet as false", () => {
    const condition = { condition: "template", template: "x" };
    expect(check(condition, true)).toBe(true);
    expect(check(condition, "on")).toBe(true);
    expect(check(condition, "False")).toBe(false);
    expect(check(condition)).toBe(false);
  });

  it.each([
    { condition: "state" },
    { condition: "numeric_state", entity: "sensor.t" },
    { condition: "stat", state: "on" },
    { condition: "state", state: "on", entty: "a.b" },
  ])("rejects %j", (condition) => expect(conditionSchema.safeParse(condition).success).toBe(false));
});
