import { expect, test } from "vitest";
import type { Hass } from "../ha/types";
import {
  attributesOf,
  canDrop,
  fewest,
  givenTo,
  howsOf,
  offered,
  put,
  repeatWords,
  several,
  takerOf,
  takers,
  withHow,
} from "./filter-model";

test("a filter keeps something to ask", () => {
  expect(canDrop({ domain: "light" }, "domain")).toBe(false);
  expect(canDrop({ domain: "light", exclude: "light.a" }, "domain")).toBe(false);
  expect(canDrop({ domain: "light", exclude: "light.a" }, "exclude")).toBe(true);
  expect(canDrop({ domain: "light", area: "kitchen" }, "domain")).toBe(true);
});

test("an attribute is one of some values, or a number above or below", () => {
  expect(howsOf("rain")).toEqual(["is"]);
  expect(howsOf({ below: 5, above: 1 })).toEqual(["above", "below"]);
  expect(withHow("12", "is", "above", "12")).toEqual({ above: 12 });
  expect(withHow({ above: 1, below: 5 }, "above", "above", 2)).toEqual({ below: 5, above: 2 });
  expect(withHow({ above: 1 }, "above", "is", "1")).toBe("1");
});

test("says what a part is repeated over", () => {
  const hass = { areas: { kitchen: { name: "Kitchen" } } } as unknown as Hass;
  const said = (filter: object) => repeatWords({ filter }, hass);
  expect(said({ domain: "light" })).toBe("each light");
  expect(said({ domain: ["light", "switch"], state: "on" })).toBe(
    "each light or switch that is on",
  );
  expect(said({ domain: "light", area: "kitchen" })).toBe("each light in Kitchen");
  expect(said({ area: "kitchen", label: "x" })).toBe("each entity in Kitchen that fits");
  expect(said({ domain: "sensor", device_class: "temperature" })).toBe("each temperature sensor");
  expect(said({ domain: "binary_sensor", device_class: ["door", "window"], state: "on" })).toBe(
    "each door or window sensor that is on",
  );
  const given = { $item: "one.x" };
  expect(said({ domain: given, device_class: given, state: given, area: given })).toBe(
    "each entity of the kind given in the state given in the area given",
  );
  expect(repeatWords({ entity: "sensor.a", attribute: "recent" })).toBe("each item of recent");
  const house = { floors: { ground: { name: "Ground" } } } as unknown as Hass;
  expect(repeatWords({ areas: {} }, house)).toBe("each area");
  expect(repeatWords({ areas: { floor: "ground" } }, house)).toBe("each area on Ground");
  expect(repeatWords({ floors: { with: { domain: "light" } } }, house)).toBe(
    "each floor that fits",
  );
});

test("one value is written without a list, and nothing without its key", () => {
  expect(several(undefined)).toEqual([]);
  expect(several([1, true])).toEqual(["1", "true"]);
  expect(fewest(["on"])).toBe("on");
  expect(fewest(["on", "off"])).toEqual(["on", "off"]);
  expect(put({ a: 1 }, "a", fewest([]))).toEqual({});
  expect(put({}, "above", 0)).toEqual({ above: 0 });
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
  const light = givenTo(card, "light", "lamp");
  expect(light.params).toEqual({ light: { $item: "lamp" }, name: "Lamp" });
  expect(takerOf(light.params, "lamp")).toBe("light");
  expect(givenTo(light, "lock", "lamp").params).toEqual({ lock: { $item: "lamp" }, name: "Lamp" });
  expect(givenTo(light, undefined, "lamp")).toEqual(card);
});
