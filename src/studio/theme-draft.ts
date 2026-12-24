import { variableKind, type Theme, type VariableKind } from "../tangram/themes";

/** Where a value is set: for both modes, or for light or dark only. */
export type Column = "values" | "light" | "dark";
export const COLUMNS: { column: Column; label: string }[] = [
  { column: "values", label: "Both" },
  { column: "light", label: "Light" },
  { column: "dark", label: "Dark" },
];

export function valueAt(theme: Theme, column: Column, name: string): string {
  const values = column === "values" ? theme.values : theme.modes?.[column];
  return values?.[name] ?? "";
}

/** The theme with one value set, or taken away when the text is empty; empty blocks go too. */
export function withValue(theme: Theme, column: Column, name: string, text: string): Theme {
  const trimmed = text.trim();
  const set = (values: Record<string, string> | undefined) => {
    const next = { ...values };
    if (trimmed) next[name] = trimmed;
    else delete next[name];
    return Object.keys(next).length ? next : undefined;
  };
  const { values, modes, ...rest } = theme;
  if (column === "values") {
    const next = set(values);
    return { ...rest, ...(next && { values: next }), ...(modes && { modes }) };
  }
  const changed = set(modes?.[column]);
  const light = column === "light" ? changed : modes?.light;
  const dark = column === "dark" ? changed : modes?.dark;
  const nextModes = light || dark ? { ...(light && { light }), ...(dark && { dark }) } : undefined;
  return { ...rest, ...(values && { values }), ...(nextModes && { modes: nextModes }) };
}

/** The theme as an add-on, over another theme, or as a look. */
export function withAddOn(theme: Theme, on: boolean): Theme {
  const { theme: id, name, description, values, modes } = theme;
  return {
    theme: id,
    ...(name !== undefined && { name }),
    ...(description !== undefined && { description }),
    ...(on && { add_on: true }),
    ...(values && { values }),
    ...(modes && { modes }),
  };
}

/** The variables a theme sets, in either mode. */
export const namesSet = (theme: Theme): Set<string> =>
  new Set(
    [theme.values, theme.modes?.light, theme.modes?.dark].flatMap((v) => Object.keys(v ?? {})),
  );

/** Whether a variable has a value for light or dark only. */
export const setApart = (theme: Theme, name: string): boolean =>
  theme.modes?.light?.[name] !== undefined || theme.modes?.dark?.[name] !== undefined;

/**
 * An add-on with one value set over a look. One for both modes would take the place of those the
 * look has for light or dark alone, so these are kept with it, and go when it is taken away again.
 */
export function withValueOver(
  theme: Theme,
  look: Theme | undefined,
  column: Column,
  name: string,
  text: string,
): Theme {
  let next = withValue(theme, column, name, text);
  if (!look || column !== "values") return next;
  const had = valueAt(theme, "values", name) !== "";
  const has = valueAt(next, "values", name) !== "";
  for (const mode of ["light", "dark"] as const) {
    const looks = valueAt(look, mode, name);
    const own = valueAt(theme, mode, name);
    if (looks && has && !had && !own) next = withValue(next, mode, name, looks);
    if (looks && !has && own === looks) next = withValue(next, mode, name, "");
  }
  return next;
}

/**
 * A look as an add-on for another look: only what differs from it. On top of that look it draws the
 * same. What the other sets and this one does not is taken back to its default, with `initial`.
 */
export function differing(theme: Theme, look: Theme): Theme {
  const at = (from: Theme, mode: "light" | "dark", name: string) =>
    from.modes?.[mode]?.[name] ?? from.values?.[name];
  const values: Record<string, string> = {};
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const name of new Set([...namesSet(theme), ...namesSet(look)])) {
    const mine = { light: at(theme, "light", name), dark: at(theme, "dark", name) };
    const inLight = mine.light !== at(look, "light", name);
    const inDark = mine.dark !== at(look, "dark", name);
    if (inLight && inDark && mine.light === mine.dark) values[name] = mine.light ?? "initial";
    else {
      if (inLight) light[name] = mine.light ?? "initial";
      if (inDark) dark[name] = mine.dark ?? "initial";
    }
  }
  const some = (record: Record<string, string>) => Object.keys(record).length > 0;
  return withAddOn(
    {
      theme: theme.theme,
      // Not its description: a copy still has the one of the whole look it was made from.
      name: theme.name,
      values: some(values) ? values : undefined,
      modes:
        some(light) || some(dark)
          ? { ...(some(light) && { light }), ...(some(dark) && { dark }) }
          : undefined,
    } as Theme,
    true,
  );
}

/** `#rrggbb` for a colour picker, when the text is one already; the picker cannot show others. */
export const asHex = (text: string): string | undefined =>
  /^#[0-9a-f]{6}$/i.test(text.trim()) ? text.trim().toLowerCase() : undefined;

/** For each kind of value: a CSS property that takes the same, and what to say when it does not. */
const TAKES: Record<VariableKind, [property: string, say: string]> = {
  color: ["color", "a colour, such as #ff9800 or var(--primary-color)"],
  length: ["margin-left", "a length with its unit, such as 16px"],
  padding: ["padding", "one to four lengths with their units, such as 8px 16px"],
  percent: ["opacity", "a percentage, such as 30%"],
  weight: ["font-weight", "a weight from 100 to 900, such as 500"],
  factor: ["flex-grow", "a number, such as 0.8"],
  font_style: ["font-style", "normal or italic"],
  text: ["background", "a CSS value"],
};
// Variables whose property takes more than their kind says.
const PROPERTY: Record<string, string> = {
  // The icon's colour is mixed into it, which a gradient cannot be.
  "icon-background": "color",
  "picture-overlay": "background",
  "nav-bar-shadow": "box-shadow",
  "box-shadow": "box-shadow",
  "backdrop-filter": "backdrop-filter",
  "row-line-height": "line-height",
};

/**
 * Why a value cannot be a variable's, or undefined when the browser takes it; it would be ignored
 * wherever the variable is read. A `var()` in it can be anything, so it is always taken.
 */
export function valueProblem(
  name: string,
  text: string,
  supports: (property: string, value: string) => boolean = (property, value) =>
    CSS.supports(property, value),
): string | undefined {
  const value = text.trim();
  if (!value) return undefined;
  const kind = variableKind(name);
  const [usual, say] = TAKES[kind];
  const property =
    PROPERTY[name] ??
    (name.endsWith("background")
      ? "background"
      : name.endsWith("radius")
        ? "border-radius"
        : usual);
  // These are mixed into a colour or compared with a percentage, where a bare number is an error.
  const mixed = /(tint|slider)-opacity$/.test(name) && /^[\d.]+$/.test(value);
  const what = name === "icon-background" ? TAKES.color[1] : say;
  return !mixed && supports(property, value) ? undefined : `Not ${what}`;
}

/** The values of a theme that cannot be used, in the order of its columns. */
export function valueProblems(
  theme: Theme,
  supports?: (property: string, value: string) => boolean,
): { column: Column; name: string; problem: string }[] {
  return COLUMNS.flatMap(({ column }) => {
    const values = column === "values" ? theme.values : theme.modes?.[column];
    return Object.entries(values ?? {}).flatMap(([name, text]) => {
      const problem = valueProblem(name, String(text), supports);
      return problem ? [{ column, name, problem }] : [];
    });
  });
}
