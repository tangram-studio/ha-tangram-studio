import { describe, expect, it } from "vitest";
import type { Hass, HassEntity } from "../ha/types";
import type { Tangrams } from "../tangram/resolve";
import {
  comeAndGo,
  formatters,
  homeOf,
  howTo,
  namedIconPath,
  needsHomeAssistant,
  shownFor,
  stateIconPath,
  type Snapshot,
} from "./model";

const entity = (entity_id: string, state: string, attributes = {}): HassEntity => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});

const ha: Snapshot = {
  config: {},
  light: {},
  styles: {},
  entities: {},
  paths: { p0: "M0", p1: "M1", p2: "M2" },
  named: { "mdi:star": "p2" },
  icons: { "light.lamp|on": "p0", "light.lamp|off": "p1" },
  texts: { "light.lamp|on": "On", "light.lamp|off": "Off" },
  numbers: { "cover|current_position": "{}%", "climate|temperature": "{} °C" },
  words: { "fan|preset_mode|auto": "Automatic" },
};

describe("icons", () => {
  it("are the entity's own for its state, or another of its domain's", () => {
    expect(stateIconPath(ha, entity("light.lamp", "off"))).toBe("M1");
    expect(stateIconPath(ha, entity("light.desk", "on"))).toBe("M0");
    expect(stateIconPath(ha, entity("switch.kettle", "on"))).toBeUndefined();
    // A state it was never captured in, such as a mode a press set: its own icon, not none.
    expect(stateIconPath(ha, entity("light.lamp", "flashing"))).toBe("M0");
    expect(namedIconPath(ha, "mdi:star")).toBe("M2");
    expect(namedIconPath(ha, "mdi:nothing")).toBeUndefined();
    expect(namedIconPath(ha, undefined)).toBeUndefined();
  });
});

describe("formatters", () => {
  const { formatState, formatAttribute } = formatters(ha);

  it("show a state as Home Assistant did, as its domain does, as a number, or readably", () => {
    expect(formatState(entity("light.lamp", "on"))).toBe("On");
    expect(formatState(entity("light.desk", "off"))).toBe("Off");
    expect(formatState(entity("light.lamp", "on"), "off")).toBe("Off");
    expect(formatState(entity("sensor.t", "19.25", { unit_of_measurement: "°C" }))).toBe(
      "19.25 °C",
    );
    expect(formatState(entity("sensor.n", "1234.5678"))).toBe("1,234.57");
    expect(formatState(entity("vacuum.v", "returning_home"))).toBe("Returning home");
  });

  it("show an attribute by its unit, brightness as a percentage, and words translated", () => {
    expect(
      formatAttribute(entity("cover.c", "open", { current_position: 50 }), "current_position"),
    ).toBe("50%");
    expect(formatAttribute(entity("climate.c", "heat"), "temperature", 21.5)).toBe("21.5 °C");
    expect(formatAttribute(entity("light.l", "on", { brightness: 100 }), "brightness")).toBe("39%");
    expect(formatAttribute(entity("fan.f", "on"), "preset_mode", "auto")).toBe("Automatic");
    expect(formatAttribute(entity("fan.f", "on"), "preset_mode", "sleep_well")).toBe("Sleep well");
    expect(formatAttribute(entity("x.y", "on", { list: ["a", "b"] }), "list")).toBe("a, b");
    expect(formatAttribute(entity("x.y", "on"), "nothing")).toBe("");
  });
});

describe("needsHomeAssistant", () => {
  it("is false for what the site clones: a tile, the brightness bar and the area controls", () => {
    const tile = { type: "tile", entity: "light.lamp", features: [{ type: "light-brightness" }] };
    expect(needsHomeAssistant({ type: "ha_card", card: tile })).toBe(false);
    expect(
      needsHomeAssistant({
        type: "button",
        area: "kitchen",
        features: [{ type: "area-controls" }],
      }),
    ).toBe(false);
    // An option the clones do not follow is drawn by Home Assistant.
    expect(needsHomeAssistant({ type: "ha_card", card: { ...tile, vertical: true } })).toBe(true);
    expect(
      needsHomeAssistant({
        type: "button",
        features: [{ type: "area-controls", controls: ["light"] }],
      }),
    ).toBe(true);
  });

  it("is true for templates, Home Assistant's cards, and card features, anywhere inside", () => {
    expect(needsHomeAssistant({ type: "button", entity: "light.lamp" })).toBe(false);
    expect(needsHomeAssistant({ type: "button", subtitle: { template: "{{ 1 }}" } })).toBe(true);
    expect(needsHomeAssistant({ type: "button", name: "{% if x %}" })).toBe(true);
    expect(needsHomeAssistant({ type: "section", cards: [{ type: "ha_card", card: {} }] })).toBe(
      true,
    );
    expect(needsHomeAssistant({ type: "ha_card", card: { type: "entities", entities: [] } })).toBe(
      true,
    );
    expect(needsHomeAssistant({ type: "button", features: [{ type: "fan-speed" }] })).toBe(true);
    expect(needsHomeAssistant({ type: "button", features: [] })).toBe(false);
    expect(needsHomeAssistant(["plain", 3, null])).toBe(false);
    expect(
      needsHomeAssistant({ type: "picture", entity: "camera.door", camera_view: "live" }),
    ).toBe(true);
    expect(needsHomeAssistant({ type: "picture", entity: "media_player.tv" })).toBe(false);
    expect(needsHomeAssistant({ type: "picture", image: "/local/a.png" })).toBe(false);
    expect(
      needsHomeAssistant({ type: "stack", parts: [{ type: "graph", entity: "sensor.t" }] }),
    ).toBe(false);
  });
});

