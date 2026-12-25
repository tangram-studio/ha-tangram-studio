import { describe, expect, it } from "vitest";
import { kindOfPlace, placesOfAction, restored } from "./mixed-model";

const action = {
  action: "perform-action",
  perform_action: "light.turn_on",
  target: { entity_id: { $param: "lamp" } },
  data: { brightness_pct: { $param: "level" }, transition: 2 },
};
const shown = {
  action: "perform-action",
  perform_action: "light.turn_on",
  target: { entity_id: "light.a" },
  data: { brightness_pct: 40, transition: 2 },
};

describe("a value that parameters give parts of", () => {
  it("keeps each reference whose value was left alone", () => {
    expect(restored(action, shown, { ...shown, data: { ...shown.data, transition: 5 } })).toEqual({
      ...action,
      data: { ...action.data, transition: 5 },
    });
    expect(
      restored(action, shown, { ...shown, data: { brightness_pct: 60, transition: 2 } }),
    ).toEqual({ ...action, data: { brightness_pct: 60, transition: 2 } });
  });
  it("takes a list's references along as items are moved, added and removed", () => {
    const before = [{ $param: "a" }, "light.b"];
    const now = ["light.a", "light.b"];
    expect(restored(before, now, ["light.b", "light.a"])).toEqual(["light.b", { $param: "a" }]);
    expect(restored(before, now, ["light.a"])).toEqual([{ $param: "a" }]);
    expect(restored(before, now, ["light.a", "light.b", "light.c"])).toEqual([
      ...before,
      "light.c",
    ]);
  });
  it("keeps what is made for each item of a list, as one value", () => {
    const each = [{ $each: "lamps", as: "lamp", render: { $item: "lamp" } }];
    expect(restored(each, ["light.a", "light.b"], ["light.a", "light.b"])).toBe(each);
    expect(restored(each, ["light.a", "light.b"], ["light.a"])).toEqual(["light.a"]);
  });
  it("offers the places of an action, whose entities it is about among them", () => {
    const at = (value: unknown) => placesOfAction(value).map(({ path }) => path.join("."));
    expect(at(action)).toEqual(["target.entity_id", "data.brightness_pct", "data.transition"]);
    expect(at({ action: "perform-action", perform_action: "light.toggle" })).toEqual([
      "target.entity_id",
    ]);
    expect(at({ action: "navigate", navigation_path: "/x" })).toEqual(["navigation_path"]);
    expect(at({ action: "toggle" })).toEqual([]);
    expect(kindOfPlace({ path: ["target", "entity_id"], value: ["light.a"] })).toEqual({
      type: "list",
      of: { type: "entity" },
    });
  });
});
