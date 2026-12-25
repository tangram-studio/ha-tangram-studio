import { expect, it } from "vitest";
import { isColorVariable, THEME_VARIABLES } from "../tangram/themes";
import { asCss, canFade, scaleOf, suggestions, variablesFor } from "./css-value-model";

/** Enough of `CSS.supports` for the values below. */
const supports = (property: string, value: string): boolean =>
  /var\(/.test(value) ||
  (/color|background/.test(property)
    ? /^(#|rgb|white)/.test(value)
    : /^[\d.]+(px|%)?$/.test(value));

it("writes a default as CSS, where it is one", () => {
  expect(asCss("padding", "8px", supports)).toBe("8px");
  expect(asCss("focus-color", "--primary-color", supports)).toBe("var(--primary-color)");
  expect(asCss("border-width", "--ha-card-border-width, then 1px", supports)).toBe(
    "var(--ha-card-border-width, 1px)",
  );
  expect(asCss("background", "--a, then --b", supports)).toBe("var(--a, var(--b))");
  expect(asCss("title-color", "the text colour", supports)).toBeUndefined();
  expect(asCss("menu-selected-color", "--primary-color at 18%", supports)).toBeUndefined();
});

it("puts a percentage and a factor on a slider", () => {
  const percent = scaleOf("tint-opacity")!;
  expect(["65%", "0.6", "1", "var(--x)", undefined].map(percent.at)).toEqual([
    65,
    60,
    100,
    undefined,
    undefined,
  ]);
  expect(percent.text(30)).toBe("30%");
  const factor = scaleOf("light-icon-factor")!;
  expect(factor.at("0.8")).toBe(0.8);
  expect(factor.text(1.16)).toBe("1.16");
  expect(scaleOf("border-radius")).toBeUndefined();
});

const PAGE = { "--primary-color": "#009ac7", "--divider-color": "#eee", "--ha-space-2": "8px" };
const variables = variablesFor("background", PAGE, supports);

it("offers the variables that hold what the setting takes", () => {
  const names = variables.map(({ label }) => label);
  expect(names).toContain("--primary-color");
  expect(names).toContain("--tangram-surface-color");
  expect(names).not.toContain("--ha-space-2");
  expect(names).not.toContain("--tangram-background");
  expect(names).not.toContain("--tangram-gap");
  expect(variablesFor("gap", PAGE, supports)[0]!.value).toBe("var(--ha-space-2)");
});

const offered = (text: string, caret = text.length) =>
  suggestions("background", { text, caret }, variables);

it("offers the values that suit it before anything is typed", () => {
  expect(suggestions("border-radius", undefined, [])[0]).toMatchObject({ text: "0px" });
});

it("finds a variable by a part of its name", () => {
  expect(offered("--divi")[0]).toMatchObject({ text: "var(--divider-color)" });
  expect(offered("surface").map(({ text }) => text)).toContain("var(--tangram-surface-color)");
  expect(offered("#2")).toEqual([]);
});

it("puts a variable in the place of the word at the caret", () => {
  const one = (text: string, caret?: number) =>
    offered(text, caret).find(({ label }) => label === "--tangram-divider-color");
  expect(one("var(--tangram-div")).toMatchObject({ text: "var(--tangram-divider-color)" });
  expect(one("var(--tangram-div)", 17)).toMatchObject({ text: "var(--tangram-divider-color)" });
  const mixed = one("color-mix(in srgb, --tangram-div 20%, red)", 32)!;
  expect(mixed.text).toBe("color-mix(in srgb, var(--tangram-divider-color) 20%, red)");
  expect(mixed.text.slice(0, mixed.caret)).toMatch(/divider-color\)$/);
});

it("offers an opacity for what is behind or around something, not for text, icons or tints", () => {
  const colors = [...THEME_VARIABLES].filter(isColorVariable);
  const not = colors.filter((name) => !canFade(name));
  expect(not.filter((name) => /background|border/.test(name))).toEqual([]);
  for (const name of ["title-color", "icon-color", "tint-color", "slider-color", "line-color"])
    expect(not).toContain(name);
  for (const name of ["background", "border-color", "popup-backdrop-color", "divider-color"])
    expect(canFade(name)).toBe(true);
  expect(canFade("border-width")).toBe(false);
});
