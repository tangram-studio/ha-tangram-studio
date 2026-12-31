import { tooNew } from "../version";
import { DEFAULT_LOOK, THEME_ORDER } from "./theme-order";
import { z } from "zod";
import { cssValue } from "../schema/css-value";
import type { Hass } from "../ha/types";
import type { Snapshot } from "./registry-client";

/**
 * Themes of the library's own (S19): named values for the `--tangram-*`
 * variables, with light and dark ones, and nothing else. The components do not know about them;
 * they read only the variables.
 */

/** Every variable a theme can set, grouped as docs/theme-variables.md lists them (a test keeps them equal). */
export const THEME_GROUPS: { label: string; variables: string[] }[] = [
  {
    label: "Card",
    variables: [
      "background",
      "border-color",
      "border-width",
      "border-radius",
      "box-shadow",
      "on-shadow",
      "backdrop-filter",
      "filter",
      "padding",
      "min-height",
      "gap",
      "content-gap",
      "tint-opacity",
      "light-tint-opacity",
      "tint-color",
      "artwork-blur",
      "artwork-opacity",
      "accent-color",
      "active-color",
      "plain-active-color",
      "error-text-color",
      "off-opacity",
      "surface-color",
      "focus-color",
    ],
  },
  {
    label: "Icon",
    variables: [
      "icon-size",
      "icon-radius",
      "icon-background",
      "icon-tint-opacity",
      "icon-badge-size",
      "tinted-icon-color",
      "plain-icon-color",
      "icon-color",
      "icon-on-color",
      "icon-on-tint-opacity",
      "icon-off-color",
      "icon-off-opacity",
      "light-color",
      "plain-light-color",
      "plain-light-fill-color",
      "sub-active-color",
      "sub-light-color",
      "light-icon-factor",
    ],
  },
  {
    label: "Text",
    variables: [
      "title-size",
      "title-color",
      "title-weight",
      "subtitle-size",
      "subtitle-weight",
      "subtitle-color",
      "title-style",
      "subtitle-style",
      "value-size",
      "text-min-width",
      "line-color",
      "line-width",
      "line-opacity",
      "header-size",
      "header-weight",
      "header-padding",
      "heading-title-color",
      "heading-title-size",
      "heading-title-weight",
      "heading-subtitle-color",
      "heading-subtitle-size",
      "heading-subtitle-weight",
    ],
  },
  {
    label: "Sub-buttons, plus and minus",
    variables: [
      "sub-height",
      "sub-radius",
      "sub-background",
      "sub-border-width",
      "sub-tint-opacity",
      "sub-color",
      "sub-icon-size",
      "sub-text-size",
      "sub-brightness-factor",
      "sub-tinted-color",
      "sub-tinted-icon-color",
      "sub-icon-color",
      "sub-gap",
      "sub-divider-height",
      "sub-divider-spacing",
      "sub-icon-off-opacity",
      "sub-text-icon-size",
      "arrow-size",
      "arrow-background",
      "main-command-background",
      "main-command-color",
      "media-command-background",
      "media-power-on-color",
      "volume-background",
      "volume-color",
      "volume-radius",
    ],
  },
  {
    label: "Slider",
    variables: [
      "slider-color",
      "slider-opacity",
      "light-slider-opacity",
      "slider-colors-opacity",
      "slider-tint-opacity",
      "number-slider-color",
      "slider-handle-color",
      "slider-edge-width",
      "value-background",
      "light-fill-factor",
    ],
  },
  {
    label: "Menu",
    variables: ["menu-background", "menu-border-color", "menu-radius", "menu-selected-color"],
  },
  {
    label: "Rows and badges",
    variables: [
      "row-height",
      "row-gap",
      "row-line-height",
      "row-subtitle-size",
      "row-icon-width",
      "row-icon-gap",
      "bullet-size",
      "bullet-indent",
      "bullet-gap",
      "bullet-color",
      "press-radius",
      "press-color",
      "input-background",
      "input-border-color",
      "input-radius",
      "badge-height",
      "badge-radius",
      "badge-background",
      "badge-border-color",
      "badge-tint-opacity",
      "badge-tinted-icon-color",
    ],
  },
  {
    label: "Stacks",
    variables: ["divider-color", "divider-width", "divider-spacing"],
  },
  {
    label: "Pictures",
    variables: [
      "picture-radius",
      "picture-border-width",
      "picture-background",
      "picture-overlay",
      "picture-text-color",
      "progress-height",
      "progress-color",
      "progress-background",
    ],
  },
  {
    label: "Pop-ups",
    variables: ["popup-background", "popup-width", "popup-radius", "popup-backdrop-color"],
  },
  { label: "Movement", variables: ["motion-speed", "motion-strength"] },
  { label: "Nav bar", variables: ["nav-bar-background", "nav-bar-shadow"] },
  {
    label: "Tabs",
    variables: [
      "tabs-background",
      "tabs-selected-color",
      "tabs-height",
      "tabs-radius",
      "tabs-border-width",
    ],
  },
];

