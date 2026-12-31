import { Document } from "yaml";
import { isNode, type Node } from "../schema/check";
import { themeSchema, type Theme, type ThemeEntry } from "../tangram/themes";
import type { Imported, Status } from "./share";
import { tooNew } from "../version";
import { same } from "./yaml-text";

// Themes shared as text, on their own or with the tangrams that name them. A theme holds nothing of
// the house it was made in, so it is shared as it is.

type Themes = Readonly<Record<string, ThemeEntry>>;

/** The names a `theme:` holds, one or several. */
const namesOf = (theme: unknown): string[] =>
  [theme].flat().filter((name): name is string => typeof name === "string");

/** The themes a tangram names that others do not have: not the ones that ship. */
export function themesNamed(definitions: readonly Node[], themes: Themes): string[] {
  const names = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (isNode(value))
      for (const [key, child] of Object.entries(value))
        if (key === "theme" && !isNode(child)) namesOf(child).forEach((name) => names.add(name));
        else visit(child);
  };
  definitions.forEach(visit);
  return [...names].filter((name) => {
    const entry = Object.hasOwn(themes, name) ? themes[name] : undefined;
    return entry !== undefined && entry.origin !== "shipped" && isNode(entry.definition);
  });
}

/** Themes as text, each a YAML document. */
export const themesText = (definitions: readonly unknown[]): string =>
  definitions
    .map((one) => new Document(one, { version: "1.1" }).toString({ lineWidth: 0 }))
    .join("---\n");

/** Whether an imported theme is new here, the same as one here, or different from it. */
export function themeStatus({ id, definition }: Imported, themes: Themes): Status {
  if (!Object.hasOwn(themes, id)) return "new";
  return same(themes[id]!.definition, definition) ? "same" : "different";
}

/** The theme as it would be stored, or what is wrong with it. */
export function readShared(definition: Node): { theme: Theme } | { problems: string[] } {
  const newer = tooNew(definition);
  if (newer) return { problems: [newer] };
  const parsed = themeSchema.safeParse(definition);
  if (parsed.success) return { theme: parsed.data };
  return {
    problems: parsed.error.issues.map(({ path, message }) =>
      [path.join("."), message].filter(Boolean).join(": "),
    ),
  };
}

/** A definition whose `theme:` names the themes by the ids they got here. */
export function withThemes<T>(value: T, renames: Readonly<Record<string, string>>): T {
  const to = (name: unknown) =>
    typeof name === "string" && Object.hasOwn(renames, name) ? renames[name] : name;
  const visit = (one: unknown, key?: string): unknown => {
    if (key === "theme" && !isNode(one)) return Array.isArray(one) ? one.map(to) : to(one);
    if (Array.isArray(one)) return one.map((item) => visit(item));
    if (!isNode(one)) return one;
    return Object.fromEntries(
      Object.entries(one).map(([name, child]) => [name, visit(child, name)]),
    );
  };
  return Object.keys(renames).length ? (visit(value) as T) : value;
}
