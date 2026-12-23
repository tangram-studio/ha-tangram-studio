import { expect, it } from "vitest";
import type { Theme } from "../tangram/themes";
import { asHex, valueAt, valueProblem, valueProblems, withExtend, withValue } from "./theme-draft";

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

it("says which values a browser would not take, asking it by what the variable is", () => {
  const asked: string[] = [];
  const supports = (property: string, value: string) => {
    asked.push(property);
    return value !== "wrong";
  };
  expect(valueProblem("title-size", "wrong", supports)).toContain("such as 16px");
  expect(valueProblem("title-color", "wrong", supports)).toContain("a colour");
  expect(valueProblem("background", "red", supports)).toBeUndefined();
  expect(valueProblem("border-radius", "8px", supports)).toBeUndefined();
  expect(valueProblem("nav-bar-shadow", "none", supports)).toBeUndefined();
  expect(asked).toEqual(["margin-left", "color", "background", "border-radius", "box-shadow"]);
  expect(valueProblem("title-size", " ", supports)).toBeUndefined();
});

it("takes no gradient where the icon's colour is mixed in", () => {
  const supports = (property: string, value: string) =>
    property === "background" || !value.includes("gradient");
  const gradient = "linear-gradient(red, blue)";
  expect(valueProblem("icon-background", gradient, supports)).toContain("a colour");
  expect(valueProblem("icon-background", "red", supports)).toBeUndefined();
  expect(valueProblem("background", gradient, supports)).toBeUndefined();
});

it("wants a percentage where a bare number does nothing", () => {
  const all = () => true;
  expect(valueProblem("tint-opacity", "0.3", all)).toContain("30%");
  expect(valueProblem("light-slider-opacity", "0.3", all)).toContain("30%");
  expect(valueProblem("tint-opacity", "30%", all)).toBeUndefined();
  expect(valueProblem("icon-off-opacity", "0.6", all)).toBeUndefined();
});

it("finds a theme's wrong values in every column", () => {
  const mixed: Theme = {
    theme: "a",
    values: { "title-size": "16px" },
    modes: { dark: { "title-size": "wrong" } },
  };
  expect(valueProblems(mixed, (_, value) => value !== "wrong")).toMatchObject([
    { column: "dark", name: "title-size" },
  ]);
});

it("makes a theme an add-on, and a look again", () => {
  const addOn = withExtend(theme, true);
  expect(addOn).toEqual({ ...theme, extend: true });
  expect(Object.keys(addOn)).toEqual(["theme", "extend", "values"]);
  expect(withExtend(addOn, false)).toEqual(theme);
});
