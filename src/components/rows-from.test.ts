import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { checkComponent, normalize } from "../schema/check";
import { emptyRow, rowsFrom } from "./rows-from";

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
      subtitle: "when",
    });
    expect(rows).toEqual([
      { type: "row", value: false, title: { text: "Armed" }, subtitle: { text: "08 Dec" } },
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
  it("makes a row of each entity that fits a filter, up to max", () => {
    const states = Object.fromEntries(
      ["light.c", "light.a", "light.b", "fan.a"].map((entity_id) => [
        entity_id,
        { entity_id, state: "on", attributes: {}, last_changed: "2026-12-09T10:00:00Z" },
      ]),
    );
    const row = { type: "row" as const, tap_action: { action: "toggle" } };
    expect(
      rowsFrom({ states } as unknown as Hass, { filter: { domain: "light" }, max: 2, row }),
    ).toEqual([
      { ...row, entity: "light.a" },
      { ...row, entity: "light.b" },
    ]);
  });
});

describe("emptyRow", () => {
  const filter = { domain: "light" };
  const text = (words: string) => ({
    type: "row",
    title: { text: words, italic: true },
    value: false,
    wrap: true,
  });
  it("shows the text or the row given, or says there is nothing", () => {
    expect(emptyRow({ filter, empty: "All off" }, 0)).toEqual(text("All off"));
    expect(emptyRow({ filter, empty: "All off" }, 2)).toEqual(text("All off"));
    const row = { type: "row" as const, icon: "mdi:check", title: { text: "All off" } };
    expect(emptyRow({ filter, empty: row }, 0)).toEqual(row);
    expect(emptyRow({ filter }, 0)).toEqual(text("Nothing to show"));
  });
  it("says nothing by itself beside the list's own rows", () => {
    expect(emptyRow({ filter }, 1)).toBeUndefined();
  });
});

describe("rows_from", () => {
  const check = (rows_from: unknown) =>
    checkComponent(normalize({ type: "list", rows_from })).join("; ");
  it("takes an attribute or a filter, not parts of both", () => {
    expect(check({ entity: "sensor.a", attribute: "x" })).toBe("");
    expect(check({ filter: { domain: "light" }, sort: "state", row: { show_icon: false } })).toBe(
      "",
    );
    expect(check({ filter: { state: "on" }, row: { name: { template: "{{ entity }}" } } })).toBe(
      "",
    );
    expect(check({ entity: "sensor.a" })).toContain("needs entity and attribute, or a filter");
    expect(check({ entity: "sensor.a", attribute: "x", sort: "name" })).toContain("rows_from.sort");
    expect(check({ filter: { domain: "light" }, title: "x" })).toContain("rows_from.title");
    expect(check({ filter: {} })).toContain("needs something to fit");
    expect(check({ filter: { exclude: "light.a" } })).toContain("needs something to fit");
    expect(check({ filter: { attributes: { x: { above: 1 }, y: [1, "on"] }, below: 2 } })).toBe("");
    expect(check({ filter: { attributes: { x: {} } } })).not.toBe("");
    expect(check({ filter: { domain: "light" }, row: { entity: "light.a" } })).toContain(
      "rows_from.row.entity",
    );
  });
  it("takes a text or a row for when it is empty, whose options may be templates", () => {
    const filter = { domain: "light" };
    expect(check({ filter, empty: "All off" })).toBe("");
    expect(check({ filter, empty: { title: { text: "All off" }, icon: "mdi:check" } })).toBe("");
    expect(check({ filter, empty: { icon: { template: "{{ 1 }}" } } })).toBe("");
    expect(check({ filter, empty: { template: "{{ 1 }}" } })).toContain("rows_from.empty");
    expect(check({ filter, empty: { icno: "mdi:check" } })).toContain("icno");
  });
  it("says so when a template stands where none is worked out", () => {
    expect(check({ filter: { domain: "light", area: { template: "{{ 1 }}" } } })).toContain(
      "rows_from.filter.area",
    );
  });
});
