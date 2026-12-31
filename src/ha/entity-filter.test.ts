import { describe, expect, it } from "vitest";
import type { EntityFilter } from "../schema/components";
import {
  allFound,
  areaTemperature,
  areasThatFit,
  combined,
  entitiesThatFit,
  floorsThatFit,
  howManyFit,
} from "./entity-filter";
import type { Hass } from "./types";

const entity = (
  entity_id: string,
  state: string,
  name: string,
  minute = 0,
  device_class?: string,
) => ({
  entity_id,
  state,
  attributes: { friendly_name: name, ...(device_class && { device_class }) },
  last_changed: `2026-12-09T10:${String(minute).padStart(2, "0")}:00+00:00`,
});
const all = [
  entity("light.table", "on", "Table", 1),
  entity("light.ceiling", "off", "ceiling", 3),
  entity("light.bed", "on", "Bed", 2),
  entity("light.spare", "on", "Spare", 9),
  entity("sensor.b", "9", "B", 0, "battery"),
  entity("sensor.a", "80", "A", 0, "battery"),
  entity("sensor.c", "unavailable", "C", 0, "battery"),
  entity("sensor.d", "-5", "D", 0, "temperature"),
];
const hass = {
  states: Object.fromEntries(all.map((one) => [one.entity_id, one])),
  entities: {
    "light.table": { device_id: "lamp" },
    "light.ceiling": { area_id: "kitchen", device_id: "switch", labels: ["main"] },
    "light.bed": { area_id: "bedroom" },
    "light.spare": { area_id: "kitchen", hidden: true },
  },
  devices: { lamp: { area_id: "kitchen", labels: ["cosy"] }, switch: { area_id: "bedroom" } },
  areas: { kitchen: { floor_id: "ground" }, bedroom: { floor_id: "first" } },
} as unknown as Hass;
const ids = (filter: EntityFilter, sort?: "name" | "state" | "last_changed") =>
  entitiesThatFit(hass, filter, sort).map((one) => one.entity_id);

describe("entitiesThatFit", () => {
  it("takes those that fit every key, by name, and never a hidden one", () => {
    expect(ids({ domain: "light" })).toEqual(["light.bed", "light.ceiling", "light.table"]);
    expect(ids({ domain: "light", state: "on" })).toEqual(["light.bed", "light.table"]);
    expect(ids({ domain: "light", state: ["on", "off"], area: "kitchen" })).toEqual([
      "light.ceiling",
      "light.table",
    ]);
    expect(ids({ device_class: "battery", state: 9 })).toEqual(["sensor.b"]);
  });
  it("by name, a part of it or with a star all of it", () => {
    expect(ids({ domain: "light", name: "TABLE" })).toEqual(["light.table"]);
    expect(ids({ domain: "light", name: "b" })).toEqual(["light.bed", "light.table"]);
    expect(ids({ domain: "light", name: "b*" })).toEqual(["light.bed"]);
    expect(ids({ domain: "light", name: ["bed", "*ing"] })).toEqual(["light.bed", "light.ceiling"]);
    expect(ids({ domain: "light", name: "." })).toEqual([]);
  });
  it("leaves out areas and labels, its device's too", () => {
    expect(ids({ domain: "light", exclude_area: "kitchen" })).toEqual(["light.bed"]);
    expect(ids({ domain: "light", exclude_label: ["cosy", "main"] })).toEqual(["light.bed"]);
    expect(ids({ domain: "light", exclude_state: "on" })).toEqual(
      ids({ domain: "light", state: "off" }),
    );
    // As YAML 1.1 reads an unquoted `on`.
    expect(ids({ domain: "light", state: true })).toEqual(ids({ domain: "light", state: "on" }));
  });
  it("leaves out a device's settings and diagnostics", () => {
    const states = Object.fromEntries(
      ["switch.pump", "switch.child_lock", "switch.probe"].map((id) => [id, entity(id, "on", id)]),
    );
    const entities = {
      "switch.child_lock": { entity_category: "config" },
      "switch.probe": { entity_category: "diagnostic" },
    };
    const left = (exclude_category?: EntityFilter["exclude_category"]) =>
      entitiesThatFit({ ...hass, states, entities } as unknown as Hass, {
        domain: "switch",
        ...(exclude_category && { exclude_category }),
      }).map((one) => one.entity_id);
    expect(left()).toHaveLength(3);
    expect(left("config")).toEqual(["switch.probe", "switch.pump"]);
    expect(left(["config", "diagnostic"])).toEqual(["switch.pump"]);
  });
  it("an entity's own area comes before its device's; floors and labels", () => {
    expect(ids({ area: "bedroom" })).toEqual(["light.bed"]);
    expect(ids({ floor: "ground" })).toEqual(["light.ceiling", "light.table"]);
    expect(ids({ label: "main" })).toEqual(["light.ceiling"]);
    expect(ids({ label: ["main", "cosy"] })).toEqual(["light.ceiling", "light.table"]);
  });
  it("sorts by state, numbers by value and text last, or the last changed first", () => {
    expect(ids({ domain: "sensor" }, "state")).toEqual([
      "sensor.d",
      "sensor.b",
      "sensor.a",
      "sensor.c",
    ]);
    expect(ids({ domain: "light" }, "last_changed")).toEqual([
      "light.ceiling",
      "light.bed",
      "light.table",
    ]);
  });
  it("takes numbers above and below, attributes, and leaves out entities", () => {
    expect(ids({ device_class: "battery", below: 20 })).toEqual(["sensor.b"]);
    expect(ids({ domain: "sensor", above: -5, below: 81 })).toEqual(["sensor.a", "sensor.b"]);
    expect(ids({ domain: "light", exclude: "light.bed" })).toEqual([
      "light.ceiling",
      "light.table",
    ]);
    const states = Object.fromEntries(
      [
        { entity_id: "climate.a", attributes: { hvac_action: "heating", current_temperature: 18 } },
        {
          entity_id: "climate.b",
          attributes: { hvac_action: "idle", hvac_modes: ["heat", "off"] },
        },
        { entity_id: "climate.c", attributes: { current_temperature: null } },
      ].map((one) => [one.entity_id, { state: "heat", last_changed: "", ...one }]),
    );
    const found = (attributes: EntityFilter["attributes"]) =>
      entitiesThatFit({ states } as unknown as Hass, { attributes }).map((one) => one.entity_id);
    expect(found({ hvac_action: ["heating", "idle"] })).toEqual(["climate.a", "climate.b"]);
    expect(found({ hvac_modes: "off" })).toEqual(["climate.b"]);
    expect(found({ current_temperature: { below: 20 } })).toEqual(["climate.a"]);
  });
  it("without registries, an area fits nothing and a domain still does", () => {
    const bare = { states: hass.states } as unknown as Hass;
    expect(entitiesThatFit(bare, { area: "kitchen" })).toEqual([]);
    expect(entitiesThatFit(bare, { domain: "light" })).toHaveLength(4);
  });
});

