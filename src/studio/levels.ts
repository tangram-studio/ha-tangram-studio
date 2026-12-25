import { isNode } from "../schema/check";
import type { Level } from "../schema/components";
import { isStandard } from "../tangram/extend";
import { levelOf, wrongLevel } from "../tangram/level";
import type { RegistryEntry, Tangrams } from "../tangram/resolve";

// Tangrams by how big they are: a whole section, a card, or a part to put inside one.

export type Group = Level | "broken";

export const GROUPS: { group: Group; title: string }[] = [
  { group: "section", title: "Sections" },
  { group: "card", title: "Cards" },
  { group: "part", title: "Parts" },
  { group: "broken", title: "With errors" },
];

/** Its group, by what it draws. */
export const groupOf = (definition: unknown, tangrams: Tangrams): Group =>
  isNode(definition) && isNode(definition.render) && !wrongLevel(definition, tangrams)
    ? levelOf(definition, tangrams)
    : "broken";

/** Where it is kept, in a word or two. */
export function originOf(id: string, { origin, file, definition }: RegistryEntry): string {
  if (origin === "shipped") return "Standard, original";
  if (origin === "standard") return "Standard";
  if (isStandard(id, definition))
    return origin === "studio" ? "Standard, changed" : `Standard, changed in ${file}`;
  return origin === "studio" ? "Studio" : file;
}

/** Where a tangram is added, as the dashboard editor lists it at its level. */
export function toUse(id: string, level: string | undefined): string {
  const here = "or add it to another tangram here.";
  if (level === "card")
    return `In a dashboard's editor, add a card and pick "Tangram: ${id}", ${here}`;
  if (level === "section")
    return `In a dashboard's editor, press Create section, then Automatic section, and pick "Tangram: ${id}", ${here}`;
  return "Add it to another tangram here.";
}
