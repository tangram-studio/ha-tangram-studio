import { describe, expect, it } from "vitest";
import { isMap, mapValue } from "./maps";
import type { Hass } from "./types";

const hass = {
  states: {
    "sensor.washer": { entity_id: "sensor.washer", state: "error", attributes: { phase: "rinse" } },
    "switch.s": { entity_id: "switch.s", state: "on", attributes: {} },
  },
} as unknown as Hass;

describe("maps", () => {
  it("are told from other objects", () => {
    expect(isMap({ map: { a: 1 }, default: 2 })).toBe(true);
    expect(isMap({ map: { a: 1 }, other: 2 })).toBe(false);
    expect(isMap({ template: "x" })).toBe(false);
  });
  it("pick by state, attribute, or another entity", () => {
    const map = { map: { error: "red", pause: "amber" }, default: "green" };
    expect(mapValue(hass, map, "sensor.washer")).toBe("red");
    expect(mapValue(hass, { ...map, attribute: "phase" }, "sensor.washer")).toBe("green");
    expect(mapValue(hass, { map: { rinse: "blue" }, attribute: "phase" }, "sensor.washer")).toBe(
      "blue",
    );
    expect(mapValue(hass, { map: { on: "amber" }, entity: "switch.s" }, undefined)).toBe("amber");
  });
  it("read a missing entity as missing, and on as YAML's true", () => {
    expect(mapValue(hass, { map: { missing: "grey" } }, "light.gone")).toBe("grey");
    expect(mapValue(hass, { map: { true: "amber" } }, "switch.s")).toBe("amber");
    expect(mapValue(hass, { map: { off: "grey" } }, "switch.s")).toBeUndefined();
  });
});