export const THEME_VARIABLES: ReadonlySet<string> = new Set(
  THEME_GROUPS.flatMap((group) => group.variables),
);

/**
 * What a variable's value is, by its name: the one place that says so. A `style` block's schema and
 * the Studio's fields for it are made from this.
 */
export type VariableKind =
  "color" | "length" | "padding" | "percent" | "weight" | "factor" | "font_style" | "text";

export function variableKind(name: string): VariableKind {
  if (name.endsWith("color") || name.endsWith("background")) return "color";
  if (name === "padding" || name.endsWith("-padding")) return "padding";
  if (name.endsWith("-opacity")) return "percent";
  if (name.endsWith("-weight")) return "weight";
  if (/-(factor|speed|strength)$/.test(name)) return "factor";
  if (name.endsWith("-style")) return "font_style";
  if (/(size|radius|height|width|gap|spacing|indent|blur)$/.test(name)) return "length";
  return "text";
}

/** A colour picker suits these; the rest are lengths, numbers or shadows, typed as text. */
export const isColorVariable = (name: string): boolean => variableKind(name) === "color";

/** A variable's key in a `style` block: `title-size` is `title_size`. */
export const styleKey = (name: string): string => name.replaceAll("-", "_");

const UNIT: Partial<Record<VariableKind, string>> = { length: "px", percent: "%" };

const inPixels = (text: string): string => (/^-?\d*\.?\d+$/.test(text) ? `${text}px` : text);

/** A number as CSS takes it for this variable: a size in px, an opacity in %, a weight as it is. */
export function withUnit(name: string, text: string): string {
  const kind = variableKind(name);
  if (kind === "padding")
    return text
      .trim()
      .split(/\s+/)
      .map((side, _, sides) => (sides.every((s) => /^[\w.%-]+$/.test(s)) ? inPixels(side) : side))
      .join(" ");
  // A line height of 1.4 is that many times the text's size, as in CSS; one of 20 is in pixels.
  if (name.endsWith("line-height") && Number(text) < 4) return text;
  // CSS writes an opacity of 60% as 0.6 too; less than 1% is never meant.
  if (kind === "percent" && Number(text) > 0 && Number(text) < 1)
    return `${Number((Number(text) * 100).toFixed(2))}%`;
  return /^\s*-?\d+(\.\d+)?\s*$/.test(text) ? `${text.trim()}${UNIT[kind] ?? ""}` : text;
}

const value = z.union([z.string(), z.number()]).transform(String).pipe(cssValue);

const values = z
  .record(z.string(), value)
  .superRefine((given, ctx) => {
    for (const name of Object.keys(given)) {
      if (!THEME_VARIABLES.has(name)) {
        ctx.addIssue({
          code: "custom",
          path: [name],
          message: `there is no variable --tangram-${name}; the Theming page lists them`,
        });
      }
    }
  })
  .transform((given) =>
    Object.fromEntries(Object.entries(given).map(([name, text]) => [name, withUnit(name, text)])),
  );

/** The `min_version` of a tangram or a theme. */
export const minVersion = z
  .string('write it in quotes, such as "1.10"')
  .regex(/^\d+\.\d+(\.\d+)?$/, "a version, such as 1.3");

