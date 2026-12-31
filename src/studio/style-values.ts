import { styleVariables } from "../components/style";
import { styleSchema, type ComponentType, type StyleConfig } from "../schema/components";
import { isNode, type Node } from "../schema/check";
import { THEME_VARIABLES, styleKey, variableKind, type Theme } from "../tangram/themes";
import { isGiven } from "./draft";

const PREFIX = "--tangram-";

const SUB_BUTTONS = "Sub-buttons, plus and minus";
/** The groups of settings that each part draws itself with, in the order they matter to it. */
export const STYLED: Record<ComponentType, readonly string[]> = {
  icon: ["Icon"],
  text: ["Text"],
  shape: [],
  slider: ["Slider", "Card"],
  sub_button: [SUB_BUTTONS, "Icon", "Menu"],
  stepper: [SUB_BUTTONS],
  row: ["Rows and badges", "Text", "Icon"],
  badge: ["Rows and badges", "Icon", "Menu"],
  divider: ["Stacks"],
  graph: ["Card"],
  forecast: ["Text"],
  spacer: [],
  button: ["Card", "Icon", "Text", SUB_BUTTONS, "Slider", "Menu"],
  list: ["Card", "Text", "Rows and badges", "Icon"],
  badges: ["Rows and badges", "Icon"],
  heading: ["Text", "Icon", SUB_BUTTONS, "Stacks"],
  ha_card: ["Card"],
  picture: ["Pictures", "Card", "Text"],
  group: ["Card", "Text", "Stacks"],
  stack: ["Card", "Stacks"],
  canvas: ["Card", "Text", "Icon"],
  popup: ["Pop-ups", "Card"],
  nav_bar: ["Nav bar", "Rows and badges", "Icon"],
  tabs: ["Tabs", "Text", "Icon"],
  tab: ["Tabs", "Text", "Icon"],
  section: ["Card", "Text", "Stacks"],
};
/** The parts that hold no others: no other group of settings changes them. */
const ALONE: ReadonlySet<string> = new Set([
  ...["icon", "text", "shape", "slider", "stepper", "divider", "graph", "forecast", "spacer"],
]);

/** The groups for a type of part, and whether what it holds has others; any part for one unknown. */
export const styledAs = (type: string): { first: readonly string[]; holds: boolean } => ({
  first: Object.hasOwn(STYLED, type) ? STYLED[type as ComponentType] : ["Card", "Icon", "Text"],
  holds: !ALONE.has(type),
});

/** What a part's `style` sets, as a theme has it: `icon_size: 24` is `icon-size: 24px`. */
export function styleAsTheme(style: unknown): Theme {
  const own = Object.entries(isNode(style) ? style : {}).filter(([, value]) => !isGiven(value));
  const variables = styleVariables(Object.fromEntries(own) as StyleConfig);
  return { theme: "style", values: tangramOnly(variables) };
}

/** The library's own variables among these, by their names in a theme; one taken back is none. */
function tangramOnly(variables: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(variables)
      .filter(([name, value]) => name.startsWith(PREFIX) && value !== "initial")
      .map(([name, value]) => [name.slice(PREFIX.length), value] as const)
      .filter(([name]) => THEME_VARIABLES.has(name)),
  );
}

/** A theme of what is set in light mode and in dark: once where they are the same. */
export function themeOfModes(light: Record<string, string>, dark: Record<string, string>): Theme {
  const both = [tangramOnly(light), tangramOnly(dark)] as const;
  const values: Record<string, string> = {};
  const modes = { light: {} as Record<string, string>, dark: {} as Record<string, string> };
  for (const name of new Set(both.flatMap(Object.keys))) {
    const [one, other] = [both[0][name], both[1][name]];
    if (one !== undefined && one === other) values[name] = one;
    else {
      if (one !== undefined) modes.light[name] = one;
      if (other !== undefined) modes.dark[name] = other;
    }
  }
  return { theme: "under", values, modes };
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
/** The unit a `style` number stands for, which it is written without. */
const PLAIN: Partial<Record<ReturnType<typeof variableKind>, RegExp>> = {
  length: new RegExp(`^(${NUMBER})(?:px)?$`),
  padding: new RegExp(`^(${NUMBER})(?:px)?$`),
  percent: new RegExp(`^(${NUMBER})%?$`),
  weight: new RegExp(`^(${NUMBER})$`),
  factor: new RegExp(`^(${NUMBER})$`),
};

/** A text as a `style` block has it: `24px` is 24. Nothing for an empty one. */
export function asStyleValue(name: string, text: string): string | number | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const plain = PLAIN[variableKind(name)]?.exec(value)?.[1];
  return plain === undefined ? value : Number(plain);
}

const SAY: Partial<Record<ReturnType<typeof variableKind>, string>> = {
  length: "a length in px, such as 16px",
  padding: "one to four lengths in px, such as 8px 16px",
  percent: "a percentage, such as 30%",
  weight: "a weight from 100 to 900, such as 500",
  factor: "a number, such as 0.8",
  font_style: "normal or italic",
};

/** Why a part's style cannot have a value, or undefined where it can. */
export function styleProblem(name: string, value: unknown): string | undefined {
  const given = typeof value === "string" ? asStyleValue(name, value) : value;
  if (given === undefined || isGiven(given)) return undefined;
  return styleSchema.safeParse({ [styleKey(name)]: given } satisfies Node).success
    ? undefined
    : `Not ${SAY[variableKind(name)] ?? "a CSS value"}`;
}
