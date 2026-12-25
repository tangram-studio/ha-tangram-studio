import { stringify } from "yaml";
import type { Node } from "../schema/check";

/**
 * What to put on a dashboard for one tangram: a card, a section, or a part inside another card,
 * with the preview's parameters and slots. The Studio never writes dashboards itself.
 */
export function useYaml(level: unknown, instance: Node): string {
  const body = bodyOf(instance);
  if (level === "section") return stringify({ strategy: { type: "custom:tangram", ...body } });
  if (level === "part") return stringify({ type: "tangram", ...body });
  return stringify(useCard(instance));
}

/** One at card level, as a dashboard keeps it. */
export const useCard = (instance: Node): Node => ({
  type: "custom:tangram-card",
  ...bodyOf(instance),
});

/** What a use says, without what is empty. */
const bodyOf = (instance: Node): Node =>
  Object.fromEntries(
    Object.entries(instance).filter(
      ([key, value]) => key !== "type" && value !== undefined && !isEmpty(value),
    ),
  );

const isEmpty = (value: unknown): boolean =>
  typeof value === "object" && value !== null && Object.keys(value).length === 0;

/** The steps that go with it, for each level. */
export function useSteps(level: unknown, id: string): string[] {
  const entry = `Tangram: ${id}`;
  if (level === "section")
    return [
      `Edit the dashboard, then Create section, then Automatic section, and pick ${entry}.`,
      "Or open a section's YAML (its menu, then Edit in YAML) and paste this in place of what is there.",
    ];
  if (level === "part")
    return [
      "This is a part: it goes inside another card, such as among a button's sub_buttons, or in a slot of another tangram.",
    ];
  return [
    `Edit the dashboard, then Add card, and pick ${entry}.`,
    "Or pick Manual and paste this in place of what is there.",
  ];
}