describe("shownFor", () => {
  const tangrams = {
    lamp: {
      file: "lamp.yaml",
      definition: {
        tangram: "lamp",
        level: "card",
        params: { light: { type: "entity", domain: "light", required: true } },
        render: { type: "button", entity: { $param: "light" } },
        variants: {
          Off: {
            params: { light: "light.made_up" },
            states: { "light.made_up": { state: "off" } },
          },
          Gone: { params: { light: "light.made_up" }, states: { "light.made_up": "missing" } },
        },
      },
    },
  } as unknown as Tangrams;
  const states = { "sun.sun": entity("sun.sun", "above_horizon") };

  it("gives the variant's parameters, with every entity made up", () => {
    const shown = shownFor(tangrams, "lamp", "Off", states)!;
    expect(shown.instance).toMatchObject({ tangram: "lamp", params: { light: "light.made_up" } });
    expect(shown.mocks).toEqual({ "sun.sun": {}, "light.made_up": { state: "off" } });
  });

  it("takes a preset by its name, and without a variant fills in what is required", () => {
    expect(shownFor(tangrams, "lamp", "Gone", states)!.mocks["light.made_up"]).toEqual({
      missing: true,
    });
    const first = shownFor(tangrams, "lamp", null, { "light.real": entity("light.real", "on") })!;
    expect(first.instance).toMatchObject({ params: { light: "light.real" } });
  });

  it("is undefined for a tangram or variant that is not there", () => {
    expect(shownFor(tangrams, "nothing", null, states)).toBeUndefined();
    expect(shownFor(tangrams, "lamp", "Nothing", states)).toBeUndefined();
  });
});

describe("howTo", () => {
  const lamp = (mode: string) => ({
    ...entity("light.lamp", "on"),
    attributes: { supported_color_modes: [mode] },
  });
  const states = {
    "light.lamp": lamp("brightness"),
    "lock.door": entity("lock.door", "locked"),
    "input_boolean.guard": entity("input_boolean.guard", "on"),
    "light.gone": entity("light.gone", "unavailable"),
  };

  it("says a card's gestures in order, and a hold only where one is set", () => {
    expect(
      howTo(
        {
          type: "button",
          entity: "light.lamp",
          slider: { activation: "swipe" },
          tap_action: { action: "toggle" },
          icon_tap_action: { action: "more-info" },
        },
        states,
      ),
    ).toBe("Tap: switch on or off · Swipe sideways: brightness · Tap the icon: details");
    // A tap slider takes every press.
    const slider = { activation: "tap" };
    expect(howTo({ type: "button", entity: "light.lamp", slider }, states)).toBe(
      "Press or drag: brightness",
    );
    // A button's starts on a swipe, a sub-button's on a press.
    expect(howTo({ type: "button", entity: "light.lamp", slider: {} }, states)).toContain(
      "Swipe sideways: brightness",
    );
    // A light that only turns on and off has nothing to slide.
    const plain = { "light.lamp": lamp("onoff") };
    expect(howTo({ type: "button", entity: "light.lamp", slider: {} }, plain)).not.toContain(
      "Swipe",
    );
    expect(howTo({ type: "button", entity: "lock.door" }, states)).toBe("Tap: details");
  });

  it("follows the when rules as the states are now", () => {
    const guarded = {
      type: "button",
      entity: "light.lamp",
      tap_action: { action: "toggle" },
      when: [
        {
          if: { condition: "state", entity: "input_boolean.guard", state: "on" },
          set: { tap_action: { action: "none" }, double_tap_action: { action: "toggle" } },
        },
      ],
    };
    expect(howTo(guarded, states)).toBe("Double-tap: switch on or off");
    const off = { ...states, "input_boolean.guard": entity("input_boolean.guard", "off") };
    expect(howTo(guarded, off)).toBe("Tap: switch on or off");
    expect(howTo({ type: "button", entity: "light.lamp", disabled: true }, states)).toMatch(
      /^Disabled/,
    );
  });

  it("names a toggle by its domain, and leaves out what does nothing to an absent entity", () => {
    expect(
      howTo({ type: "button", entity: "lock.door", tap_action: { action: "toggle" } }, states),
    ).toBe("Tap: lock or unlock");
    expect(
      howTo(
        { type: "button", entity: "light.gone", slider: {}, tap_action: { action: "toggle" } },
        states,
      ),
    ).toBe("Unavailable: pressing changes nothing.");
  });

  it("gathers what the parts do, gesture by gesture", () => {
    expect(
      howTo(
        {
          type: "section",
          cards: [
            { type: "button", entity: "light.lamp", tap_action: { action: "toggle" } },
            { type: "button", entity: "lock.door", tap_action: { action: "navigate" } },
            { type: "button", entity: "light.lamp", tap_action: { action: "toggle" } },
          ],
        },
        states,
      ),
    ).toBe("Tap the buttons: switch on or off, go to another view");
    expect(
      howTo(
        {
          type: "list",
          rows: [{ type: "row", entity: "lock.door", hold_action: { action: "toggle" } }],
        },
        states,
      ),
    ).toBe("Tap the rows: details · Hold the rows: lock or unlock");
    // On its own, a slider is pressed as one in a button.
    expect(howTo({ type: "slider", entity: "light.lamp" }, states)).toBe(
      "Press or drag: brightness",
    );
    expect(
      howTo(
        {
          type: "button",
          entity: "lock.door",
          tap_action: { action: "more-info" },
          sub_buttons: [
            {
              type: "sub_button",
              entity: "lock.door",
              tap_action: { action: "perform-action", perform_action: "lock.unlock" },
            },
          ],
        },
        states,
      ),
    ).toBe("Tap: details · Tap its small buttons: unlock");
  });
});

