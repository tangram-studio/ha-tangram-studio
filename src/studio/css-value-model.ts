import { THEME_VARIABLES, variableKind } from "../tangram/themes";
import { valueProblem } from "./theme-draft";
import { choicesFor, type ValueChoice } from "./theme-choices";

type Supports = (property: string, value: string) => boolean;

/** A default as `docs/theme-variables.md` words it, as CSS: `--a, then 1px` is `var(--a, 1px)`. */
export function asCss(name: string, text: string, supports?: Supports): string | undefined {
  const steps = text.split(", then ");
  const last = steps.pop()!;
  const variable = /^--[\w-]+$/;
  if (!steps.every((step) => variable.test(step))) return undefined;
  if (!variable.test(last) && valueProblem(name, last, supports)) return undefined;
  const end = variable.test(last) ? `var(${last})` : last;
  return steps.reduceRight((inner, step) => `var(${step}, ${inner})`, end);
}

/** A setting that is a part of a whole, for a slider: how it runs, and how a place on it is written. */
export interface Scale {
  max: number;
  step: number;
  at(text: string | undefined): number | undefined;
  text(at: number): string;
}
const PERCENT: Scale = {
  max: 100,
  step: 1,
  at: (text) => {
    const [, number, unit] = /^\s*(\d*\.?\d+)(%?)\s*$/.exec(text ?? "") ?? [];
    if (number === undefined) return undefined;
    return Math.min(100, unit ? Number(number) : Number(number) * 100);
  },
  text: (at) => `${at}%`,
};
const FACTOR: Scale = {
  max: 1.5,
  step: 0.01,
  at: (text) => (/^\s*\d*\.?\d+\s*$/.test(text ?? "") ? Math.min(1.5, Number(text)) : undefined),
  text: String,
};
export function scaleOf(name: string): Scale | undefined {
  const kind = variableKind(name);
  return kind === "percent" ? PERCENT : kind === "factor" ? FACTOR : undefined;
}

// Fills and lines beside the backgrounds and borders.
const FADES = new Set([
  "surface-color",
  "divider-color",
  "press-color",
  "menu-selected-color",
  "tabs-selected-color",
  "progress-color",
  "plain-light-fill-color",
  "popup-backdrop-color",
]);
/**
 * A colour that is offered an opacity: what is behind or around something. Not a text or an icon,
 * which would be hard to read, and not one with a `-opacity` variable of its own, such as the tint.
 */
export const canFade = (name: string): boolean =>
  /(^|-)background$|border-color$/.test(name) || FADES.has(name);

/** The CSS variables a setting can be given: those whose value now is one it takes. */
export function variablesFor(
  name: string,
  page: Readonly<Record<string, string>>,
  supports?: Supports,
): ValueChoice[] {
  const swatch = variableKind(name) === "color";
  const offer = (label: string): ValueChoice => ({ label, value: `var(${label})`, swatch });
  const ours = [...THEME_VARIABLES]
    .filter((other) => other !== name && variableKind(other) === variableKind(name))
    .map((other) => `--tangram-${other}`);
  const theirs = Object.entries(page)
    .filter(([label, value]) => !label.startsWith("--tangram-") && value.trim())
    .filter(([, value]) => !valueProblem(name, value, supports))
    .map(([label]) => label);
  return [...theirs.sort(), ...ours.sort()].map(offer);
}

export interface Suggestion extends ValueChoice {
  /** The whole text once it is taken, and where the caret goes. */
  text: string;
  caret: number;
}

/**
 * What to offer for the text in a field. Before anything is typed, the values that suit the setting;
 * then those that have the text in them, and the variables that have the word at the caret, which
 * take that word's place: `1px solid --div` keeps its start.
 */
export function suggestions(
  name: string,
  typed: { text: string; caret: number } | undefined,
  variables: readonly ValueChoice[],
  most = 40,
): Suggestion[] {
  const whole = (choice: ValueChoice): Suggestion => ({
    ...choice,
    text: choice.value,
    caret: choice.value.length,
  });
  const choices = choicesFor(name);
  if (!typed || !typed.text.trim()) return [...choices, ...variables].slice(0, most).map(whole);
  const { text, caret } = typed;
  const wanted = text.trim().toLowerCase();
  const fitting = choices.filter(({ label, value }) =>
    `${label} ${value}`.toLowerCase().includes(wanted),
  );
  const [word, , part] = /(var\(\s*)?(-{0,2}[\w-]*)$/.exec(text.slice(0, caret))!;
  const start = caret - word.length;
  // The rest of the word goes too, and the bracket that a `var(` before it was closed with.
  const rest = text.slice(caret).replace(word.startsWith("var(") ? /^[\w-]*\s*\)?/ : /^[\w-]*/, "");
  const looked = part!.replace(/^-+/, "").toLowerCase();
  // A word such as `2` or `r` is in the name of too many.
  const named = part!.startsWith("--") || word.startsWith("var(") || /^[a-z][\w-]{1,}/.test(looked);
  const taken = new Set(fitting.map(({ value }) => value));
  const found = named
    ? variables
        .filter(({ label, value }) => label.toLowerCase().includes(looked) && !taken.has(value))
        // Those that start with it first.
        .sort(
          (a, b) =>
            Number(b.label.startsWith(`--${looked}`)) - Number(a.label.startsWith(`--${looked}`)),
        )
    : [];
  return [
    ...fitting.map(whole),
    ...found.map((choice) => ({
      ...choice,
      text: text.slice(0, start) + choice.value + rest,
      caret: start + choice.value.length,
    })),
  ].slice(0, most);
}
