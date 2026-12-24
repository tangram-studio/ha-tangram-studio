import { expect, it } from "vitest";
import { THEME_VARIABLES } from "../tangram/themes";
import { themeSchema } from "../tangram/themes";
import { choicesFor } from "./theme-choices";

it("offers only values a theme takes, each once", () => {
  for (const name of THEME_VARIABLES) {
    const values = choicesFor(name).map(({ value }) => value);
    expect(new Set(values).size, name).toBe(values.length);
    for (const value of values)
      expect(themeSchema.safeParse({ theme: "a", values: { [name]: value } }).success).toBe(true);
  }
});

it("offers what suits the variable", () => {
  const labels = (name: string) => choicesFor(name).map(({ label }) => label);
  expect(labels("title-weight")).toContain("Bold");
  expect(labels("title-style")).toEqual(["Normal", "Italic"]);
  expect(labels("border-radius")).toContain("Pill");
  expect(labels("background")).toContain("Card");
  expect(labels("tint-opacity")).toContain("50%");
  expect(labels("sub-brightness-factor")).toEqual([]);
});