describe("combined", () => {
  const temperature = (id: string, state: string, unit = "°C", attributes = {}) => ({
    entity_id: id,
    state,
    attributes: { device_class: "temperature", unit_of_measurement: unit, ...attributes },
    last_changed: "",
  });
  const house = (...entities: ReturnType<typeof temperature>[]) =>
    ({
      states: Object.fromEntries(entities.map((one) => [one.entity_id, one])),
      formatEntityState: (one: ReturnType<typeof temperature>, state: string) =>
        `${state} ${one.attributes.unit_of_measurement}`,
      formatEntityAttributeValue: (_: unknown, name: string, value: unknown) => `${name} ${value}`,
    }) as unknown as Hass;
  const filter = { device_class: "temperature" };
  const warm = house(
    temperature("sensor.a", "20.5"),
    temperature("sensor.b", "22"),
    temperature("sensor.c", "unavailable"),
    temperature("sensor.d", ""),
    temperature("sensor.e", "70", "°F"),
  );
  it("makes one number of those that have one, in the first one's unit", () => {
    expect(combined(warm, filter)).toBe("21.3 °C");
    expect(combined(warm, filter, "lowest")).toBe("20.5 °C");
    expect(combined(warm, filter, "highest")).toBe("22 °C");
    expect(combined(warm, filter, "sum")).toBe("42.5 °C");
  });
  it("gives whole numbers one decimal in an average, and none in a sum", () => {
    const whole = house(temperature("sensor.a", "20"), temperature("sensor.b", "21"));
    expect(combined(whole, filter)).toBe("20.5 °C");
    expect(combined(whole, filter, "sum")).toBe("41 °C");
  });
  it("reads an attribute, and is nothing without a number", () => {
    const heating = house(
      temperature("climate.a", "heat", "", { current_temperature: 19 }),
      temperature("climate.b", "heat", "", { current_temperature: 21 }),
    );
    expect(combined(heating, { domain: "climate" }, "average", "current_temperature")).toBe(
      "current_temperature 20",
    );
    expect(combined(heating, { domain: "climate" })).toBeUndefined();
    expect(combined(warm, { domain: "light" })).toBeUndefined();
  });
});