export const themeSchema = z.strictObject({
  theme: z.string().regex(/^[a-z0-9_]+$/, "must be lower case letters, digits and _"),
  name: z.string().optional(),
  description: z.string().optional(),
  /** An add-on: over the theme already there. Without it, a theme is a look, and starts afresh. */
  add_on: z.boolean().optional(),
  /** The oldest Tangram Studio that can use it, as a tangram's. */
  min_version: minVersion.optional(),
  values: values.optional(),
  modes: z.strictObject({ light: values.optional(), dark: values.optional() }).optional(),
});
export type Theme = z.infer<typeof themeSchema>;

export interface ThemeEntry {
  definition: unknown;
  file: string;
  origin: "shipped" | "file" | "studio";
  revision?: string;
  writable?: boolean;
}

/**
 * No shadow as one that is not seen: `none` cannot stand in a list of shadows, where an add-on such
 * as Glow has the card's own beside another.
 */
export const drawable = (name: string, text: string): string =>
  name === "box-shadow" && text.trim() === "none" ? "0 0 transparent" : text;

/** The variables a theme sets in a mode, ready for a style: `--tangram-slider-color` and so on. */
export function themeVariables(theme: Theme, dark: boolean): Record<string, string> {
  const result: Record<string, string> = {};
  const mode = dark ? theme.modes?.dark : theme.modes?.light;
  for (const [name, text] of Object.entries({ ...theme.values, ...mode })) {
    result[`--tangram-${name}`] = drawable(name, text);
  }
  return result;
}

/** Every variable taken back to its default: an unset one, so that a `var()` takes its fallback. */
const AFRESH: Readonly<Record<string, string>> = Object.fromEntries(
  [...THEME_VARIABLES].map((name) => [`--tangram-${name}`, "initial"]),
);

/**
 * What a theme sets where another theme may be around it. A look starts afresh: what it leaves out
 * goes back to its default, so it looks the same everywhere. An add-on (`add_on: true`) sets only
 * its own values, over what is there.
 */
export const themeLayer = (theme: Theme, dark: boolean): Record<string, string> =>
  theme.add_on ? themeVariables(theme, dark) : { ...AFRESH, ...themeVariables(theme, dark) };

/** A part's `theme:`: one name or several, the first below. */
export type ThemeNames = string | readonly string[];
export const themeList = (names: unknown): string[] =>
  (Array.isArray(names) ? names : [names]).filter(
    (name): name is string => typeof name === "string" && name !== "",
  );
/** The same as it is written: one name on its own, and nothing for none. */
export const asThemeNames = (names: unknown): string | string[] | undefined => {
  const list = themeList(names);
  return list.length > 1 ? list : list[0];
};

/** A `theme:` as its items: names, and whatever else is written there, such as a parameter. */
const items = (raw: unknown): unknown[] =>
  raw === undefined || raw === null || raw === "" ? [] : Array.isArray(raw) ? raw : [raw];
const joined = (list: unknown[]): unknown => (list.length > 1 ? list : list[0]);

/** A `theme:` as the editors show it: the look, and the add-ons on top of it. */
export function splitTheme(
  raw: unknown,
  addOns: readonly string[],
): { look: unknown; addOns: string[] } {
  const isOne = (item: unknown): item is string => addOns.includes(item as string);
  return { look: items(raw).findLast((item) => !isOne(item)), addOns: items(raw).filter(isOne) };
}

/** A `theme:` with another look, or none, and everything else in it as it was. */
export function withLook(raw: unknown, look: unknown, addOns: readonly string[]): unknown {
  const list = items(raw);
  const at = list.findLastIndex((item) => !addOns.includes(item as string));
  const next = look === undefined || look === null || look === "" ? [] : [look];
  return joined(at < 0 ? [...next, ...list] : list.toSpliced(at, 1, ...next));
}

/** A `theme:` with these add-ons, on top of the look it has. */
export const withAddOns = (
  raw: unknown,
  chosen: readonly string[],
  addOns: readonly string[],
): unknown => joined([...items(raw).filter((item) => !addOns.includes(item as string)), ...chosen]);

