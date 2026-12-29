import { describe, expect, it } from "vitest";
import type { Hass } from "./types";
import { concerns, filtersIn, watchedBy } from "./watch";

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
    // The language's texts arrived: a state may read otherwise now.
    const texts = { ...before, formatEntityState: () => "On" } as unknown as Hass;
    expect(concerns(before, texts, watched)).toBe(true);
    expect(
      concerns(before, { ...before, user: { id: "v" } } as unknown as unknown as Hass, watched),
    ).toBe(true);
    // An entity that appears or goes.
    expect(concerns(hass({}), hass({ "light.a": a }), watched)).toBe(true);
    expect(concerns(before, { ...before, states: {} } as unknown as Hass, "all")).toBe(true);
  });
});

describe("a list with a filter", () => {
  const light = (id: string, state: string) => ({ entity_id: id, state, attributes: {} });
  const config = {
    type: "stack",
    parts: [
      { type: "list", rows: [{ $each: { filter: { domain: "light", state: "on" } }, render: {} }] },
    ],
  };
  const changes = (from: Record<string, unknown>, to: Record<string, unknown>) => {
    const before = hass(from);
    const after = { ...before, states: to } as unknown as Hass;
    return concerns(before, after, watchedBy(config), filtersIn(config));
  };
  const on = light("light.a", "on");
  const off = light("light.a", "off");
  it("redraws, in its parents too, when an entity that fits changes, comes or goes", () => {
    expect(changes({ "light.a": off }, { "light.a": on })).toBe(true);
    expect(changes({ "light.a": on }, { "light.a": off })).toBe(true);
    expect(changes({ "light.a": on }, { "light.a": { ...on } })).toBe(true);
    expect(changes({}, { "light.a": on })).toBe(true);
    expect(changes({ "light.a": on }, {})).toBe(true);
  });
  it("and not for any other", () => {
    expect(changes({ "light.a": off }, { "light.a": { ...off } })).toBe(false);
    expect(
      changes(
        { "light.a": on, "fan.b": light("fan.b", "off") },
        { "light.a": on, "fan.b": light("fan.b", "on") },
      ),
    ).toBe(false);
  });
});

describe("what is counted", () => {
  const filter = { domain: "light", state: "on" };
  it("is watched in texts, conditions and areas", () => {
    expect(filtersIn({ type: "badge", title: { count: filter } })).toEqual([filter]);
    expect(filtersIn({ type: "badge", title: [{ combine: filter }] })).toEqual([filter]);
    expect(
      filtersIn({ type: "badge", visibility: [{ condition: "count", filter, above: 2 }] }),
    ).toEqual([filter]);
    expect(
      filtersIn({ type: "group", cards: [{ $each: { areas: { with: filter } }, render: {} }] }),
    ).toEqual([filter]);
  });
  it("as an area's temperature: any sensor of one, which its settings may name", () => {
    expect(filtersIn({ type: "badge", title: { temperature: "kitchen" } })).toEqual([
      { domain: "sensor", device_class: "temperature" },
      { domain: "climate", area: "kitchen" },
    ]);
  });
  it("by an area that a repeat finds: in any area, out here", () => {
    const area = "area.tangram_studio_found_0";
    const inside = { type: "button", title: { count: { ...filter, area } } };
    expect(filtersIn({ cards: [{ $each: { areas: {} }, render: inside }] })).toEqual([filter]);
  });
});
