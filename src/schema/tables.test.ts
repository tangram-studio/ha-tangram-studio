import { describe, expect, it } from "vitest";
import { COMPONENT_SCHEMA, type ComponentType } from "./components";
import { COMMON_HELP, COMPONENT_HELP } from "./help";
import { named } from "./publish";
import { optionTables, takes } from "./tables";

const tables = optionTables();
const rows = (table: string): string[][] =>
  table
    .split("\n")
    .filter((line) => line.startsWith("| `"))
    .map((line) => line.split(/(?<!\\)\|/).map((cell) => cell.trim()));

describe.each(Object.keys(COMPONENT_SCHEMA))("the table of %s", (type) => {
  const properties = Object.keys(named()[type]!.properties as object);

  it("has one row for each option, but those every component takes, named under it", () => {
    const own = properties.filter(
      (option) =>
        option !== "type" &&
        (!(option in COMMON_HELP) || option in COMPONENT_HELP[type as ComponentType]),
    );
    expect(rows(tables[type]!).map((row) => row[1]!.replaceAll("`", ""))).toEqual(
      expect.arrayContaining(own),
    );
    expect(rows(tables[type]!)).toHaveLength(own.length);
    const under = tables[type]!.split("\n").at(-1)!;
    for (const option of properties.filter((one) => one in COMMON_HELP && !own.includes(one)))
      expect(under).toContain(`\`${option}\``);
  });
  it("says what each does and what it takes", () => {
    for (const row of rows(tables[type]!)) {
      expect(row).toHaveLength(6);
      expect(row[2]).not.toBe("");
      expect(row[3]).not.toBe("");
    }
  });
});

it("says what is required in its own column only", () => {
  expect(tables.graph).toMatch(/^\| `entity` \| [^|]* \| an entity \| \*\*required\*\* \|$/m);
  expect(tables.graph).not.toMatch(/Required/);
});

it.each([
  [{ type: "boolean" }, "x", "`true` or `false`"],
  [{ enum: ["a", "b", "c"] }, "x", "`a`, `b` or `c`"],
  [{ type: "number", minimum: 0, maximum: 5000 }, "delay", "0 to 5000"],
  [{ type: "integer", exclusiveMinimum: 0, maximum: Number.MAX_SAFE_INTEGER }, "x", "a number"],
  [{ type: "string" }, "value_color", "a [colour](common.md#colours)"],
  [{ anyOf: [{ type: "boolean" }, { type: "string" }] }, "bullet", "`true`, `false` or text"],
])("puts %j into words", (schema, option, words) => {
  expect(takes(schema, option)).toBe(words);
});