/** A theme from the snapshot, checked; a message when it cannot be used. */
export function readTheme(
  snapshot: Snapshot | undefined,
  id: string,
): { theme?: Theme; problem?: string } {
  const entry = snapshot?.themes?.[id];
  if (!entry) return { problem: `there is no theme "${id}"` };
  const newer = tooNew(entry.definition);
  if (newer) return { problem: `${entry.file}: ${newer}` };
  const parsed = themeSchema.safeParse(entry.definition);
  if (parsed.success) return { theme: parsed.data };
  const issue = parsed.error.issues[0]!;
  return { problem: `${entry.file}: ${[...issue.path, issue.message].join(": ")}` };
}

const isDark = (hass: Hass | undefined): boolean => hass?.themes?.darkMode === true;

/** The themes on every card of this user: everyone's, and the add-ons that are theirs alone. */
const themesHere = (snapshot: Snapshot | undefined): string[] => [
  ...new Set([...themeList(snapshot?.theme), ...(snapshot?.own_add_ons ?? [])]),
];

/** What this user's cards have: the look, Tile until another is chosen, and the add-ons on top. */
export const globalThemes = (snapshot: Snapshot | undefined): GlobalThemes =>
  splitGlobal(snapshot, themesHere(snapshot));

/** What everyone's cards have: the global theme, as it is chosen and saved. */
export const everyonesThemes = (snapshot: Snapshot | undefined): GlobalThemes =>
  splitGlobal(snapshot, themeList(snapshot?.theme));

interface GlobalThemes {
  look: string;
  addOns: string[];
}
function splitGlobal(snapshot: Snapshot | undefined, names: string[]): GlobalThemes {
  const look = names.findLast((name) => !isAddOn(snapshot?.themes?.[name]));
  return {
    look: look ?? DEFAULT_LOOK,
    addOns: names.filter((name) => isAddOn(snapshot?.themes?.[name])),
  };
}

/** What several themes set together, each over those before it; a look clears what is before it. */
export function variablesOf(
  snapshot: Snapshot | undefined,
  names: ThemeNames | null | undefined,
  dark: boolean,
): Record<string, string> {
  let variables: Record<string, string> = {};
  for (const name of themeList(names)) {
    const { theme } = readTheme(snapshot, name);
    if (theme) variables = { ...(theme.add_on && variables), ...themeVariables(theme, dark) };
  }
  return variables;
}

/**
 * An add-on used everywhere is over a card's own look too: someone who needs clearer text needs it
 * on every card. It goes right after the look, which would clear it, and under the card's add-ons.
 */
function withGlobalAddOns(snapshot: Snapshot | undefined, names: string[]): string[] {
  const at = names.findLastIndex((name) => {
    const entry = snapshot?.themes?.[name];
    return entry && !isAddOn(entry);
  });
  if (at < 0) return names;
  const addOns = globalThemes(snapshot).addOns.filter((name) => !names.includes(name, at));
  return names.toSpliced(at + 1, 0, ...addOns);
}

/** What a card's or part's `theme:` sets on its element: each theme it names over those before. */
export function themeOn(
  hass: Hass,
  snapshot: Snapshot | undefined,
  names: ThemeNames,
): { variables: Record<string, string>; problem?: string } {
  const layers = withGlobalAddOns(snapshot, themeList(names)).map((name) =>
    layerOn(hass, snapshot, name),
  );
  const problems = layers.flatMap(({ problem }) => problem ?? []);
  return {
    variables: Object.assign({}, ...layers.map(({ variables }) => variables)) as Record<
      string,
      string
    >,
    ...(problems.length && { problem: problems.join("; ") }),
  };
}

/**
 * One theme of a `theme:`. A tangram theme first; otherwise a Home Assistant theme of that name,
 * with its own variables, as Home Assistant's cards take `theme:`.
 */
function layerOn(
  hass: Hass,
  snapshot: Snapshot | undefined,
  name: string,
): { variables: Record<string, string>; problem?: string } {
  if (snapshot?.themes?.[name]) {
    const { theme, problem } = readTheme(snapshot, name);
    return { variables: theme ? themeLayer(theme, isDark(hass)) : {}, problem };
  }
  const own = hass.themes?.themes?.[name];
  if (own) {
    const { modes, ...base } = own as Record<string, unknown> & {
      modes?: { light?: Record<string, unknown>; dark?: Record<string, unknown> };
    };
    const mode = isDark(hass) ? modes?.dark : modes?.light;
    const variables: Record<string, string> = {};
    for (const [key, text] of Object.entries({ ...base, ...mode })) {
      if (typeof text === "string" || typeof text === "number")
        variables[`--${key}`] = String(text);
    }
    return { variables };
  }
  // The snapshot not being there yet is not an error: it comes in a moment.
  return snapshot
    ? {
        variables: {},
        problem: `there is no theme "${name}", of this library or of Home Assistant`,
      }
    : { variables: {} };
}

