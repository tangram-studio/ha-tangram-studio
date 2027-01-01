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

/** The same with other entities in the place of some, wherever they are. */
export function withEntities(value: unknown, instead: Readonly<Record<string, string>>): unknown {
  if (typeof value === "string")
    return Object.hasOwn(instead, value) && instead[value] ? instead[value] : value;
  if (Array.isArray(value)) return value.map((one) => withEntities(one, instead));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, one]) => [key, withEntities(one, instead)]),
  );
}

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
      "This is a part: it goes inside another tangram. Open that one in the Studio, and pick it where its parts are added, such as Sub-buttons in a button's options.",
      "Or paste this among the parts of a card, such as a button's sub_buttons.",
    ];
  return [
    `Edit the dashboard, then Add card, and pick ${entry}.`,
    "Or pick Manual and paste this in place of what is there.",
  ];
}
