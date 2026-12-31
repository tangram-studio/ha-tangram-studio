import { withUnit } from "./themes";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { Hass } from "../ha/types";
import type { Snapshot } from "./registry-client";
import { THEME_ORDER } from "./theme-order";
import { THEME_DEFAULTS } from "./theme-defaults";
import {
  THEME_GROUPS,
  globalThemes,
  themeChoices,
  themeClass,
  themeIds,
  themeOn,
  themeSchema,
  themeVariables,
  variablesOf,
} from "./themes";

const root = join(__dirname, "..", "..");

it("groups exactly the variables docs/theme-variables.md lists, under its headings", () => {
  const doc = readFileSync(join(root, "docs", "theme-variables.md"), "utf8");
  const listed: { label: string; variables: string[] }[] = [];
  for (const line of doc.split("\n")) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) listed.push({ label: heading[1]!, variables: [] });
    const row = /^\| `--tangram-([a-z0-9-]+)` \|/.exec(line);
    if (row) listed.at(-1)!.variables.push(row[1]!);
  }
  expect(THEME_GROUPS).toEqual(listed.filter((group) => group.variables.length));
});

it("knows each variable's default as docs/theme-variables.md gives it, shortened", () => {
  const doc = readFileSync(join(root, "docs", "theme-variables.md"), "utf8");
  const short = (cell: string) => {
    const text = cell
      .replaceAll(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replaceAll("`", "")
      .replaceAll(/ \([^)]*\)/g, "")
      .split(/[;:] |\. |, (?!then |else |in dark mode |\d+ on )/)[0]!
      .trim();
    const modes = text.split(", in dark mode ");
    return modes.length === 2 ? modes : text;
  };
  const listed = Object.fromEntries(
    [...doc.matchAll(/^\| `--tangram-([a-z0-9-]+)` \|.*\| ([^|]+) \|$/gm)].map((row) => [
      row[1]!,
      short(row[2]!),
    ]),
  );
  expect(THEME_DEFAULTS).toEqual(listed);
});

it("has every shipped look in the order of the lists, Tile first", () => {
  const folder = join(root, "custom_components/tangram_studio/shipped/themes");
  const themes = Object.fromEntries(
    readdirSync(folder).map((file) => {
      const definition = parse(readFileSync(join(folder, file), "utf8")) as { theme: string };
      return [definition.theme, { definition, file, origin: "shipped" as const }];
    }),
  );
  const mine = { definition: { theme: "a", name: "A" }, file: "a", origin: "studio" as const };
  expect(themeIds({ mine, ...themes })).toEqual([
    ...THEME_ORDER,
    "mine",
    "glow",
    "paper",
    "small_corners",
  ]);
});

it("reads every shipped theme", () => {
  const folder = join(root, "custom_components", "tangram_studio", "shipped", "themes");
  const files = readdirSync(folder).filter((file) => file.endsWith(".yaml"));
  expect(files.sort()).toEqual([
    "dusk.yaml",
    "glass.yaml",
    "glow.yaml",
    "midnight.yaml",
    "paper.yaml",
    "pill.yaml",
    "small_corners.yaml",
    "soft.yaml",
    "tile.yaml",
  ]);
  for (const file of files) {
    const definition: unknown = parse(readFileSync(join(folder, file), "utf8"));
    expect(themeSchema.safeParse(definition).success, file).toBe(true);
  }
});

it("has no shadow as one that can stand beside another", () => {
  const theme = { theme: "a", values: { "box-shadow": "none", "on-shadow": "none" } };
  expect(themeVariables(theme, false)).toEqual({
    "--tangram-box-shadow": "0 0 transparent",
    "--tangram-on-shadow": "none",
  });
});

it.each(["bubble", "high_contrast"])("reads %s, a theme the documentation offers", (name) => {
  const text = readFileSync(join(root, "site", "themes", `${name}.yaml`), "utf8");
  expect(themeSchema.safeParse(parse(text)).success).toBe(true);
});

describe("themeSchema", () => {
  it("refuses a variable that does not exist", () => {
    const result = themeSchema.safeParse({ theme: "a", values: { "slider-colour": "red" } });
    expect(result.error?.issues[0]?.message).toContain("no variable --tangram-slider-colour");
  });
  it("refuses what would end the declaration", () => {
    for (const text of ["red; color: blue", "red } body { x: y", "</style>"]) {
      expect(themeSchema.safeParse({ theme: "a", values: { "tint-color": text } }).success).toBe(
        false,
      );
    }
  });
  it("takes numbers, as text", () => {
    const parsed = themeSchema.parse({ theme: "a", values: { "title-weight": 600 } });
    expect(themeVariables(parsed, false)).toEqual({ "--tangram-title-weight": "600" });
  });
});

