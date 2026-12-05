import { expect, it } from "vitest";
import type { Theme } from "../tangram/themes";
import { asHex, valueAt, withValue } from "./theme-draft";

const theme: Theme = { theme: "a", values: { "tint-color": "red" } };

it("sets and takes away values, in each column", () => {
  const dark = withValue(theme, "dark", "tint-color", " navy ");
  expect(dark).toEqual({
    theme: "a",
    values: { "tint-color": "red" },
    modes: { dark: { "tint-color": "navy" } },
  });
  expect(valueAt(dark, "dark", "tint-color")).toBe("navy");
  expect(withValue(dark, "dark", "tint-color", "")).toEqual(theme);
  expect(withValue(theme, "values", "tint-color", "")).toEqual({ theme: "a" });
});

it("gives a colour picker only what it can show", () => {
  expect(asHex("#2A7AD5")).toBe("#2a7ad5");
  expect(asHex("var(--blue-color)")).toBeUndefined();
});
