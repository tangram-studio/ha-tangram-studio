import type { Theme } from "../tangram/themes";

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

/** `#rrggbb` for a colour picker, when the text is one already; the picker cannot show others. */
export const asHex = (text: string): string | undefined =>
  /^#[0-9a-f]{6}$/i.test(text.trim()) ? text.trim().toLowerCase() : undefined;
