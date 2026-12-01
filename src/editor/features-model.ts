import { isNode } from "../schema/check";
import { hasReference } from "../studio/draft";

/** The element a feature is drawn by, as Home Assistant names it. */
export const featureTag = (type: string): string =>
  type.startsWith("custom:") ? type.slice("custom:".length) : `hui-${type}-card-feature`;

/** Why Home Assistant's editor cannot show these features, or undefined when it can. */
export function notForHaFeatures(
  features: unknown,
  entity: string | undefined,
): string | undefined {
  if (features !== undefined && !Array.isArray(features)) return "not a list";
  if (hasReference(features)) return "a parameter gives a value";
  if (
    Array.isArray(features) &&
    features.some((one) => !isNode(one) || typeof one.type !== "string")
  )
    return "a feature has no type";
  if (!entity) return "it needs the part's entity";
  return undefined;
}
