import { describe, expect, it } from "vitest";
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
