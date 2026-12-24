import { describe, expect, it } from "vitest";
import { cssValue, wellFormed } from "../schema/css-value";
import { DARK } from "./dark-palette";
import { lookVariables, modesOf, rgbOf, themeVariables } from "./themes";

const base = {
  "--card-background-color": "#fff",
  "--ha-card-background": "var(--card-background-color)",
};
const themes = {
  darkMode: false,
  themes: {
    Square: { "ha-card-border-radius": "0px", "accent-color": "#f80" },
    Night: { modes: { dark: { "primary-color": "#123456" } } },
  },
};

describe("themes", () => {
  it("turn hex colours into rgb too", () => {
    expect(rgbOf("#f80")).toBe("255, 136, 0");
    expect(rgbOf("red")).toBeUndefined();
    expect(themeVariables(themes.themes.Square, false)).toEqual({
      "--ha-card-border-radius": "0px",
      "--accent-color": "#f80",
      "--rgb-accent-color": "255, 136, 0",
    });
  });
  it("take the mode's own variables", () => {
    expect(themeVariables(themes.themes.Night, true)).toMatchObject({
      "--primary-color": "#123456",
    });
    expect(themeVariables(themes.themes.Night, false)).toEqual({});
    expect(modesOf(themes.themes.Night)).toEqual(["dark"]);
    expect(modesOf(themes.themes.Square)).toEqual(["light", "dark"]);
  });
  it("set nothing when the page already looks that way", () => {
    expect(lookVariables({}, themes, base, {})).toEqual({});
    expect(lookVariables({ dark: false }, themes, base, {})).toEqual({});
  });
  it("show dark on a light page, from the palette", () => {
    const out = lookVariables({ dark: true }, themes, base, {});
    expect(out["--card-background-color"]).toBe(DARK["--card-background-color"]);
    expect(out["--ha-card-background"]).toBe("var(--card-background-color)");
    expect(out["color-scheme"]).toBe("dark");
  });
  it("show light on a dark page, back to the base", () => {
    const page = { "--card-background-color": "#1c1c1c", "--only-dark": "1px" };
    const out = lookVariables({ dark: false }, { ...themes, darkMode: true }, base, page);
    expect(out["--card-background-color"]).toBe("#fff");
    expect(out["--only-dark"]).toBe("initial");
  });
  it("lay a theme on top", () => {
    const out = lookVariables({ theme: "Square" }, themes, base, {});
    expect(out["--ha-card-border-radius"]).toBe("0px");
  });
});

describe("wellFormed", () => {
  it("keeps what an inline style can hold", () => {
    expect(wellFormed("var(--ha-space-3)")).toBe(true);
    expect(wellFormed("color-mix(in srgb, var(--a) 30%, transparent)")).toBe(true);
    expect(wellFormed('"a ( b"')).toBe(true);
  });
  it("drops a value that would swallow the declarations after it", () => {
    // As Home Assistant 2026.12's stylesheet has it.
    expect(wellFormed("var(--ha-space-3)@layer wa-utilities{@supports (scrollbar-gutter")).toBe(
      false,
    );
    expect(wellFormed("calc(1px")).toBe(false);
    expect(wellFormed("a)")).toBe(false);
    expect(wellFormed('"open')).toBe(false);
    for (const value of ["#fff /*", "rgb(0 0 0", "'a", "red; x: y"])
      expect([value, cssValue.safeParse(value).success]).toEqual([value, false]);
    expect(cssValue.safeParse("0 1px 2px rgb(0 0 0 / 20%)").success).toBe(true);
  });
});

describe("the look's variables in a style attribute", () => {
  it("hold only values that cannot swallow the declarations after them", () => {
    const broken = "var(--ha-space-3)@layer wa-utilities{@supports (scrollbar-gutter";
    const page = { "--wa-form-control-padding-inline": broken, "--primary-color": "#03a9f4" };
    const out = lookVariables({ dark: true }, { darkMode: true, themes: {} } as never, {}, page);
    expect(out).not.toHaveProperty("--wa-form-control-padding-inline");
    for (const value of Object.values(out)) expect(wellFormed(value)).toBe(true);
  });
  it("from the dark palette are all well formed", () => {
    for (const [name, value] of Object.entries(DARK))
      expect([name, wellFormed(value)]).toEqual([name, true]);
  });
});
