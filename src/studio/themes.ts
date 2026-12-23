// Themes for the Studio preview: a theme and a light or dark mode applied to one element, without
// touching the rest of the page. Home Assistant has no public way to do this, so it is done the way
// its frontend does it: CSS variables set on the element.
import type { Hass } from "../ha/types";
import { DARK } from "./dark-palette";

export interface Themes {
  default_theme?: string;
  default_dark_theme?: string | null;
  darkMode?: boolean;
  themes?: Record<string, Record<string, unknown>>;
}

export const themesOf = (hass: Hass): Themes =>
  ((hass as unknown as { themes?: Themes }).themes ?? {}) as Themes;

/** The variables Home Assistant's stylesheet sets on <html>: the default theme, light. */
export function baseVariables(root: Document = document): Record<string, string> {
  const out: Record<string, string> = {};
  for (const sheet of Array.from(root.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule) || rule.selectorText !== "html") continue;
      for (const name of Array.from(rule.style))
        if (name.startsWith("--")) out[name] = rule.style.getPropertyValue(name).trim();
    }
  }
  return out;
}

/**
 * Whether a value can go into an inline style without taking what follows with it: brackets
 * closed, no blocks. Home Assistant 2026.12 sets one in dark mode whose value runs on into a CSS
 * rule (`var(--ha-space-3)@layer wa-utilities{@supports (scrollbar-gutter`): set alone it is taken,
 * but in a style attribute its open bracket swallows every declaration after it.
 */
export function wellFormed(value: string): boolean {
  const open: string[] = [];
  const pairs: Record<string, string> = { ")": "(", "]": "[" };
  let quote: string | undefined;
  for (const c of value) {
    if (quote) {
      if (c === quote) quote = undefined;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === "{" || c === "}" || c === ";") return false;
    else if (c === "(" || c === "[") open.push(c);
    else if (c in pairs && open.pop() !== pairs[c]) return false;
  }
  return !quote && open.length === 0;
}

/** The variables the page itself has now on <html>, as set by its theme. */
export function pageVariables(root: Document = document): Record<string, string> {
  const style = root.documentElement.style;
  const out: Record<string, string> = {};
  for (const name of Array.from(style))
    if (name.startsWith("--")) out[name] = style.getPropertyValue(name).trim();
  return out;
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
/** `#ff8800` as `255, 136, 0`, which Home Assistant also sets as `--rgb-<name>`. */
export function rgbOf(value: string): string | undefined {
  if (!HEX.test(value)) return undefined;
  let hex = value.slice(1);
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
}

/** A theme's own variables for one mode, named as CSS variables. */
export function themeVariables(
  theme: Record<string, unknown>,
  dark: boolean,
): Record<string, string> {
  const { modes, ...rest } = theme;
  const mode = (modes as Record<string, Record<string, unknown>> | undefined)?.[
    dark ? "dark" : "light"
  ];
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries({ ...rest, ...mode })) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const text = String(value);
    out[`--${key}`] = text;
    const rgb = rgbOf(text);
    if (rgb && !key.startsWith("rgb-")) out[`--rgb-${key}`] = rgb;
  }
  return out;
}

/** Whether a theme has only a light or only a dark mode, which then decides the mode. */
export function modesOf(theme: Record<string, unknown> | undefined): ("light" | "dark")[] {
  const modes = theme?.modes as Record<string, unknown> | undefined;
  if (!modes) return ["light", "dark"];
  const own = (["light", "dark"] as const).filter((mode) => mode in modes);
  return own.length ? own : ["light", "dark"];
}

export interface Look {
  /** A theme by name; undefined is the one the page uses. */
  theme?: string | undefined;
  dark?: boolean | undefined;
  /** A look of this library's; undefined is the global one, "" none at all. */
  tangram?: string | undefined;
  /** The add-ons on top of it; undefined are those on everywhere. */
  addOns?: string[] | undefined;
}

/**
 * The variables to set on a preview so it shows `look`, given the page as it is. Empty when the
 * page already looks that way. Every variable of the base that refers to another is set again, so
 * it is worked out on the preview, not on the page.
 */
export function lookVariables(
  look: Look,
  themes: Themes,
  base: Record<string, string>,
  page: Record<string, string>,
): Record<string, string> {
  const pageDark = Boolean(themes.darkMode);
  const dark = look.dark ?? pageDark;
  if (look.theme === undefined && dark === pageDark) return {};
  const name = look.theme ?? "default";
  const theme = name === "default" ? undefined : themes.themes?.[name];
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(base)) if (value.includes("var(")) out[key] = value;
  // The page's own variables go back to the base, then dark, then the theme on top.
  for (const key of Object.keys(page)) out[key] = base[key] ?? "initial";
  if (dark) {
    const live = pageDark && look.theme === undefined;
    Object.assign(out, live ? page : DARK);
  }
  if (theme) Object.assign(out, themeVariables(theme, dark));
  out["color-scheme"] = dark ? "dark" : "light";
  for (const [key, value] of Object.entries(out)) if (!wellFormed(value)) delete out[key];
  return out;
}
