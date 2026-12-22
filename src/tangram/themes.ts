import { z } from "zod";
import type { Hass } from "../ha/types";
import type { Snapshot } from "./registry-client";

/**
 * Themes of the library's own (S19): named values for the `--tangram-*`
 * variables, with light and dark ones, and nothing else. The components do not know about them;
 * they read only the variables.
 */

/** Every variable a theme can set, grouped as docs/theming.md lists them (a test keeps them equal). */
export const THEME_GROUPS: { label: string; variables: string[] }[] = [
  {
    label: "Card",
    variables: [
      "background",
      "border-color",
      "border-width",
      "border-radius",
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
      "error-text-color",
      "off-opacity",
      "surface-color",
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
      "icon-off-color",
      "icon-off-opacity",
      "light-color",
      "plain-light-color",
      "plain-light-fill-color",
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
      "sub-tint-opacity",
      "sub-color",
      "sub-icon-size",
      "sub-text-size",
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
      "slider-tint-opacity",
      "slider-handle-color",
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
      "picture-overlay",
      "picture-text-color",
      "progress-height",
      "progress-color",
      "progress-background",
    ],
  },
  { label: "Pop-ups", variables: ["popup-background"] },
  { label: "Nav bar", variables: ["nav-bar-background", "nav-bar-shadow"] },
  {
    label: "Tabs",
    variables: ["tabs-background", "tabs-selected-color", "tabs-height", "tabs-radius"],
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
  if (name.endsWith("-factor")) return "factor";
  if (name.endsWith("-style")) return "font_style";
  if (/(size|radius|height|width|gap|spacing|indent|blur)$/.test(name)) return "length";
  return "text";
}

/** A colour picker suits these; the rest are lengths, numbers or shadows, typed as text. */
export const isColorVariable = (name: string): boolean => variableKind(name) === "color";

/** A variable's key in a `style` block: `title-size` is `title_size`. */
export const styleKey = (name: string): string => name.replaceAll("-", "_");

// A value stays inside its own declaration: nothing that could end it or start another rule.
const value = z
  .union([z.string(), z.number()])
  .transform(String)
  .refine((text) => text.trim() !== "" && !/[;{}<>\\]/.test(text) && text.length <= 200, {
    message: "must be a CSS value, without ; { } < > or \\",
  });

const values = z.record(z.string(), value).superRefine((given, ctx) => {
  for (const name of Object.keys(given)) {
    if (!THEME_VARIABLES.has(name)) {
      ctx.addIssue({
        code: "custom",
        path: [name],
        message: `there is no variable --tangram-${name}; the Theming page lists them`,
      });
    }
  }
});

export const themeSchema = z.strictObject({
  theme: z.string().regex(/^[a-z0-9_]+$/, "must be lower case letters, digits and _"),
  name: z.string().optional(),
  description: z.string().optional(),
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

/** The variables a theme sets in a mode, ready for a style: `--tangram-slider-color` and so on. */
export function themeVariables(theme: Theme, dark: boolean): Record<string, string> {
  const result: Record<string, string> = {};
  const mode = dark ? theme.modes?.dark : theme.modes?.light;
  for (const [name, text] of Object.entries({ ...theme.values, ...mode })) {
    result[`--tangram-${name}`] = text;
  }
  return result;
}

/** A theme from the snapshot, checked; a message when it cannot be used. */
export function readTheme(
  snapshot: Snapshot | undefined,
  id: string,
): { theme?: Theme; problem?: string } {
  const entry = snapshot?.themes?.[id];
  if (!entry) return { problem: `there is no theme "${id}"` };
  const parsed = themeSchema.safeParse(entry.definition);
  if (parsed.success) return { theme: parsed.data };
  const issue = parsed.error.issues[0]!;
  return { problem: `${entry.file}: ${[...issue.path, issue.message].join(": ")}` };
}

const isDark = (hass: Hass | undefined): boolean => hass?.themes?.darkMode === true;

/**
 * What a card's or part's `theme:` sets on its element. A tangram theme first; otherwise a Home
 * Assistant theme of that name, with its own variables, as Home Assistant's cards take `theme:`.
 */
export function themeOn(
  hass: Hass,
  snapshot: Snapshot | undefined,
  name: string,
): { variables: Record<string, string>; problem?: string } {
  if (snapshot?.themes?.[name]) {
    const { theme, problem } = readTheme(snapshot, name);
    return { variables: theme ? themeVariables(theme, isDark(hass)) : {}, problem };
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

/** The class of each theme name asked for, and its rule as last written. */
const themeClasses = new Map<string, { className: string; rule: string; problem?: string }>();
let sheetFor: { snapshot?: Snapshot; themes?: unknown } = {};

function themeRule(hass: Hass, snapshot: Snapshot | undefined, name: string, className: string) {
  const { variables, problem } = themeOn(hass, snapshot, name);
  const body = Object.entries(variables)
    .map(([variable, text]) => `  ${variable}: ${text};`)
    .join("\n");
  return { className, rule: body ? `:host(.${className}) {\n${body}\n}` : "", problem };
}

/** A class name for a theme: its name in lower case, with - for what a class cannot hold. */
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
  name: string,
): { className?: string; problem?: string } {
  let changed = false;
  // Light and dark, a new snapshot or Home Assistant's themes: every rule is written again.
  if (sheetFor.snapshot !== snapshot || sheetFor.themes !== hass.themes) {
    sheetFor = { snapshot, themes: hass.themes };
    for (const [known, entry] of themeClasses) {
      themeClasses.set(known, themeRule(hass, snapshot, known, entry.className));
    }
    changed = true;
  }
  let entry = themeClasses.get(name);
  if (!entry) {
    entry = themeRule(hass, snapshot, name, classFor(name));
    themeClasses.set(name, entry);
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
  return entry.problem ? { problem: entry.problem } : { className: entry.className };
}

export interface ThemeChoice {
  value: string;
  label: string;
}

/** The themes a part can name: this library's first, by their names, then Home Assistant's. */
export function themeChoices(
  hass: Hass | undefined,
  snapshot: Snapshot | undefined,
): ThemeChoice[] {
  const own = Object.entries(snapshot?.themes ?? {}).map(([id, entry]) => {
    const name = (entry.definition as { name?: unknown } | undefined)?.name;
    return { value: id, label: typeof name === "string" && name ? name : id };
  });
  const taken = new Set(own.map(({ value }) => value));
  const theirs = Object.keys(hass?.themes?.themes ?? {})
    .filter((name) => !taken.has(name))
    .map((name) => ({ value: name, label: `${name} (Home Assistant)` }));
  const byLabel = (a: ThemeChoice, b: ThemeChoice) => a.label.localeCompare(b.label);
  return [...own.sort(byLabel), ...theirs.sort(byLabel)];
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
 * Defaults that belong to the mode, whatever the theme; none in light. Bubble Card's light shade in
 * dark mode: the icon at the light's colour, the fill darker. Tints and fills are lighter there, so
 * that white text over them stays legible (dev/contrast.mjs).
 */
export const DARK_DEFAULTS: Readonly<Record<string, string>> = {
  "--tgs-light-icon-factor": "1",
  "--tgs-light-fill-factor": "0.84",
  "--tgs-default-tint": "20%",
  "--tgs-default-fill": "22%",
};

/**
 * The global tangram theme, as a style sheet on the page's root. Home Assistant puts its own theme
 * on the root as inline values, which beat a style sheet, so a Home Assistant theme that sets
 * `--tangram-*` variables still wins, as decided.
 */
export function applyGlobalTheme(snapshot: Snapshot | undefined, hass: Hass | undefined): void {
  if (!snapshot || typeof document === "undefined") return;
  writeSheet(MODE_ID, isDark(hass) ? DARK_DEFAULTS : {});
  const { theme } = snapshot.theme ? readTheme(snapshot, snapshot.theme) : {};
  writeSheet(GLOBAL_ID, theme ? themeVariables(theme, isDark(hass)) : {});
}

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
