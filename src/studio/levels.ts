import { isNode } from "../schema/check";
import { LEVELS, type Level } from "../schema/components";

// Tangrams by how big they are: a whole section, a card, or a part to put inside one.

export type Group = Level | "standard" | "broken";

export const GROUPS: { group: Group; title: string; about: string }[] = [
  { group: "section", title: "Sections", about: "A section of a view, with its cards." },
  { group: "card", title: "Cards", about: "One card on a dashboard." },
  {
    group: "part",
    title: "Parts",
    about:
      "Sub-buttons, rows, badges and other pieces that go inside cards, or at the top of a view.",
  },
  {
    group: "standard",
    title: "Standard",
    about:
      "They ship with Tangram Studio and are updated with it: use them as they are, or duplicate one to make your own.",
  },
  { group: "broken", title: "With errors", about: "Fix these in their YAML." },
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
