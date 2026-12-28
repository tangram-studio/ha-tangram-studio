import type { StyleConfig } from "../schema/components";
import { drawable } from "../tangram/themes";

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

const isPadding = (key: string): boolean => key === "padding" || key.endsWith("_padding");

/** Up to four lengths, as CSS `padding` takes them, as top, right, bottom and left. */
function eachSide(padding: string): [string, string, string, string] {
  const [top, right = top, bottom = top, left = right] = padding.split(" ") as [
    string,
    ...string[],
  ];
  return [top, right, bottom, left];
}

/** The `--tangram-*` variables for a style block. A theme can set the same ones for every card. */
export function styleVariables(style: StyleConfig | undefined): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const [key, value] of Object.entries(style ?? {})) {
    if (value === undefined) continue;
    variables[`--tangram-${key.replaceAll("_", "-")}`] =
      typeof value === "number"
        ? `${value}${key.endsWith("_opacity") ? "%" : key.endsWith("_weight") || key.endsWith("_factor") ? "" : "px"}`
        : isPadding(key)
          ? value
              .trim()
              .replace(/(\d)(?=\s|$)/g, "$1px")
              .replace(/\s+/g, " ")
          : drawable(key.replaceAll("_", "-"), cssColor(String(value)));
  }
  // What works out a length from the padding takes one side of it, as a shorthand cannot be.
  const padding = variables["--tangram-padding"];
  if (padding !== undefined) {
    const [top, right, bottom, left] = eachSide(padding);
    Object.assign(variables, {
      "--tgs-padding-top": top,
      "--tgs-padding-right": right,
      "--tgs-padding-bottom": bottom,
      "--tgs-padding-left": left,
    });
  }
  return variables;
}
