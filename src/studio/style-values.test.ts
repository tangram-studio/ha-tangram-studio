import { describe, expect, it } from "vitest";
import { THEME_DEFAULTS } from "../tangram/theme-defaults";
import { THEME_GROUPS, THEME_VARIABLES, variableKind } from "../tangram/themes";
import { choicesFor } from "./theme-choices";
import {
  STYLED,
  asStyleValue,
  styleAsTheme,
  styleProblem,
  styledAs,
  themeOfModes,
} from "./style-values";

describe("a part's style, in the settings of a theme", () => {
  it("has the units a theme has", () => {
    const style = { icon_size: 24, icon_off_opacity: 30, title_weight: 500, padding: "8 16" };
    expect(styleAsTheme(style).values).toEqual({
      "icon-size": "24px",
      "icon-off-opacity": "30%",
      "title-weight": "500",
      padding: "8px 16px",
    });
  });

  it("leaves out what a parameter gives, and anything that is no block", () => {
    expect(styleAsTheme({ icon_size: { $param: "size" } }).values).toEqual({});
    expect(styleAsTheme(undefined).values).toEqual({});
  });

  it("is written as a style block has it", () => {
    expect(asStyleValue("icon-size", "24px")).toBe(24);
    expect(asStyleValue("icon-off-opacity", "30%")).toBe(30);
    expect(asStyleValue("title-weight", "500")).toBe(500);
    expect(asStyleValue("padding", "8px 16px")).toBe("8px 16px");
    expect(asStyleValue("title-color", " red ")).toBe("red");
    expect(asStyleValue("icon-size", " ")).toBeUndefined();
  });

  it("says why a value cannot be used", () => {
    expect(styleProblem("icon-size", "24px")).toBeUndefined();
    expect(styleProblem("icon-size", "2em")).toBe("Not a length in px, such as 16px");
    expect(styleProblem("icon-size", { $param: "size" })).toBeUndefined();
    expect(styleProblem("title-weight", 1200)).toMatch(/weight/);
  });

  it("takes some of the values offered for every variable that has any", () => {
    for (const name of THEME_VARIABLES) {
      const offered = choicesFor(name);
      if (offered.length)
        expect(
          offered.some((c) => !styleProblem(name, c.value)),
          name,
        ).toBe(true);
    }
  });

  it("writes a number for a default that has a unit", () => {
    for (const [name, usual] of Object.entries(THEME_DEFAULTS))
      if (variableKind(name) === "length" && typeof usual === "string" && /^\d+px$/.test(usual))
        expect(asStyleValue(name, usual), name).toBe(parseInt(usual));
  });
});

it("a theme of two modes says once what is the same in both", () => {
  const light = { "--tangram-icon-size": "24px", "--tangram-background": "white", "--other": "1" };
  const dark = { "--tangram-icon-size": "24px", "--tangram-background": "initial" };
  expect(themeOfModes(light, dark)).toEqual({
    theme: "under",
    values: { "icon-size": "24px" },
    modes: { light: { background: "white" }, dark: {} },
  });
});

describe("the groups of each part", () => {
  const labels = THEME_GROUPS.map(({ label }) => label);
  it("are groups of the Themes page", () => {
    for (const groups of Object.values(STYLED))
      for (const group of groups) expect(labels).toContain(group);
  });
  it("offers the rest only where there are parts inside", () => {
    expect(styledAs("icon")).toEqual({ first: ["Icon"], holds: false });
    expect(styledAs("stack").holds).toBe(true);
    expect(styledAs("unknown")).toEqual({ first: ["Card", "Icon", "Text"], holds: true });
  });
});
