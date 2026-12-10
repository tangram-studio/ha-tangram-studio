import { expect, test } from "vitest";
import type { Hass } from "../ha/types";
import {
  asked,
  attributesOf,
  fewest,
  givenTo,
  offered,
  put,
  several,
  sourceOf,
  takerOf,
  takers,
  withSource,
} from "./rows-from-model";

test("where the rows come from, and the other source with what both take", () => {
  const filter = { filter: { domain: "fan" }, sort: "name", max: 3, empty: "None" };
  expect(sourceOf(undefined)).toBeUndefined();
  expect(sourceOf(filter)).toBe("filter");
  expect(sourceOf({ entity: "sensor.a", attribute: "x" })).toBe("attribute");
  const other = withSource(filter, "attribute");
  expect(other).toEqual({ entity: "", attribute: "", max: 3, empty: "None" });
  expect(sourceOf(other)).toBe("attribute");
  expect(withSource(filter, undefined)).toBeUndefined();
});

test("one value is written without a list, and nothing without its key", () => {
  expect(several(undefined)).toEqual([]);
  expect(several([1, true])).toEqual(["1", "true"]);
  expect(fewest(["on"])).toBe("on");
  expect(fewest(["on", "off"])).toEqual(["on", "off"]);
  expect(put({ a: 1 }, "a", fewest([]))).toEqual({});
  expect(put({}, "above", 0)).toEqual({ above: 0 });
  expect(asked({ above: 1 })).toEqual({ values: [], above: 1, below: undefined });
  expect(asked("x")).toEqual({ values: ["x"] });
});

test("offers what the entities of the domains have, without numbers", () => {
  const entity = (entity_id: string, state: string, attributes: object) => ({
    entity_id,
    state,
    attributes,
  });
  const hass = {
    states: {
      "light.a": entity("light.a", "on", { effect: "rain", brightness: 3 }),
      "light.b": entity("light.b", "off", { modes: ["x", "y"] }),
      "sensor.c": entity("sensor.c", "12", { unit: "W" }),
    },
  } as unknown as Hass;
  expect(offered(hass, [], (one) => one.state)).toEqual(["off", "on"]);
  expect(offered(hass, ["light"], (one) => one.attributes.modes)).toEqual(["x", "y"]);
  expect(attributesOf(hass, ["light"])).toEqual(["brightness", "effect", "modes"]);
});

test("a tangram's parameter takes the entity found, one at a time", () => {
  const names = takers({
    lock: { type: "entity" },
    name: { type: "string" },
    light: { type: "entity", required: true },
  });
  expect(names).toEqual(["light", "lock"]);
  const card = { type: "tangram", tangram: "lamp", params: { name: "Lamp" } };
  const light = givenTo(card, "light");
  expect(light.params).toEqual({ light: { $item: "entity" }, name: "Lamp" });
  expect(takerOf(light.params)).toBe("light");
  expect(givenTo(light, "lock").params).toEqual({ lock: { $item: "entity" }, name: "Lamp" });
  expect(givenTo(light, undefined)).toEqual(card);
});
