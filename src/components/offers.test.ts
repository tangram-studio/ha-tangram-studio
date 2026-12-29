import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { availability, isActive } from "../ha/types";
import { neverOffers, offersNothing } from "./offers";

const hass = (states: Record<string, [string, Record<string, unknown>?]>) =>
  ({
    states: Object.fromEntries(
      Object.entries(states).map(([id, [state, attributes = {}]]) => [
        id,
        { entity_id: id, state, attributes, last_changed: "", last_updated: "" },
      ]),
    ),
    formatEntityState: (_: unknown, v: string) => v,
    formatEntityAttributeValue: (_: unknown, __: string, v: string) => v,
  }) as unknown as Hass;

describe("a sub-button with nothing to offer", () => {
  const presets = { entity: "fan.a", menu: { list: "preset_modes" } };
  it("goes when the menu would be empty", () => {
    expect(offersNothing(hass({ "fan.a": ["on", { preset_modes: ["auto"] }] }), presets)).toBe(
      false,
    );
    expect(offersNothing(hass({ "fan.a": ["on", {}] }), presets)).toBe(true);
  });
  it("goes when the entity cannot do its slider", () => {
    const colour = { entity: "light.a", slider: { control: "hue" as const } };
    const white = hass({ "light.a": ["on", { supported_color_modes: ["color_temp"] }] });
    const rgb = hass({ "light.a": ["off", { supported_color_modes: ["hs"] }] });
    expect(offersNothing(white, colour)).toBe(true);
    expect(offersNothing(rgb, colour)).toBe(false);
  });
  it("stays while offline or missing, and when it does anything else", () => {
    const offline = hass({ "fan.a": ["unavailable", { preset_modes: ["auto"] }] });
    expect(offersNothing(offline, presets)).toBe(false);
    expect(offersNothing(hass({}), presets)).toBe(false);
    expect(offersNothing(hass({ "fan.a": ["on"] }), { entity: "fan.a", icon: "mdi:fan" })).toBe(
      false,
    );
    expect(offersNothing(hass({ "fan.a": ["on"] }), { ...presets, menu: { enabled: false } })).toBe(
      false,
    );
  });
});

describe("a menu of a list the entity never has", () => {
  const presets = { entity: "climate.a", menu: { list: "preset_modes" } };
  it("goes, offline too, and takes no room", () => {
    for (const state of ["heat", "unavailable"])
      expect(neverOffers(hass({ "climate.a": [state, {}] }), presets)).toBe(true);
    expect(offersNothing(hass({ "climate.a": ["unavailable", {}] }), presets)).toBe(true);
  });
  it("stays while the list may be there", () => {
    expect(neverOffers(hass({}), presets)).toBe(false);
    const some = hass({ "climate.a": ["heat", { preset_modes: ["eco"] }] });
    expect(neverOffers(some, presets)).toBe(false);
    expect(neverOffers(hass({ "climate.a": ["heat"] }), { entity: "climate.a" })).toBe(false);
  });
});

describe("availability", () => {
  it("takes unknown as never used for things whose state is when they were used", () => {
    const h = hass({ "button.a": ["unknown"], "scene.a": ["unknown"], "sensor.a": ["unknown"] });
    expect(availability(h, "button.a")).toBe("ok");
    expect(availability(h, "scene.a")).toBe("ok");
    expect(availability(h, "sensor.a")).toBe("unknown");
  });
});

it("counts a running script as on, as Home Assistant colours it", () => {
  const h = hass({ "script.a": ["on"], "script.b": ["off"], "scene.a": ["2026-01-01"] });
  expect(isActive(h.states["script.a"])).toBe(true);
  expect(isActive(h.states["script.b"])).toBe(false);
  expect(isActive(h.states["scene.a"])).toBe(false);
});