/**
 * A `theme:` is a class on the part's element, `tgs-theme-<name>`, whose rule is in one style sheet
 * that every part's shadow root takes in (`Part`). A part's own `style` is inline on the same
 * element, so it beats its theme; both reach everything inside it.
 */
export const themeSheet: CSSStyleSheet | undefined =
  typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype
    ? new CSSStyleSheet()
    : undefined;

/** The class of each `theme:` asked for, by its names, and its rule as last written. */
const themeClasses = new Map<string, { className: string; rule: string; problem?: string }>();
let sheetFor: { snapshot?: Snapshot; themes?: unknown } = {};

function themeRule(hass: Hass, snapshot: Snapshot | undefined, key: string, className: string) {
  const { variables, problem } = themeOn(hass, snapshot, key.split("\n"));
  const body = Object.entries(variables)
    .map(([variable, text]) => `  ${variable}: ${text};`)
    .join("\n");
  return { className, rule: body ? `:host(.${className}) {\n${body}\n}` : "", problem };
}

/** A class name for a `theme:`: its names in lower case, with - for what a class cannot hold. */
function classFor(name: string): string {
  const base = `tgs-theme-${name.toLowerCase().replace(/[^a-z0-9_-]+/g, "-")}`;
  const taken = new Set([...themeClasses.values()].map((entry) => entry.className));
  let className = base;
  for (let n = 2; taken.has(className); n++) className = `${base}-${n}`;
  return className;
}

/** The class that puts a theme on a part, written into the shared sheet for the current mode. */
export function themeClass(
  hass: Hass,
  snapshot: Snapshot | undefined,
  names: ThemeNames,
): { className?: string; problem?: string } {
  const key = themeList(names).join("\n");
  if (!key) return {};
  let changed = false;
  // Light and dark, a new snapshot or Home Assistant's themes: every rule is written again.
  if (sheetFor.snapshot !== snapshot || sheetFor.themes !== hass.themes) {
    sheetFor = { snapshot, themes: hass.themes };
    for (const [known, entry] of themeClasses) {
      themeClasses.set(known, themeRule(hass, snapshot, known, entry.className));
    }
    changed = true;
  }
  let entry = themeClasses.get(key);
  if (!entry) {
    entry = themeRule(hass, snapshot, key, classFor(key));
    themeClasses.set(key, entry);
    changed = true;
  }
  if (changed && themeSheet) {
    themeSheet.replaceSync(
      [...themeClasses.values()]
        .map((one) => one.rule)
        .filter(Boolean)
        .join("\n"),
    );
  }
  // One theme of several that cannot be used leaves the rest.
  return {
    ...((entry.rule || !entry.problem) && { className: entry.className }),
    ...(entry.problem && { problem: entry.problem }),
  };
}

export interface ThemeChoice {
  value: string;
  label: string;
  /** Goes on top of a look, so it is chosen beside one and not in place of it. */
  addOn?: boolean;
  /** What it says about itself. */
  about?: string | undefined;
}

/** Whether a theme goes over another one, rather than being a whole look. */
export const isAddOn = (entry: ThemeEntry | undefined): boolean =>
  (entry?.definition as { add_on?: unknown } | undefined)?.add_on === true;

/** A theme's name, or its id without one. */
export function themeLabel(themes: Record<string, ThemeEntry> | undefined, id: string): string {
  const name = (themes?.[id]?.definition as { name?: unknown } | undefined)?.name;
  return typeof name === "string" && name ? name : id;
}

