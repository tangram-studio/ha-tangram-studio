import { describe, expect, it } from "vitest";
import type { Hass } from "./types";
import { concerns, watchedBy } from "./watch";

const hass = (states: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ states, language: "en", user: { id: "u" }, ...extra }) as unknown as Hass;

describe("watchedBy", () => {
  it("names every entity in a configuration, its parts' too", () => {
    const watched = watchedBy({
      type: "button",
      entity: "light.a",
      visibility: [{ condition: "state", entity: "sensor.b", state: "on" }],
      sub_buttons: [
        {
          entity: "fan.c",
          tap_action: { action: "perform-action", target: { entity_id: "switch.d" } },
        },
      ],
      when: [{ if: { condition: "available" }, set: { entity: "light.e" } }],
      icon: { map: { on: "mdi:a" }, entity: "binary_sensor.f" },
      title: { attribute: "x", entity: "sensor.g" },
    });
    expect(watched).not.toBe("all");
    expect([...(watched as Set<string>)].sort()).toEqual(
      ["binary_sensor.f", "fan.c", "light.a", "light.e", "sensor.b", "sensor.g", "switch.d"].sort(),
    );
  });

  it("reads everything when it cannot tell", () => {
    expect(watchedBy({ type: "button", entity: { template: "{{ x }}" } })).toBe("all");
    expect(watchedBy({ type: "section", cards: [{ type: "ha_card", card: { type: "x" } }] })).toBe(
      "all",
    );
    expect(watchedBy({ type: "button", entity: "light.a", features: [{ type: "toggle" }] })).toBe(
      "all",
    );
    expect(watchedBy(undefined)).toBe("all");
  });

  it("a template elsewhere is followed by its own subscription", () => {
    expect(watchedBy({ type: "button", entity: "light.a", name: { template: "{{ 1 }}" } })).toEqual(
      new Set(["light.a"]),
    );
  });
});

describe("concerns", () => {
  const a = { state: "on" };
  const b = { state: "off" };
  it("only the entities it reads, and what every part reads", () => {
    const before = hass({ "light.a": a, "light.b": a });
    const watched = new Set(["light.a"]);
    expect(
      concerns(
        before,
        { ...before, states: { "light.a": a, "light.b": b } } as unknown as Hass,
        watched,
      ),
    ).toBe(false);
    expect(
      concerns(
        before,
        { ...before, states: { "light.a": b, "light.b": a } } as unknown as Hass,
        watched,
      ),
    ).toBe(true);
    expect(concerns(before, { ...before, language: "nl" } as unknown as Hass, watched)).toBe(true);
    expect(
      concerns(before, { ...before, user: { id: "v" } } as unknown as unknown as Hass, watched),
    ).toBe(true);
    // An entity that appears or goes.
    expect(concerns(hass({}), hass({ "light.a": a }), watched)).toBe(true);
    expect(concerns(before, { ...before, states: {} } as unknown as Hass, "all")).toBe(true);
  });
});
