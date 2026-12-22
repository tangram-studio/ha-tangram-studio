import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { Hass } from "../ha/types";
import type { Snapshot } from "./registry-client";
import { THEME_DEFAULTS } from "./theme-defaults";
import {
  THEME_GROUPS,
  themeChoices,
  themeClass,
  themeOn,
  themeSchema,
  themeVariables,
} from "./themes";

const root = join(__dirname, "..", "..");

it("groups exactly the variables docs/theming.md lists, under its headings", () => {
  const doc = readFileSync(join(root, "docs", "theming.md"), "utf8");
  const listed: { label: string; variables: string[] }[] = [];
  for (const line of doc.split("\n")) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) listed.push({ label: heading[1]!, variables: [] });
    const row = /^\| `--tangram-([a-z0-9-]+)` \|/.exec(line);
    if (row) listed.at(-1)!.variables.push(row[1]!);
  }
  expect(THEME_GROUPS).toEqual(listed.filter((group) => group.variables.length));
});

it("knows each variable's default as docs/theming.md gives it, shortened", () => {
  const doc = readFileSync(join(root, "docs", "theming.md"), "utf8");
  const short = (cell: string) =>
    cell
      .replaceAll(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replaceAll("`", "")
      .replaceAll(/ \([^)]*\)/g, "")
      .split(/[;:] |\. |, (?!then |else |in dark mode |\d+ on )/)[0]!
      .trim();
  const listed = Object.fromEntries(
    [...doc.matchAll(/^\| `--tangram-([a-z0-9-]+)` \|.*\| ([^|]+) \|$/gm)].map((row) => [
      row[1]!,
      short(row[2]!),
    ]),
  );
  expect(THEME_DEFAULTS).toEqual(listed);
});

it("reads every shipped theme", () => {
  const folder = join(root, "custom_components", "tangram_studio", "shipped", "themes");
  const files = readdirSync(folder).filter((file) => file.endsWith(".yaml"));
  expect(files.sort()).toEqual([
    "blue.yaml",
    "bubble.yaml",
    "default.yaml",
    "slight_rounding.yaml",
    "tile.yaml",
  ]);
  for (const file of files) {
    const definition: unknown = parse(readFileSync(join(folder, file), "utf8"));
    expect(themeSchema.safeParse(definition).success, file).toBe(true);
  }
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

  it("a tangram theme first", () => {
    expect(themeOn(hass, snapshot, "blue")).toEqual({
      variables: { "--tangram-tint-color": "blue" },
      problem: undefined,
    });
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
    expect(themeClass(hass, snapshot, "none").problem).toContain('no theme "none"');
  });
});

it("offers this library's themes by name first, then Home Assistant's", () => {
  const snapshot = {
    themes: {
      sea: { file: "s", origin: "studio", definition: { theme: "sea", name: "Sea" } },
      blue: { file: "b", origin: "shipped", definition: { theme: "blue" } },
    },
  } as unknown as Snapshot;
  const hass = { themes: { themes: { Nord: {}, sea: {} } } } as unknown as Hass;
  expect(themeChoices(hass, snapshot)).toEqual([
    { value: "blue", label: "blue" },
    { value: "sea", label: "Sea" },
    { value: "Nord", label: "Nord (Home Assistant)" },
  ]);
});
