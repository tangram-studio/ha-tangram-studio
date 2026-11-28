export type FeatureConfig = { type: string } & Record<string, unknown>;

/**
 * As Home Assistant's tile card does (frontend 2026.11): inline, the first feature goes beside the
 * text and the rest below, in up to two columns; otherwise all go below, one per line.
 */
export function splitFeatures(
  features: readonly FeatureConfig[],
  position: "bottom" | "inline" | undefined,
): { inline: FeatureConfig[]; below: FeatureConfig[]; columns: number } {
  if (position !== "inline") return { inline: [], below: [...features], columns: 1 };
  const below = features.slice(1);
  return { inline: features.slice(0, 1), below, columns: Math.min(below.length, 2) };
}
