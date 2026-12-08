import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { rowsFrom } from "./rows-from";

const hass = (attributes: Record<string, unknown>) =>
  ({
    states: {
      "sensor.events": { entity_id: "sensor.events", state: "x", attributes },
    },
  }) as unknown as Hass;

describe("rowsFrom", () => {
  it("makes a row of each text item, with the row's options, up to max", () => {
    const rows = rowsFrom(hass({ recent: ["08 Dec · Armed", "07 Dec · Disarmed", "06 Dec"] }), {
      entity: "sensor.events",
      attribute: "recent",
      max: 2,
      row: { type: "row", icon: "mdi:shield-outline" },
    });
    expect(rows).toEqual([
      { type: "row", value: false, icon: "mdi:shield-outline", title: { text: "08 Dec · Armed" } },
      {
        type: "row",
        value: false,
        icon: "mdi:shield-outline",
        title: { text: "07 Dec · Disarmed" },
      },
    ]);
  });
  it("shows the named fields of mappings", () => {
    const rows = rowsFrom(hass({ recent: [{ when: "08 Dec", what: "Armed", n: 3 }] }), {
      entity: "sensor.events",
      attribute: "recent",
      title: "what",
      secondary: "when",
    });
    expect(rows).toEqual([
      { type: "row", value: false, title: { text: "Armed" }, secondary: { text: "08 Dec" } },
    ]);
  });
  it("makes none while the attribute is not a list, or the entity is missing", () => {
    expect(
      rowsFrom(hass({ recent: "x" }), { entity: "sensor.events", attribute: "recent" }),
    ).toEqual([]);
    expect(rowsFrom(hass({}), { entity: "sensor.gone", attribute: "recent" })).toEqual([]);
  });
  it("gives each row's templates its own item and index", () => {
    const [first, second] = rowsFrom(hass({ recent: ["Alarm 'x'", { what: "Armed" }] }), {
      entity: "sensor.events",
      attribute: "recent",
      row: {
        type: "row",
        bullet: { template: "{{ item }}" } as never,
        visibility: [{ condition: "template", value_template: "{{ index }}" }] as never,
      },
    });
    expect(first?.bullet).toEqual({
      template: `{% set item = '"Alarm \\'x\\'"' | from_json %}{% set index = '0' | from_json %}{{ item }}`,
    });
    expect(
      (second as unknown as { visibility: { value_template: string }[] }).visibility[0],
    ).toEqual({
      condition: "template",
      value_template: `{% set item = '{"what":"Armed"}' | from_json %}{% set index = '1' | from_json %}{{ index }}`,
    });
  });
});
