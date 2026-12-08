import { z } from "zod";
import type { Hass } from "../ha/types";
import type { Snapshot } from "./registry-client";

/**
 * Themes of the library's own (S19, docs/proposal-themes.md): named values for the `--tangram-*`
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
      "icon-badge-size",
      "tinted-icon-color",
      "plain-icon-color",
      "icon-off-color",
      "icon-off-opacity",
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
      "heading-size",
      "heading-weight",
      "heading-padding",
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
      "sub-button-height",
      "sub-button-radius",
      "sub-button-background",
      "sub-button-color",
      "sub-button-icon-size",
      "sub-button-text-size",
      "sub-button-tinted-icon-color",
      "sub-button-icon-color",
      "sub-button-gap",
      "sub-button-icon-off-opacity",
      "sub-button-text-icon-size",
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
      "row-secondary-size",
      "bullet-size",
      "bullet-color",
      "press-radius",
      "press-color",
      "input-background",
      "input-border-color",
      "input-radius",
      "list-title-size",
      "list-title-weight",
      "badge-height",
      "badge-radius",
      "badge-background",
      "badge-border-color",
    ],
  },
  {
    label: "Stacks",
    variables: ["divider-color", "divider-width", "divider-spacing"],
  },
  {
    label: "Pictures",
    variables: [
      "picture-overlay",
      "picture-text-color",
      "progress-height",
      "progress-color",
      "progress-background",
    ],
  },
  { label: "Pop-ups", variables: ["popup-background"] },
  { label: "Footer", variables: ["footer-background", "footer-shadow"] },
];

export const THEME_VARIABLES: ReadonlySet<string> = new Set(
  THEME_GROUPS.flatMap((group) => group.variables),
);

/** A colour picker suits these; the rest are lengths, numbers or shadows, typed as text. */
export const isColorVariable = (name: string): boolean =>
  name.endsWith("color") || name.endsWith("background");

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

/**
 * The global tangram theme, as a style sheet on the page's root. Home Assistant puts its own theme
 * on the root as inline values, which beat a style sheet, so a Home Assistant theme that sets
 * `--tangram-*` variables still wins, as decided.
 */
export function applyGlobalTheme(snapshot: Snapshot | undefined, hass: Hass | undefined): void {
  if (!snapshot || typeof document === "undefined") return;
  const { theme } = snapshot.theme ? readTheme(snapshot, snapshot.theme) : {};
  // Bubble Card's light shade in dark mode: the icon at the light's colour, the fill darker.
  const modeDefaults: Record<string, string> = isDark(hass)
    ? { "--tgs-light-icon-factor": "1", "--tgs-light-fill-factor": "0.84" }
    : {};
  const variables = { ...modeDefaults, ...(theme ? themeVariables(theme, isDark(hass)) : {}) };
  const text = Object.keys(variables).length
    ? `:root {\n${Object.entries(variables)
        .map(([name, value]) => `  ${name}: ${value};`)
        .join("\n")}\n}\n`
    : "";
  let sheet = document.getElementById(GLOBAL_ID);
  if (!text) {
    sheet?.remove();
    return;
  }
  if (!sheet) {
    sheet = document.createElement("style");
    sheet.id = GLOBAL_ID;
    document.head.append(sheet);
  }
  if (sheet.textContent !== text) sheet.textContent = text;
}
