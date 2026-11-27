import { describe, expect, it } from "vitest";
import { textLineSchema } from "../schema/components";
import { fromRows, toRows } from "./lines";

// Every kind of text item, as it is written in a file.
const ITEMS: unknown[] = [
  "name",
  "state",
  "last_changed",
  "last_updated",
  { text: "Hi" },
  { template: "{{ 1 }}" },
  { attribute: "brightness" },
  { attribute: "next", entity: "sensor.x", format: "time", prefix: "at ", suffix: "!" },
  { state: "sensor.x" },
  { state: true, format: "relative" },
  { name: "light.a" },
  { last_changed: true, format: "time_or_date", prefix: "since " },
  { last_updated: "sensor.x" },
  { map: { on: "Heating", off: "Idle" }, default: "?" },
  { map: { "1": "One" }, entity: "sensor.x", attribute: "n", prefix: "(", suffix: ")" },
];

describe("line rows", () => {
  it("come back as the items they were", () => {
    for (const item of ITEMS) {
      expect(textLineSchema.safeParse(item).success, JSON.stringify(item)).toBe(true);
      expect(fromRows(toRows(item))).toEqual(item);
    }
    expect(fromRows(toRows(ITEMS))).toEqual(ITEMS);
  });
  it("write a plain kind when it has no options", () => {
    expect(fromRows([{ show: "state", format: "" }])).toBe("state");
    expect(fromRows([{ show: "last_changed", format: "time" }])).toEqual({
      last_changed: true,
      format: "time",
    });
  });
  it("leave out options a kind can't have", () => {
    expect(fromRows([{ show: "name", format: "time", attribute: "x" }])).toBe("name");
    expect(fromRows([{ show: "map", map: { a: 1 }, format: "time" }])).toEqual({ map: { a: 1 } });
  });
  it("pass an item they can't show through untouched", () => {
    const odd = { something: "else" };
    expect(fromRows(toRows([odd, "state"]))).toEqual([odd, "state"]);
  });
});
