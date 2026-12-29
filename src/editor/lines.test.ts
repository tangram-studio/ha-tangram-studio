import { describe, expect, it } from "vitest";
import { textLineSchema } from "../schema/components";
import {
  LINE_KINDS,
  LINE_OPTIONS,
  asItemKind,
  itemsOfLine,
  kindOfItem,
  lineOfItems,
  optionOfItem,
  withItemOption,
} from "./lines";

// Every kind of text item, as it is written in a file.
const ITEMS: unknown[] = [
  "name",
  "state",
  "last_changed",
  "last_updated",
  { text: "Hi", italic: true },
  { template: "{{ 1 }}" },
  { attribute: "next", entity: "sensor.x", format: "time", prefix: "at ", suffix: "!" },
  { state: "sensor.x" },
  { state: true, format: "relative" },
  { last_changed: true, format: "time_or_date", prefix: "since " },
  { map: { "1": "One" }, entity: "sensor.x", attribute: "n", prefix: "(", suffix: ")" },
  { count: { domain: "light", state: "on" }, one: "1 light on", none: "All off", suffix: " on" },
  { combine: { device_class: "temperature" }, to: "highest", none: "No idea" },
  { combine: { domain: "climate" }, attribute: "current_temperature" },
  { area: "kitchen", prefix: "In " },
  { floor: "ground" },
];

describe("the items of a line", () => {
  it("come back as they were written", () => {
    for (const item of ITEMS) {
      expect(textLineSchema.safeParse(item).success, JSON.stringify(item)).toBe(true);
      expect(lineOfItems(itemsOfLine(item))).toEqual(item);
      for (const option of LINE_OPTIONS[kindOfItem(item)!])
        expect(withItemOption(item, option, optionOfItem(item, option))).toEqual(item);
    }
    expect(lineOfItems(itemsOfLine(ITEMS))).toEqual(ITEMS);
    expect(itemsOfLine(false)).toEqual([]);
    expect(lineOfItems([])).toBeUndefined();
  });
  it("are of the kind they show, a map before the attribute it reads", () => {
    expect(ITEMS.map(kindOfItem)).toEqual([
      ...["name", "state", "last_changed", "last_updated", "text", "template"],
      ...["attribute", "state", "state", "last_changed", "map"],
      ...["count", "combine", "combine", "area", "floor"],
    ]);
    expect(kindOfItem({ something: "else" })).toBeUndefined();
  });
  it("are written as the kind's name alone without options", () => {
    const at = withItemOption("state", "entity", "sensor.x");
    expect(at).toEqual({ state: "sensor.x" });
    expect(withItemOption(at, "entity", "")).toBe("state");
    expect(withItemOption({ state: true, format: "time" }, "format", undefined)).toBe("state");
  });
  it("keep what the next kind can have too, and are valid as every kind but a map", () => {
    const item = { attribute: "next", entity: "sensor.x", format: "time", prefix: "at " };
    expect(asItemKind(item, "state")).toEqual({
      state: "sensor.x",
      format: "time",
      prefix: "at ",
    });
    expect(asItemKind({ text: "a" }, "template")).toEqual({ template: "a" });
    for (const from of ITEMS)
      for (const to of LINE_KINDS) {
        const next = asItemKind(from, to);
        expect(kindOfItem(next)).toBe(to);
        expect(textLineSchema.safeParse(next).success, JSON.stringify(next)).toBe(true);
      }
  });
});