it("a mode's values win over the shared ones", () => {
  const theme = themeSchema.parse({
    theme: "a",
    values: { "tint-color": "blue", "slider-color": "blue" },
    modes: { dark: { "tint-color": "navy" } },
  });
  expect(themeVariables(theme, true)).toEqual({
    "--tangram-tint-color": "navy",
    "--tangram-slider-color": "blue",
  });
  expect(themeVariables(theme, false)["--tangram-tint-color"]).toBe("blue");
});

describe("themeOn", () => {
  const snapshot = {
    tangrams: {},
    errors: [],
    themes: {
      blue: {
        file: "blue.yaml",
        origin: "shipped",
        definition: { theme: "blue", values: { "tint-color": "blue" } },
      },
      broken: {
        file: "themes/b.yaml",
        origin: "file",
        definition: { theme: "broken", values: { nope: "1" } },
      },
      small: {
        file: "themes/s.yaml",
        origin: "file",
        definition: { theme: "small", add_on: true, values: { "border-radius": "8px" } },
      },
    },
  } as unknown as Snapshot;
  const hass = {
    themes: {
      darkMode: true,
      themes: {
        sunset: { "primary-color": "orange", modes: { dark: { "primary-color": "red" } } },
      },
    },
  } as unknown as Hass;

  it("a look first, every variable it leaves out back at its default", () => {
    const { variables, problem } = themeOn(hass, snapshot, "blue");
    expect(problem).toBeUndefined();
    expect(variables["--tangram-tint-color"]).toBe("blue");
    expect(Object.keys(variables)).toHaveLength(
      THEME_GROUPS.flatMap((group) => group.variables).length,
    );
    expect(new Set(Object.values(variables))).toEqual(new Set(["blue", "initial"]));
  });
  it("an add-on sets only its own values", () => {
    expect(themeOn(hass, snapshot, "small").variables).toEqual({
      "--tangram-border-radius": "8px",
    });
  });
  it("several, each over those before it; a look starts afresh", () => {
    expect(themeOn(hass, snapshot, ["blue", "small"]).variables).toMatchObject({
      "--tangram-tint-color": "blue",
      "--tangram-border-radius": "8px",
    });
    expect(themeOn(hass, snapshot, ["small", "blue"]).variables).toMatchObject({
      "--tangram-tint-color": "blue",
      "--tangram-border-radius": "initial",
    });
  });
  it("one that cannot be used leaves the others", () => {
    const { variables, problem } = themeOn(hass, snapshot, ["none", "small"]);
    expect(variables).toEqual({ "--tangram-border-radius": "8px" });
    expect(problem).toContain('no theme "none"');
  });
  it("otherwise a Home Assistant theme of that name, in the page's mode", () => {
    expect(themeOn(hass, snapshot, "sunset").variables).toEqual({ "--primary-color": "red" });
  });
  it("says what is wrong", () => {
    expect(themeOn(hass, snapshot, "broken").problem).toContain(
      "themes/b.yaml: values: nope: there is no variable",
    );
    expect(themeOn(hass, snapshot, "none").problem).toContain('no theme "none"');
    expect(themeOn(hass, undefined, "none").problem).toBeUndefined();
  });
});

