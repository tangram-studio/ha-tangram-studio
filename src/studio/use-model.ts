import { stringify } from "yaml";
import type { Node } from "../schema/check";

/**
 * What to put on a dashboard for one tangram: a card, a section, or a part inside another card,
 * with the preview's parameters and slots. The Studio never writes dashboards itself.
 */
export function useYaml(level: unknown, instance: Node): string {
  const body = Object.fromEntries(
    Object.entries(instance).filter(
      ([key, value]) => key !== "type" && value !== undefined && !isEmpty(value),
    ),
  );
  if (level === "section") return stringify({ strategy: { type: "custom:tangram", ...body } });
  if (level === "primitive") return stringify({ type: "tangram", ...body });
  return stringify({ type: "custom:tangram-card", ...body });
}

const isEmpty = (value: unknown): boolean =>
  typeof value === "object" && value !== null && Object.keys(value).length === 0;

/** The steps that go with it, for each level. */
export function useSteps(level: unknown, id: string): string[] {
  // The standard tangrams share the plain entry; the others each have one of their own.
  const entry = id.startsWith("std_")
    ? `Tangram, then choose ${id} in its editor`
    : `Tangram: ${id}`;
  if (level === "section")
    return [
      `Edit the dashboard, then Create section, then Automatic section, and pick ${entry}.`,
      "Or open a section's YAML (its menu, then Edit in YAML) and paste this in place of what is there.",
    ];
  if (level === "primitive")
    return [
      "This is a part: it goes inside another card, such as among a button's sub_buttons, or in a slot of another tangram.",
    ];
  return [
    `Edit the dashboard, then Add card, and pick ${entry}.`,
    "Or pick Manual and paste this in place of what is there.",
  ];
}
