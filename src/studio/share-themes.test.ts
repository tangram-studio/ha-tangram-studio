import { describe, expect, it } from "vitest";
import type { ThemeEntry } from "../tangram/themes";
import { parseBundle } from "./share";
import { readShared, themeStatus, themesNamed, themesText, withThemes } from "./share-themes";

const dusk = {
  theme: "dusk",
  name: "Dusk",
  values: { "border-radius": "4px" },
  modes: { dark: { "tint-opacity": "40%" } },
};
const entry = (definition: unknown, origin: ThemeEntry["origin"]): ThemeEntry => ({
  definition,
  origin,
  file: "",
});
const themes = {
  dusk: entry(dusk, "studio"),
  edges: entry({ theme: "edges", add_on: true }, "file"),
  pill: entry({ theme: "pill" }, "shipped"),
};
const lamp = {
  tangram: "lamp",
  render: { type: "stack", theme: ["pill", "dusk"], parts: [{ type: "button", theme: "edges" }] },
};

describe("sharing themes", () => {
  it("comes back as it was", () => {
    const parsed = parseBundle(themesText([dusk, themes.edges.definition]));
    if ("error" in parsed) throw new Error(parsed.error);
    expect(parsed.tangrams).toEqual([]);
    expect(parsed.themes.map(({ id }) => id)).toEqual(["dusk", "edges"]);
    expect(parsed.themes[0]!.definition).toEqual(dusk);
    expect(themeStatus(parsed.themes[0]!, themes)).toBe("same");
  });

  it("goes with the tangram that names it, but for the ones that ship", () => {
    expect(themesNamed([lamp], themes)).toEqual(["dusk", "edges"]);
    expect(
      themesNamed([{ tangram: "x", render: { type: "button", theme: "toString" } }], themes),
    ).toEqual([]);
  });

  it("stands beside tangrams in one text", () => {
    const parsed = parseBundle(
      `tangram: lamp\nrender: { type: button }\n---\n${themesText([dusk])}`,
    );
    expect(parsed).toMatchObject({ tangrams: [{ id: "lamp" }], themes: [{ id: "dusk" }] });
  });

  it("says when one is new, or another by the same id", () => {
    expect(themeStatus({ id: "dawn", definition: { theme: "dawn" } }, themes)).toBe("new");
    expect(themeStatus({ id: "constructor", definition: {} }, themes)).toBe("new");
    expect(themeStatus({ id: "dusk", definition: { theme: "dusk" } }, themes)).toBe("different");
  });

  it("is named by its new id where a tangram names it", () => {
    const { render } = withThemes(lamp, { dusk: "dusk_2" });
    expect(render.theme).toEqual(["pill", "dusk_2"]);
    expect(render.parts[0]!.theme).toBe("edges");
    expect(lamp.render.theme).toEqual(["pill", "dusk"]);
  });

  it("says what is wrong", () => {
    const wrong = readShared({ theme: "dusk", values: { "no-such": "1px" } });
    expect("problems" in wrong && wrong.problems.join()).toContain("--tangram-no-such");
    expect(parseBundle("theme: a\n---\ntheme: a\n")).toMatchObject({
      error: expect.stringContaining("twice"),
    });
    expect(parseBundle("Slate:\n  primary-color: red\n")).toMatchObject({
      error: expect.stringContaining("theme:"),
    });
  });
});