/** This library's themes as every list has them: looks, then add-ons; the shipped ones first. */
export function themeIds(themes: Record<string, ThemeEntry> | undefined): string[] {
  const place = (id: string) => {
    if (themes![id]!.origin !== "shipped") return THEME_ORDER.length + 1;
    const at = THEME_ORDER.indexOf(id);
    return at < 0 ? THEME_ORDER.length : at;
  };
  return Object.keys(themes ?? {}).sort(
    (a, b) =>
      Number(isAddOn(themes![a])) - Number(isAddOn(themes![b])) ||
      place(a) - place(b) ||
      themeLabel(themes, a).localeCompare(themeLabel(themes, b)),
  );
}

/** The themes a part can name: this library's looks, its add-ons, then Home Assistant's. */
export function themeChoices(
  hass: Hass | undefined,
  snapshot: Snapshot | undefined,
): ThemeChoice[] {
  const themes = snapshot?.themes;
  const own = themeIds(themes).map((id) => ({
    value: id,
    label: themeLabel(themes, id),
    ...(isAddOn(themes![id]) && {
      addOn: true,
      about: (themes![id]!.definition as { description?: string }).description,
    }),
  }));
  const taken = new Set(own.map(({ value }) => value));
  const theirs = Object.keys(hass?.themes?.themes ?? {})
    .filter((name) => !taken.has(name))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: `${name} (Home Assistant)` }));
  return [...own, ...theirs];
}

/** Sets the variables on an element's own style, and takes away those it set before. */
export function setVariables(
  element: HTMLElement,
  before: Record<string, string>,
  now: Record<string, string>,
): Record<string, string> {
  for (const name of Object.keys(before)) {
    if (!(name in now)) element.style.removeProperty(name);
  }
  for (const [name, text] of Object.entries(now)) {
    if (before[name] !== text) element.style.setProperty(name, text);
  }
  return now;
}

const GLOBAL_ID = "tangram-studio-theme";
const MODE_ID = "tangram-studio-mode";

/** Whether the page shows the global tangram theme: its sheet is there and not switched off. */
export function globalThemeShown(): boolean {
  const sheet = typeof document === "undefined" ? null : document.getElementById(GLOBAL_ID);
  return sheet instanceof HTMLStyleElement && sheet.media !== "not all" && !sheet.sheet?.disabled;
}

/**
 * Defaults that belong to the mode, whatever the theme; none in light. The blue of what has no
 * colour of its own, lighter, except behind a sub-button's text; and Bubble Card's light shade: the
 * icon at the light's colour, the fill darker. A slider's colours to pick from, which glare there.
 */
export const DARK_DEFAULTS: Readonly<Record<string, string>> = {
  "--tgs-plain-active-color": "#3d8fe8",
  "--tgs-light-icon-factor": "1",
  "--tgs-light-fill-factor": "0.84",
  "--tgs-slider-colors-opacity": "80%",
};

/**
 * The global tangram theme, as a style sheet on the page's root. Home Assistant puts its own theme
 * on the root as inline values, which beat a style sheet, so a Home Assistant theme that sets
 * `--tangram-*` variables still wins, as decided.
 */
export function applyGlobalTheme(snapshot: Snapshot | undefined, hass: Hass | undefined): void {
  if (!snapshot || typeof document === "undefined") return;
  // Every part asks at every redraw: reading the theme again each time took a tenth of a view.
  const dark = isDark(hass);
  if (applied.snapshot === snapshot && applied.dark === dark) return;
  applied = { snapshot, dark };
  writeSheet(MODE_ID, dark ? DARK_DEFAULTS : {});
  writeSheet(GLOBAL_ID, variablesOf(snapshot, themesHere(snapshot), dark));
}
let applied: { snapshot?: Snapshot; dark?: boolean } = {};

/** Variables on the page's root as a style sheet with this id; none removes the sheet. */
function writeSheet(id: string, variables: Record<string, string>): void {
  const text = Object.keys(variables).length
    ? `:root {\n${Object.entries(variables)
        .map(([name, value]) => `  ${name}: ${value};`)
        .join("\n")}\n}\n`
    : "";
  let sheet = document.getElementById(id);
  if (!text) {
    sheet?.remove();
    return;
  }
  if (!sheet) {
    sheet = document.createElement("style");
    sheet.id = id;
    document.head.append(sheet);
  }
  if (sheet.textContent !== text) sheet.textContent = text;
}
