import { isNode } from "../schema/check";
import { LEVELS, type Level } from "../schema/components";

// Tangrams by how big they are: a whole section, a card, or a part to put inside one.

export type Group = Level | "standard" | "broken";

export const GROUPS: { group: Group; title: string; about: string }[] = [
  { group: "dashboard", title: "Dashboards", about: "Whole dashboards." },
  { group: "section", title: "Sections", about: "A section of a view, with its cards." },
  { group: "card", title: "Cards", about: "One card on a dashboard." },
  {
    group: "primitive",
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