describe("how to use what the site clones of Home Assistant's", () => {
  const states = {
    "light.lamp": entity("light.lamp", "on", { brightness: 128 }),
    "light.gone": entity("light.gone", "unavailable"),
  };
  const tile = (light: string) => ({
    type: "ha_card",
    card: { type: "tile", entity: light, features: [{ type: "light-brightness" }] },
  });

  it("says what a tile and its brightness bar do", () => {
    expect(howTo(tile("light.lamp"), states)).toBe(
      "Tap: details · Press or drag: brightness · Tap the icon: switch on or off",
    );
    expect(howTo(tile("light.gone"), states)).toBe("Tap: details");
  });

  it("says what the area controls do", () => {
    expect(
      howTo(
        {
          type: "button",
          area: "kitchen",
          tap_action: { action: "none" },
          features: [{ type: "area-controls" }],
        },
        states,
      ),
    ).toBe("Tap its controls: all the area's lights, fans or covers at once");
  });
});

describe("comeAndGo", () => {
  const hass = {
    states: {
      "light.a": entity("light.a", "on"),
      "light.b": entity("light.b", "off"),
      "switch.c": entity("switch.c", "on"),
      "sensor.d": entity("sensor.d", "on"),
    },
  } as unknown as Hass;
  const ids = (filter: object) =>
    comeAndGo({ type: "group", cards: [{ $each: { filter }, render: {} }] }, hass).map(
      (one) => one.entity_id,
    );

  it("are what a filter by state shows in one state only, now or not", () => {
    expect(ids({ domain: "light", state: "on" })).toEqual(["light.a", "light.b"]);
    expect(ids({ domain: "light", state: "on", exclude: "light.a" })).toEqual(["light.b"]);
    expect(ids({ domain: ["light", "sensor"], state: "off" })).toEqual(["light.a", "light.b"]);
  });

  it("are none where a press makes nothing go", () => {
    expect(ids({ domain: "light" })).toEqual([]);
    expect(ids({ domain: "light", state: ["on", "off"] })).toEqual([]);
    expect(ids({ domain: "light", state: "unavailable" })).toEqual([]);
    expect(comeAndGo({ type: "button", entity: "light.a" }, hass)).toEqual([]);
  });
});

describe("the address of a Home Assistant", () => {
  it("is read as someone types it, without what is after the host", () => {
    expect(homeOf(" homeassistant.local:8123 ")).toBe("http://homeassistant.local:8123");
    expect(homeOf("https://ha.example.org/lovelace/0?a=b")).toBe("https://ha.example.org");
  });
  it("is none where it is no web address", () => {
    for (const typed of ["", "  ", "javascript://alert(1)", "http://"])
      expect(homeOf(typed)).toBeUndefined();
  });
});
