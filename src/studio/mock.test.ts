import { describe, expect, it, test, vi } from "vitest";
import { areaOf } from "../ha/entity-filter";
import type { Hass, HassEntity } from "../ha/types";
import {
  LONG_NAME,
  after,
  entitiesIn,
  interceptedActions,
  mockedHass,
  mockedHome,
  mockedStates,
  ownStates,
  played,
  preset,
  presetOf,
  shownPreset,
  statesOf,
  targetsOf,
  type MockAction,
} from "./mock";

const T = "2026-01-01T00:00:00.000Z";
const entity = (
  id: string,
  state: string,
  attributes: Record<string, unknown> = {},
): HassEntity => ({
  entity_id: id,
  state,
  attributes,
  last_changed: T,
  last_updated: T,
});
const states = {
  "light.desk": entity("light.desk", "on", { friendly_name: "Desk", brightness: 100 }),
  "sensor.power": entity("sensor.power", "12.5"),
  "sensor.mode": entity("sensor.mode", "eco"),
};
it("leaves a timer, a mower and a vacuum as the pressed button would", () => {
  const press = (id: string, state: string, service: string, attributes = {}) =>
    played(id, entity(id, state, attributes), id.split(".")[0]!, service).after;
  expect(press("lawn_mower.a", "docked", "start_mowing")).toEqual({ state: "mowing" });
  expect(press("vacuum.a", "cleaning", "return_to_base")).toEqual({ state: "returning" });
  expect(press("timer.a", "active", "cancel")).toEqual({ state: "idle" });
  const ends = (state: string) =>
    Date.parse(
      press("timer.a", state, "start", { duration: "0:10:00", remaining: "0:02:30" })?.attributes
        ?.finishes_at as string,
    ) - Date.now();
  expect(Math.round(ends("idle") / 1000)).toBe(600);
  expect(Math.round(ends("paused") / 1000)).toBe(150);
});

const hass = (call = vi.fn(() => Promise.resolve())): Hass =>
  ({ states, callService: call }) as unknown as Hass;

describe("presets", () => {
  it("are recognised again", () => {
    for (const kind of ["unavailable", "unknown", "missing", "long_name"] as const)
      expect(presetOf(preset(kind, states["light.desk"]), states["light.desk"])).toBe(kind);
    expect(presetOf(undefined, undefined)).toBe("real");
    expect(presetOf({ state: "off" }, undefined)).toBe("custom");
  });
  it("make a long value of the same kind", () => {
    expect(Number(preset("long_value", states["sensor.power"]).state)).not.toBeNaN();
    expect(Number(preset("long_value", states["sensor.mode"]).state)).toBeNaN();
  });
});

describe("mockedStates", () => {
  it("leaves the real map alone and lays mocks over it", () => {
    const out = mockedStates(states, { "light.desk": { state: "off" } }, "now");
    expect(out["light.desk"]).toMatchObject({ state: "off", last_changed: "now" });
    expect(out["light.desk"]!.attributes.brightness).toBe(100);
    expect(states["light.desk"].state).toBe("on");
  });
  it("keeps only what Home Assistant keeps for an unavailable entity", () => {
    const out = mockedStates(states, { "light.desk": { state: "unavailable" } });
    expect(out["light.desk"]!.attributes.brightness).toBeUndefined();
    const unknown = mockedStates(states, { "light.desk": { state: "unknown" } });
    expect(unknown["light.desk"]!.attributes.brightness).toBe(100);
  });
  it("removes missing ones and makes up unknown ones", () => {
    const out = mockedStates(states, {
      "light.desk": { missing: true },
      "switch.new": { state: "on" },
    });
    expect(out["light.desk"]).toBeUndefined();
    expect(out["switch.new"]).toMatchObject({ entity_id: "switch.new", state: "on" });
  });
  it("keeps the change time when the state is the same", () => {
    const out = mockedStates(states, {
      "light.desk": { attributes: { friendly_name: LONG_NAME } },
    });
    expect(out["light.desk"]!.last_changed).toBe(T);
  });
  it("is the same map without mocks", () => {
    expect(mockedStates(states, {})).toBe(states);
  });
});

