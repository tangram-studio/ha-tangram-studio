import { expect, test } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { groupedFound, itemsOf } from "./browse";

const entry = (type: string) => ({
  file: "",
  origin: "studio" as const,
  definition: { render: { type } },
});
const tangrams: Tangrams = {
  lamp: entry("button"),
  std_lamp: entry("button"),
  power: entry("sub_button"),
  std_power: entry("sub_button"),
};

test("what was found is by kind and whose, the group with the best of all first", () => {
  const found = ["power", "std_lamp", "std_power", "lamp", "nobodys"].map((id) => ({ id }));
  const groups = groupedFound(found, tangrams, (id) =>
    id === "nobodys" ? undefined : id.startsWith("std_") ? "library" : "yours",
  );
  expect(groups.map(({ title, of }) => [title, of.map(({ id }) => id)])).toEqual([
    ["Parts: yours", ["power"]],
    ["Cards: library", ["std_lamp"]],
    ["Parts: library", ["std_power"]],
    ["Cards: yours", ["lamp"]],
  ]);
});

test("a side is all of it, then each of its shelves where there are more", () => {
  const shelf = (title: string) => ({ title, of: [{ id: "a" }] });
  expect(itemsOf("yours", [])).toEqual([]);
  expect(itemsOf("yours", [shelf("Media")]).map(({ id }) => id)).toEqual(["yours:"]);
  expect(
    itemsOf("library", [shelf("Media"), shelf("Garden")]).map(({ id, many }) => [id, many]),
  ).toEqual([
    ["library:", 2],
    ["library:Media", 1],
    ["library:Garden", 1],
  ]);
});
