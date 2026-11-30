import { isNode } from "../schema/check";
import { isServer } from "../schema/conditions";
import { hasReference } from "../studio/draft";

// Home Assistant's own editor of conditions, the one in a card's Visibility tab
// (`ha-card-conditions-editor`). It is not part of what Home Assistant promises custom cards:
// it is loaded with the editor of Home Assistant's conditional card, which is, and where it is
// missing or a list holds what it cannot edit, this library's own editor is used.

const ELEMENT = "ha-card-conditions-editor";

let loading: Promise<boolean> | undefined;

/**
 * Whether Home Assistant's editor can be used, loading it the first time, with the words it uses
 * (its dashboards' own, which only a dashboard has loaded).
 */
export function loadHaConditions(hass: unknown): Promise<boolean> {
  const words = (hass as { loadFragmentTranslation?: (fragment: string) => Promise<unknown> })
    ?.loadFragmentTranslation;
  if (typeof words === "function") void words.call(hass, "lovelace").catch(() => undefined);
  return (loading ??= (async () => {
    if (customElements.get(ELEMENT)) return true;
    try {
      const helpers = await (
        window as unknown as { loadCardHelpers?: () => Promise<CardHelpers> }
      ).loadCardHelpers?.();
      if (!helpers) return false;
      const card = helpers.createCardElement({
        type: "conditional",
        conditions: [],
        card: { type: "markdown", content: "" },
      });
      await customElements.whenDefined(card.localName);
      const made = customElements.get(card.localName) as { getConfigElement?: () => unknown };
      await made.getConfigElement?.();
      await Promise.race([
        customElements.whenDefined(ELEMENT),
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]);
      return customElements.get(ELEMENT) !== undefined;
    } catch {
      return false;
    }
  })());
}

interface CardHelpers {
  createCardElement(config: object): HTMLElement;
}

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