describe("mockedHass", () => {
  it("records calls on mocked entities and passes the rest on", async () => {
    const call = vi.fn(() => Promise.resolve());
    const seen: unknown[] = [];
    const mocked = mockedHass(hass(call), { "light.desk": { state: "off" } }, (a) => seen.push(a));
    await mocked.callService("light", "turn_on", { entity_id: "light.desk", brightness: 50 });
    expect(call).not.toHaveBeenCalled();
    expect(seen).toEqual([
      {
        entity: "light.desk",
        text: "light.turn_on (brightness: 50)",
        after: { state: "on", attributes: { brightness: 50 } },
      },
    ]);
    await mocked.callService("light", "turn_on", { target: { entity_id: ["sensor.mode"] } });
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe("played", () => {
  it("covers the common services", () => {
    const cover = entity("cover.c", "closed");
    expect(played("cover.c", cover, "cover", "set_cover_position", { position: 40 }).after).toEqual(
      {
        state: "open",
        attributes: { current_position: 40 },
      },
    );
    expect(played("cover.c", cover, "homeassistant", "toggle").after).toEqual({ state: "open" });
    expect(played("lock.l", entity("lock.l", "locked"), "lock", "unlock").after).toEqual({
      state: "unlocked",
    });
    expect(
      played("climate.c", entity("climate.c", "heat"), "climate", "set_preset_mode", {
        preset_mode: "eco",
      }).after,
    ).toEqual({ attributes: { preset_mode: "eco" } });
    // A water heater's state is its mode; a climate's operation mode is only an attribute.
    const heater = entity("water_heater.w", "eco");
    expect(
      played("water_heater.w", heater, "water_heater", "set_operation_mode", {
        operation_mode: "off",
      }).after,
    ).toEqual({ state: "off", attributes: { operation_mode: "off" } });
    expect(
      played("fan.f", entity("fan.f", "on"), "fan", "set_operation_mode", { operation_mode: "x" })
        .after,
    ).toEqual({ attributes: { operation_mode: "x" } });
    expect(played("light.d", entity("light.d", "unavailable"), "light", "toggle").after).toBe(
      undefined,
    );
  });
  it("lays a change over a mock", () => {
    expect(after({ state: "on", attributes: { a: 1 } }, { attributes: { b: 2 } })).toEqual({
      state: "on",
      attributes: { a: 1, b: 2 },
    });
  });
});

describe("finding entities", () => {
  it("in a configuration", () => {
    expect(
      entitiesIn({
        entity: "light.desk",
        sub_buttons: [{ entity: "sensor.power" }, { entity: { $param: "x" } }],
        when: [{ if: { condition: "state", entity: "sensor.mode" } }],
        tap_action: { action: "perform-action", target: { entity_id: ["light.desk", "fan.f"] } },
      }),
    ).toEqual(["light.desk", "sensor.power", "sensor.mode", "fan.f"]);
  });
  it("in a service call", () => {
    expect(targetsOf({ entity_id: "a.b", target: { entity_id: ["c.d", 3] } })).toEqual([
      "a.b",
      "c.d",
    ]);
  });
});

test("a target given apart from the data is the target, and goes along to Home Assistant", async () => {
  const call = vi.fn(() => Promise.resolve());
  const seen: MockAction[] = [];
  const mocked = mockedHass(hass(call), { "light.desk": { state: "on" } }, (a) => seen.push(a));
  await mocked.callService("light", "turn_off", {}, { entity_id: "light.desk" });
  expect(seen).toMatchObject([{ entity: "light.desk", after: { state: "off" } }]);
  expect(call).not.toHaveBeenCalled();
  await mocked.callService("light", "turn_off", {}, { entity_id: "light.other" });
  expect(call).toHaveBeenCalledWith("light", "turn_off", {}, { entity_id: "light.other" });
});

describe("mockedHass in a demo", () => {
  it("keeps every call from Home Assistant, on a real entity or none", async () => {
    const call = vi.fn(() => Promise.resolve());
    const seen: unknown[] = [];
    const demo = mockedHass(hass(call), {}, (a) => seen.push(a), true);
    await demo.callService("light", "turn_off", { entity_id: "light.desk" });
    await demo.callService("script", "turn_on", {});
    expect(call).not.toHaveBeenCalled();
    expect(seen).toEqual([
      { entity: "light.desk", text: "light.turn_off", after: { state: "off" } },
      { entity: "", text: "would run script.turn_on" },
    ]);
  });
  it("is the real hass when live with nothing made up", () => {
    const real = hass();
    expect(mockedHass(real, {}, () => {}, false)).toBe(real);
  });
});

describe("interceptedActions in a demo", () => {
  const act = (action: Record<string, unknown>, entity = "sensor.mode") =>
    interceptedActions({ entity, tap_action: action }, "tap", {}, { states }, true)[0];
  it("takes actions on real entities too", () => {
    expect(act({ action: "toggle" }, "light.desk")).toMatchObject({
      entity: "light.desk",
      after: { state: "off" },
    });
    expect(act({ action: "more-info" })?.text).toMatch(/more-info/);
    expect(act({ action: "perform-action", perform_action: "script.wake" })).toEqual({
      entity: "",
      text: "would run script.wake",
    });
  });
  it("keeps the preview where it is, except for a pop-up in it", () => {
    expect(act({ action: "navigate", navigation_path: "/lovelace/1" })?.text).toBe(
      "would go to /lovelace/1",
    );
    expect(act({ action: "navigate", navigation_path: "#kitchen" })).toBeUndefined();
    expect(act({ action: "url", url_path: "https://example.com" })?.text).toMatch(/would open/);
    expect(act({ action: "assist" })?.text).toMatch(/Assist/);
    expect(act({ action: "none" })).toBeUndefined();
  });
});

describe("interceptedActions", () => {
  const mocks = { "light.desk": { state: "off" } };
  it("takes toggles and more-info on mocked entities only", () => {
    expect(
      interceptedActions({ entity: "light.desk", tap_action: { action: "toggle" } }, "tap", mocks, {
        states,
      })[0],
    ).toMatchObject({ entity: "light.desk", after: { state: "off" } });
    expect(interceptedActions({ entity: "light.desk" }, "tap", mocks, { states })[0]?.text).toMatch(
      /more-info/,
    );
    expect(
      interceptedActions({ entity: "sensor.mode" }, "tap", mocks, { states })[0],
    ).toBeUndefined();
    expect(
      interceptedActions(
        { entity: "light.desk", tap_action: { action: "navigate", navigation_path: "/x" } },
        "tap",
        mocks,
        { states },
      )[0],
    ).toBeUndefined();
  });
  it("takes actions that target a mocked entity", () => {
    expect(
      interceptedActions(
        {
          tap_action: {
            action: "perform-action",
            perform_action: "light.turn_off",
            target: { entity_id: "light.desk" },
          },
        },
        "tap",
        mocks,
        { states },
      )[0],
    ).toMatchObject({ entity: "light.desk", text: "light.turn_off", after: { state: "off" } });
  });
});

describe("long presets over made-up states", () => {
  it("keeps the lists of modes of a made-up entity that is unavailable", () => {
    const fan = { state: "on", attributes: { percentage: 66, preset_modes: ["auto", "sleep"] } };
    const off = preset("unavailable", undefined, fan);
    expect(off).toEqual({ state: "unavailable", attributes: { preset_modes: ["auto", "sleep"] } });
    expect(shownPreset(off, undefined)).toBe("unavailable");
  });

  it("keep what an entity only made up shows, and come off again", async () => {
    const { plain, shownPreset } = await import("./mock");
    const made = { state: "sunny", attributes: { forecast: [1] } };
    const long = preset("long_name", undefined, made);
    expect(long).toMatchObject({ state: "sunny", attributes: { forecast: [1] } });
    expect(shownPreset(long, undefined)).toBe("long_name");
    expect(presetOf(long, undefined)).toBe("custom");
    expect(plain(long)).toEqual(made);
    const value = preset("long_value", undefined, long);
    expect(value.attributes).toEqual({ forecast: [1] });
    expect(shownPreset(value, undefined)).toBe("long_value");
  });
});

describe("variant states", () => {
  it("go both ways, with presets by name", async () => {
    const { mocksOf, statesOf } = await import("./mock");
    const mocks = mocksOf(
      { "light.desk": "unavailable", "sensor.mode": { state: "boost" } },
      states,
    );
    expect(mocks).toEqual({
      "light.desk": { state: "unavailable" },
      "sensor.mode": { state: "boost" },
    });
    expect(statesOf(mocks, states)).toEqual({
      "light.desk": "unavailable",
      "sensor.mode": { state: "boost" },
    });
  });
});

describe("templatesOnMocks", () => {
  it("names made-up entities that templates read, by id or as the part's own entity", async () => {
    const { templatesOnMocks } = await import("./mock");
    const mocks = { "light.a": { state: "on" }, "sensor.b": { state: "1" }, "switch.c": {} };
    const config = {
      type: "button",
      entity: "light.a",
      subtitle: { template: "{{ states(entity) }}" },
      visibility: [{ condition: "template", template: "{{ is_state('sensor.b', '1') }}" }],
      sub_buttons: [{ entity: "switch.c", name: "plain" }],
    };
    expect(templatesOnMocks(config, mocks)).toEqual(["light.a", "sensor.b"]);
    expect(templatesOnMocks(config, {})).toEqual([]);
    expect(templatesOnMocks({ entity: "light.a", name: "x" }, mocks)).toEqual([]);
  });

  it("names made-up entities that Home Assistant's conditions read", async () => {
    const { templatesOnMocks } = await import("./mock");
    const mocks = { "light.a": { state: "on" }, "sensor.b": { state: "1" }, "switch.c": {} };
    const named = (visibility: unknown[]) =>
      templatesOnMocks({ type: "button", entity: "light.a", visibility }, mocks);
    expect(named([{ condition: "state", entity_id: "switch.c", state: "on", for: 5 }])).toEqual([
      "switch.c",
    ]);
    // About the part's own entity, made up here.
    expect(named([{ condition: "state", state: "on", for: 5 }])).toEqual(["light.a"]);
    expect(named([{ condition: "template", value_template: "{{ states('sensor.b') }}" }])).toEqual([
      "sensor.b",
    ]);
    // Checked here, with the made-up states.
    expect(named([{ condition: "state", entity: "switch.c", state: "on" }])).toEqual([]);
  });
});

describe("last_changed in a made-up state", () => {
  it("is how long ago, or a time", async () => {
    const { mockedStates, timeOf } = await import("./mock");
    const now = "2026-11-28T12:00:00.000Z";
    expect(timeOf("15m", now)).toBe("2026-11-28T11:45:00.000Z");
    expect(timeOf("2h", now)).toBe("2026-11-28T10:00:00.000Z");
    expect(timeOf("2026-11-01T08:00:00Z", now)).toBe("2026-11-01T08:00:00.000Z");
    expect(timeOf("soon", now)).toBeUndefined();
    expect(timeOf("10", now)).toBeUndefined();
    const states = mockedStates({}, { "sensor.a": { state: "1", last_changed: "3d" } }, now);
    expect(states["sensor.a"]!.last_changed).toBe("2026-11-25T12:00:00.000Z");
    expect(mockedStates({}, { "sensor.b": { state: "1" } }, now)["sensor.b"]!.last_changed).toBe(
      now,
    );
  });
});

it("arms and disarms a made-up alarm panel, and never shows the code", () => {
  const panel = {
    entity_id: "alarm_control_panel.a",
    state: "disarmed",
    attributes: {},
    last_changed: "",
    last_updated: "",
  };
  const armed = played(panel.entity_id, panel, "alarm_control_panel", "alarm_arm_away", {
    entity_id: panel.entity_id,
    code: "1234",
  });
  expect(armed.after).toEqual({ state: "armed_away" });
  expect(armed.text).not.toContain("1234");
});

it("offers the states an entity itself can be in", () => {
  const states = (id: string, attributes = {}) =>
    ownStates(id, { entity_id: id, state: "off", attributes, last_changed: "", last_updated: "" });
  expect(states("light.a", { supported_color_modes: ["brightness"] })).toEqual([
    ["on", { state: "on", attributes: { brightness: 179 } }],
    ["off", { state: "off" }],
  ]);
  expect(states("light.b", { supported_color_modes: ["onoff"] })[0]).toEqual([
    "on",
    { state: "on" },
  ]);
  expect(states("climate.c", { hvac_modes: ["heat", "off"] }).map(([state]) => state)).toEqual([
    "heat",
    "off",
  ]);
  expect(states("sensor.d")).toEqual([]);
});

it("a time to come is made up as how long from now", () => {
  const timestamp = { attributes: { device_class: "timestamp" } };
  const made = (state: string, over = {}) =>
    mockedStates({}, { "sensor.ends": { state, ...over } }, T)["sensor.ends"]!.state;
  expect(made("in 24m", timestamp)).toBe("2026-01-01T00:24:30.000Z");
  expect(made("in 24m")).toBe("in 24m");
  expect(made("soon", timestamp)).toBe("soon");
});

describe("a house of its own", () => {
  const house = {
    "light.a": { state: "on", area: "living_room", floor: "ground" },
    "light.b": { state: "off", area: "living_room" },
    "fan.c": { state: "on", area: "attic" },
    "person.d": { state: "home" },
  };
  const real = { states, areas: { real: { name: "Real" } }, callService: vi.fn() };
  const home = mockedHome(real as unknown as Hass, house);
  it("has only what is made up, with its areas and floors", () => {
    expect(Object.keys(home.states)).toEqual(Object.keys(house));
    expect(home.areas).toEqual({
      living_room: { name: "Living room", icon: "mdi:sofa", floor_id: "ground" },
      attic: { name: "Attic", icon: "mdi:texture-box" },
    });
    expect(home.floors).toEqual({ ground: { name: "Ground" } });
    expect(areaOf(home, "light.b")).toBe("living_room");
  });
  it("without an area, the made-up states are laid over the real house", () => {
    const over = mockedHome(real as unknown as Hass, { "light.made": { state: "on" } });
    expect(over.states).toHaveProperty(["light.desk"]);
    expect(over.areas).toBe(real.areas);
  });
  it("plays a press on an area on its entities, and never on the real one", async () => {
    const lights = {
      tap_action: {
        action: "perform-action",
        perform_action: "light.turn_off",
        target: { area_id: "living_room" },
      },
    };
    expect(interceptedActions(lights, "tap", house, home)).toMatchObject([
      { entity: "light.a", after: { state: "off" } },
      { entity: "light.b", after: { state: "off" } },
    ]);
    const played: string[] = [];
    const shown = mockedHass(real as unknown as Hass, house, (one) => played.push(one.entity));
    await shown.callService("light", "turn_off", {}, { area_id: "living_room" });
    await shown.callService("light", "turn_off", {}, { area_id: "real" });
    expect(played).toEqual(["light.a", "light.b", ""]);
    expect(real.callService).not.toHaveBeenCalled();
  });
  it("keeps an entity where it is when its state changes", () => {
    expect(after(house["light.a"], { state: "off" })).toEqual({
      state: "off",
      area: "living_room",
      floor: "ground",
    });
  });
  it("is unavailable in its area", () => {
    const mock = { state: "unavailable", area: "living_room" };
    expect(presetOf(mock, undefined)).toBe("unavailable");
    expect(statesOf({ "light.a": mock }, {})).toEqual({ "light.a": mock });
    expect(statesOf({ "light.a": { state: "unavailable" } }, {})).toEqual({
      "light.a": "unavailable",
    });
  });
});