describe("add-ons used everywhere", () => {
  const entry = (definition: object) => ({ definition, file: "a.yaml", origin: "file" as const });
  const snapshot = {
    tangrams: {},
    errors: [],
    theme: ["round", "strong"],
    themes: {
      round: entry({ theme: "round", values: { "border-radius": "28px", "icon-radius": "9px" } }),
      square: entry({ theme: "square", values: { "border-radius": "0" } }),
      strong: entry({ theme: "strong", add_on: true, values: { "border-width": "2px" } }),
      thin: entry({ theme: "thin", add_on: true, values: { "border-width": "1px" } }),
    },
  } as unknown as Snapshot;
  const on = (theme: string | string[]) => {
    const { variables } = themeOn({} as Hass, snapshot, theme);
    return [variables["--tangram-border-radius"], variables["--tangram-border-width"]];
  };

  it("are told from the look", () => {
    expect(globalThemes(snapshot)).toEqual({ look: "round", addOns: ["strong"] });
    expect(globalThemes({ ...snapshot, theme: "strong" })).toEqual({
      look: "tile",
      addOns: ["strong"],
    });
    expect(globalThemes({ ...snapshot, theme: null })).toEqual({ look: "tile", addOns: [] });
  });

  it("are set together with it", () => {
    expect(variablesOf(snapshot, snapshot.theme, false)).toEqual({
      "--tangram-border-radius": "28px",
      "--tangram-icon-radius": "9px",
      "--tangram-border-width": "2px",
    });
    expect(variablesOf(snapshot, ["strong", "square"], false)).toEqual({
      "--tangram-border-radius": "0px",
    });
  });

  it("stay on a card with a look of its own, under the card's own add-ons", () => {
    expect(on("square")).toEqual(["0px", "2px"]);
    expect(on(["square", "thin"])).toEqual(["0px", "1px"]);
    expect(on(["thin", "square"])).toEqual(["0px", "2px"]);
    // No look here: they come from around the card.
    expect(on("thin")).toEqual([undefined, "1px"]);
  });
});

describe("themeClass", () => {
  const snapshot = {
    tangrams: {},
    errors: [],
    themes: {
      blue: { file: "b.yaml", origin: "shipped", definition: { theme: "blue", values: {} } },
    },
  } as unknown as Snapshot;
  const hass = { themes: { darkMode: false, themes: { "My Sunset": {} } } } as unknown as Hass;

  it("names a class for each theme, a Home Assistant one's in lower case with -", () => {
    expect(themeClass(hass, snapshot, "blue")).toEqual({ className: "tgs-theme-blue" });
    expect(themeClass(hass, snapshot, "My Sunset")).toEqual({ className: "tgs-theme-my-sunset" });
    expect(themeClass(hass, snapshot, "none")).toEqual({
      problem: expect.stringContaining('no theme "none"') as string,
    });
  });
  it("one class for several, kept when one of them is missing", () => {
    expect(themeClass(hass, snapshot, ["blue", "My Sunset"])).toEqual({
      className: "tgs-theme-blue-my-sunset",
    });
    const some = themeClass(hass, snapshot, ["blue", "none"]);
    expect(some.className).toBe("tgs-theme-blue-none");
    expect(some.problem).toContain('no theme "none"');
    expect(themeClass(hass, snapshot, [])).toEqual({});
  });
});

it("offers this library's looks by name, its add-ons, then Home Assistant's themes", () => {
  const snapshot = {
    themes: {
      sea: { file: "s", origin: "studio", definition: { theme: "sea", name: "Sea" } },
      blue: { file: "b", origin: "shipped", definition: { theme: "blue" } },
      arc: { file: "a", origin: "file", definition: { theme: "arc", add_on: true } },
    },
  } as unknown as Snapshot;
  const hass = { themes: { themes: { Nord: {}, sea: {} } } } as unknown as Hass;
  expect(themeChoices(hass, snapshot)).toEqual([
    { value: "blue", label: "blue" },
    { value: "sea", label: "Sea" },
    { value: "arc", label: "arc", addOn: true },
    { value: "Nord", label: "Nord (Home Assistant)" },
  ]);
});

describe("a number without a unit", () => {
  it("gets the one its variable needs, and one that needs none stays", () => {
    expect(withUnit("border-radius", "12")).toBe("12px");
    expect(withUnit("title-weight", "500")).toBe("500");
    expect(withUnit("border-radius", "1em")).toBe("1em");
  });

  it("gives padding one for each side, and leaves what is worked out alone", () => {
    expect(withUnit("padding", "8  12px 0")).toBe("8px 12px 0px");
    expect(withUnit("padding", "calc(2 * var(--x))")).toBe("calc(2 * var(--x))");
  });

  it("takes a fraction of an opacity as CSS writes it", () => {
    expect(withUnit("off-opacity", "0.6")).toBe("60%");
    expect(withUnit("off-opacity", "60")).toBe("60%");
    expect(withUnit("off-opacity", "0")).toBe("0%");
  });

  it("takes a small line height for so many times the text", () => {
    expect(withUnit("row-line-height", "1.4")).toBe("1.4");
    expect(withUnit("row-line-height", "20")).toBe("20px");
  });
});
