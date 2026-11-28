import { expect, it } from "vitest";
import { mapRows, mappable, withMapRows } from "./map-model";

it("offers state maps for plain values only", () => {
  expect(mappable({ name: "icon", selector: { icon: {} } })).toBe(true);
  expect(mappable({ name: "color", selector: { ui_color: {} } })).toBe(true);
  expect(mappable({ name: "name", selector: { text: {} } })).toBe(true);
  expect(mappable({ name: "x", selector: { text: { multiline: true } } })).toBe(false);
  expect(mappable({ name: "tint", selector: { boolean: {} } })).toBe(false);
  expect(mappable({ name: "buttons", selector: { select: { multiple: true } } })).toBe(false);
  expect(mappable({ name: "badge", selector: { object: {} } })).toBe(false);
});

it("turns a map into rows and back, keeping what the rows do not show", () => {
  const map = { map: { on: "mdi:a", off: "mdi:b" }, default: "mdi:c", attribute: "x" };
  const rows = mapRows(map);
  expect(rows).toEqual([
    { key: "on", value: "mdi:a" },
    { key: "off", value: "mdi:b" },
  ]);
  expect(withMapRows(map, rows)).toEqual(map);
  expect(withMapRows(map, [...rows, { key: "on", value: "mdi:z" }])).toEqual(map);
  expect(withMapRows(map, rows, { attribute: undefined })).toEqual({
    map: map.map,
    default: "mdi:c",
  });
  expect(withMapRows(map, [{ key: "", value: undefined }])).toEqual({
    map: { "": null },
    default: "mdi:c",
    attribute: "x",
  });
});
