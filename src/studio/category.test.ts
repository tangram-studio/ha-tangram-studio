import { expect, test } from "vitest";
import { complete } from "../tangram/extend";
import { categoriesIn, categorised, categoryOf } from "./category";

const made = (tangram: string, more: object) => ({
  file: "studio",
  origin: "studio" as const,
  definition: { tangram, ...more },
});
const button = { type: "button", entity: { $param: "entity" } };
const needs = (domain: string | string[]) => ({
  params: { entity: { type: "entity", domain, required: true } },
});
const tangrams = complete({
  std_light: {
    file: "",
    origin: "shipped",
    definition: { tangram: "std_light", render: button, ...needs("light") },
  },
  light: made("light", { extends: "std_light" }),
  tap: made("tap", { render: button, ...needs(["valve", "switch"]) }),
  lamp: made("lamp", { render: { type: "button", entity: "light.lamp" } }),
  piece: made("piece", { render: { type: "sub_button", entity: "light.lamp" } }),
  upstairs: made("upstairs", { render: { type: "section", cards: [] } }),
  title: made("title", { render: { type: "heading", name: "A" } }),
  shown: made("shown", {
    render: { type: "canvas", elements: [] },
    variants: { On: { states: { "media_player.tv": "on" } } },
  }),
  plain: made("plain", { render: { type: "canvas", elements: [] } }),
  garden: made("garden", { render: { type: "section", cards: [] }, category: "Garden" }),
  bad: made("bad", { render: 1 }),
});

test.each([
  ["light", "Lights and switches"],
  ["tap", "Climate and water"],
  ["lamp", "Lights and switches"],
  ["piece", "Lights and switches"],
  ["upstairs", "Home and rooms"],
  ["title", "Controls and headings"],
  ["shown", "Media"],
  ["plain", "Other"],
  ["garden", "Garden"],
  ["bad", "With errors"],
])("%s stands under %s", (id, title) => {
  expect(categoryOf(id, tangrams)).toBe(title);
});

test("yours stand in the library's order, then your own categories, then the rest", () => {
  const ids = Object.keys(tangrams).filter((id) => id !== "std_light");
  const shelves = categorised(
    ids.map((id) => ({ id })),
    tangrams,
  );
  expect(shelves.map(({ title }) => title)).toEqual([
    "Home and rooms",
    "Lights and switches",
    "Climate and water",
    "Media",
    "Controls and headings",
    "Garden",
    "Other",
    "With errors",
  ]);
  expect(shelves.flatMap(({ of }) => of)).toHaveLength(ids.length);
  expect(categoriesIn(tangrams).at(-1)).toBe("Garden");
});
