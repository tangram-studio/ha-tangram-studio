import { isNode } from "../schema/check";
import { LEVELS, type Level } from "../schema/components";

// Tangrams by how big they are: a whole section, a card, or a part to put inside one.

export type Group = Level | "broken";

export const GROUPS: { group: Group; title: string }[] = [
  { group: "section", title: "Sections" },
  { group: "card", title: "Cards" },
  { group: "part", title: "Parts" },
  { group: "broken", title: "With errors" },
];

/** Its group, by the level it declares. */
export function groupOf(definition: unknown): Group {
  const level = isNode(definition) ? definition.level : undefined;
  return LEVELS.includes(level as Level) ? (level as Level) : "broken";
}

/** Where a tangram is added, as the dashboard editor lists it at its level. */
export function toUse(id: string, level: string | undefined): string {
  const here = "or add it to another tangram here.";
  const own = !id.startsWith("std_");
  if (level === "card") {
    return own
      ? `In a dashboard's editor, add a card and pick "Tangram: ${id}", ${here}`
      : `In a dashboard's editor, add a card, pick "Tangram" and choose ${id} in its editor, ${here}`;
  }
  if (level === "section") {
    return own
      ? `In a dashboard's editor, press Create section, then Automatic section, and pick "Tangram: ${id}", ${here}`
      : `In a dashboard's editor, press Create section, then Automatic section, pick "Tangram" and choose ${id} in its editor, ${here}`;
  }
  return "Add it to another tangram here.";
}
