import type { StyleConfig } from "../schema/components";

// Colour names that Home Assistant's colour picker saves. Themes define them as --<name>-color.
const HA_COLORS = new Set(
  (
    "primary accent red pink purple deep-purple indigo blue light-blue cyan teal green light-green " +
    "lime yellow amber orange deep-orange brown light-grey grey dark-grey blue-grey black white disabled"
  ).split(" "),
);

/** A picker name follows the theme; anything else is already a CSS colour. */
export const cssColor = (color: string): string =>
  HA_COLORS.has(color) ? `var(--${color}-color)` : color;

/** The `--tangram-*` variables for a style block. A theme can set the same ones for every card. */
export function styleVariables(style: StyleConfig | undefined): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [key, value] of Object.entries(style ?? {})) {
    if (value === undefined) continue;
    variables[`--tangram-${key.replaceAll("_", "-")}`] =
      typeof value === "number"
        ? `${value}${key.endsWith("_opacity") ? "%" : key.endsWith("_weight") ? "" : "px"}`
        : key.endsWith("_padding")
          ? value.trim().replace(/(\d)(?=\s|$)/g, "$1px")
          : cssColor(value);
  }
  return variables;
}