describe("areas and floors that fit", () => {
  const house = {
    ...hass,
    areas: {
      kitchen: { name: "Kitchen", floor_id: "ground", labels: ["busy"] },
      bedroom: { name: "Bedroom", floor_id: "first" },
      attic: { name: "Attic" },
    },
    floors: { ground: { name: "Ground" }, first: { name: "First" } },
  } as unknown as Hass;
  it("areas are in Home Assistant's order, or by name", () => {
    expect(areasThatFit(house, {})).toEqual(["kitchen", "bedroom", "attic"]);
    expect(areasThatFit(house, {}, "name")).toEqual(["attic", "bedroom", "kitchen"]);
  });
  it("on a floor, with a label, with something in them, and without some", () => {
    expect(areasThatFit(house, { floor: ["first", "ground"] })).toEqual(["kitchen", "bedroom"]);
    expect(areasThatFit(house, { floor: false })).toEqual(["attic"]);
    expect(areasThatFit(house, { label: "busy" })).toEqual(["kitchen"]);
    expect(areasThatFit(house, { with: { domain: "light", state: "off" } })).toEqual(["kitchen"]);
    expect(areasThatFit(house, { exclude: "kitchen" })).toEqual(["bedroom", "attic"]);
  });
  it("floors, with something on them, and without some", () => {
    expect(floorsThatFit(house, {}, "name")).toEqual(["first", "ground"]);
    expect(floorsThatFit(house, { with: { domain: "light", state: "off" } })).toEqual(["ground"]);
    expect(floorsThatFit(house, { exclude: ["ground"] })).toEqual(["first"]);
  });
  it("there are none before Home Assistant has said which", () => {
    expect(areasThatFit({ states: {} } as unknown as Hass, {})).toEqual([]);
    expect(floorsThatFit({ states: {} } as unknown as Hass, {})).toEqual([]);
  });
  it("counts", () => {
    expect(howManyFit(house, { domain: "light" })).toBe(3);
    expect(howManyFit(house, { domain: "fan" })).toBe(0);
  });
});

describe("one of each device", () => {
  const entry = (device_id?: string) => ({ device_id });
  const away = {
    states: Object.fromEntries(
      ["light.a", "light.b", "switch.c", "fan.d", "fan.e"].map((id) => [
        id,
        entity(id, "unavailable", id),
      ]),
    ),
    entities: { "light.a": entry("x"), "light.b": entry("x"), "switch.c": entry("x") },
  } as unknown as Hass;
  it("is the first, and what has no device is by itself", () => {
    const filter = { state: "unavailable" };
    expect(allFound(away, { filter })).toHaveLength(5);
    expect(allFound(away, { filter, per: "device", max: 1 })).toEqual([
      "fan.d",
      "fan.e",
      "light.a",
    ]);
  });
});

describe("an area's temperature", () => {
  const sensor = (id: string, state: string) => entity(id, state, id, 0, "temperature");
  const room = (given: { chosen?: string; thermostat?: number } = {}) =>
    ({
      states: {
        "sensor.fridge": sensor("sensor.fridge", "4"),
        "sensor.air": sensor("sensor.air", "20"),
        "sensor.chip": sensor("sensor.chip", "60"),
        "sensor.gone": sensor("sensor.gone", "unavailable"),
        ...(given.thermostat && {
          "climate.a": {
            ...entity("climate.a", "heat", "A"),
            attributes: { current_temperature: given.thermostat },
          },
        }),
      },
      entities: {
        "sensor.fridge": { area_id: "kitchen" },
        "sensor.air": { area_id: "kitchen" },
        "sensor.chip": { area_id: "kitchen", entity_category: "diagnostic" },
        "climate.a": { area_id: "kitchen" },
      },
      areas: { kitchen: { temperature_entity_id: given.chosen ?? null } },
      formatEntityState: (one: { state: string }, state?: string) => state ?? one.state,
      formatEntityAttributeValue: (_: unknown, __: string, value: unknown) => String(value),
    }) as unknown as Hass;
  it("is that of the sensor chosen for it, then its thermostats', then its sensors'", () => {
    expect(areaTemperature(room({ chosen: "sensor.air", thermostat: 21.5 }), "kitchen")).toBe("20");
    expect(areaTemperature(room({ chosen: "sensor.gone", thermostat: 21.5 }), "kitchen")).toBe(
      "21.5",
    );
    // Not what a device says of itself.
    expect(areaTemperature(room(), "kitchen")).toBe("12");
    expect(areaTemperature(room(), "hall")).toBeUndefined();
  });
});
