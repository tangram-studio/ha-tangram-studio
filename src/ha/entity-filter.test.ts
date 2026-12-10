import { describe, expect, it } from "vitest";
import type { EntityFilter } from "../schema/components";
import { entitiesThatFit } from "./entity-filter";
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
