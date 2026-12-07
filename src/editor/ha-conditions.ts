import { isNode } from "../schema/check";
import { isServer } from "../schema/conditions";
import { hasReference } from "../studio/draft";
import { loadHaEditor } from "../ha/adapters/ha-editors";

// Home Assistant's own editor of conditions, the one in a card's Visibility tab
// (`ha-card-conditions-editor`, see ../ha/adapters/ha-editors). Where it is missing or a list holds what it
// cannot edit, this library's own editor is used.

/** Whether Home Assistant's editor of conditions can be used, loading it the first time. */
export const loadHaConditions = (hass: unknown): Promise<boolean> =>
  loadHaEditor(hass, "ha-card-conditions-editor");

/** Kinds Home Assistant's editor turns into its automation format, naming an entity. */
const ABOUT_AN_ENTITY = new Set(["state", "numeric_state"]);

/**
 * Why Home Assistant's editor cannot edit these conditions as this library means them, or
 * undefined when it can: a value a parameter gives, a condition about the part's own entity (Home
 * Assistant's editor would write a fixed one in), or a template reading `entity` (only this
 * library's templates have it).
 */
export function notForHa(conditions: unknown): string | undefined {
  if (!Array.isArray(conditions)) return "not a list";
  if (hasReference(conditions)) return "a parameter gives a value";
  const visit = (condition: unknown): string | undefined => {
    if (!isNode(condition)) return undefined;
    if (Array.isArray(condition.conditions)) {
      for (const inner of condition.conditions) {
        const why = visit(inner);
        if (why) return why;
      }
      return undefined;
    }
    if (isServer(condition)) return undefined;
    const kind = condition.condition;
    if (typeof kind === "string" && ABOUT_AN_ENTITY.has(kind) && condition.entity === undefined)
      return "a condition is about the part's own entity";
    if (
      kind === "template" &&
      typeof condition.template === "string" &&
      /\bentity\b/.test(condition.template)
    )
      return "a template reads the part's entity";
    return undefined;
  };
  for (const condition of conditions) {
    const why = visit(condition);
    if (why) return why;
  }
  return undefined;
}

/**
 * The conditions as Home Assistant's editor takes them: this library's `template` conditions in its
 * automation format (`value_template`), which Home Assistant checks the same way.
 */
export function toHa(conditions: unknown[]): unknown[] {
  const convert = (condition: unknown): unknown => {
    if (!isNode(condition)) return condition;
    if (Array.isArray(condition.conditions))
      return { ...condition, conditions: condition.conditions.map(convert) };
    if (
      condition.condition === "template" &&
      typeof condition.template === "string" &&
      !("value_template" in condition)
    ) {
      const { template, ...rest } = condition;
      return { ...rest, value_template: template };
    }
    return condition;
  };
  return conditions.map(convert);
}
