import { variableKind } from "../tangram/themes";

/** A value offered for a variable, in words; `swatch` for a colour. */
export interface ValueChoice {
  label: string;
  value: string;
  swatch?: boolean;
}

const color = (label: string, name: string): ValueChoice => ({
  label,
  value: `var(--${name})`,
  swatch: true,
});

/** Home Assistant's own colours, which follow its theme and its light and dark mode. */
const COLORS: ValueChoice[] = [
  color("Primary", "primary-color"),
  color("Accent", "accent-color"),
  color("Text", "primary-text-color"),
  color("Secondary text", "secondary-text-color"),
  color("Card", "card-background-color"),
  color("Page", "primary-background-color"),
  color("Grey background", "secondary-background-color"),
  color("Divider", "divider-color"),
  ...[
    "Red",
    "Pink",
    "Purple",
    "Indigo",
    "Blue",
    "Cyan",
    "Teal",
    "Green",
    "Lime",
    "Amber",
    "Orange",
    "Brown",
    "Grey",
  ].map((label) => color(label, `${label.toLowerCase()}-color`)),
  { label: "Transparent", value: "transparent", swatch: true },
];

const list = (...pairs: [label: string, value: string][]): ValueChoice[] =>
  pairs.map(([label, value]) => ({ label, value }));

const lengths = (...sizes: number[]): ValueChoice[] =>
  sizes.map((size) => ({ label: `${size}px`, value: `${size}px` }));

const CORNERS = list(
  ["Square", "0px"],
  ["Slight", "8px"],
  ["Round", "12px"],
  ["Rounder", "20px"],
  ["Pill", "28px"],
);
const SHADOWS = list(
  ["None", "none"],
  ["Soft", "0 1px 3px rgb(0 0 0 / 15%)"],
  ["Medium", "0 2px 8px rgb(0 0 0 / 20%)"],
  ["Strong", "0 6px 20px rgb(0 0 0 / 30%)"],
);

/** The values offered for a variable; one that suits none of them has an empty list. */
export function choicesFor(name: string): readonly ValueChoice[] {
  if (name === "backdrop-filter")
    return list(["None", "none"], ["Light blur", "blur(8px)"], ["Strong blur", "blur(20px)"]);
  if (name === "filter")
    return list(["None", "none"], ["No colour", "grayscale(1)"], ["Muted", "saturate(0.6)"]);
  if (name === "on-shadow")
    return list(
      ["None", "none"],
      ["Line", "0 0 0 1px currentcolor"],
      ["Glow", "0 0 14px color-mix(in srgb, currentcolor 50%, transparent)"],
    );
  if (name.endsWith("shadow")) return SHADOWS;
  if (name === "icon-radius")
    return list(["Square", "0px"], ["Slight", "6px"], ["Round", "12px"], ["Circle", "50%"]);
  if (name.endsWith("-radius")) return CORNERS;
  if (name === "row-line-height")
    return list(["Normal", "normal"], ["Tight", "1.2"], ["Loose", "1.6"]);
  switch (variableKind(name)) {
    case "color":
      return COLORS;
    case "percent":
      return [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((part) => ({
        label: `${part}%`,
        value: `${part}%`,
      }));
    case "weight":
      return list(["Light", "300"], ["Normal", "400"], ["Medium", "500"], ["Bold", "700"]);
    case "font_style":
      return list(["Normal", "normal"], ["Italic", "italic"]);
    case "padding":
      return list(["None", "0px"], ["Tight", "4px"], ["Normal", "8px"], ["Wide", "16px"]);
    case "length":
      if (/border-width|edge-width|divider-width/.test(name)) return lengths(0, 1, 2, 3);
      if (/(title|text|value|subtitle)-size$|header-size$/.test(name))
        return lengths(11, 12, 13, 14, 16, 18, 20, 24);
      if (/(gap|spacing)$/.test(name)) return lengths(0, 4, 8, 12, 16);
      if (/icon-size$|arrow-size$/.test(name)) return lengths(16, 20, 24, 28, 32);
      if (/height$/.test(name)) return lengths(24, 32, 36, 40, 48, 56, 64);
      return [];
    default:
      return [];
  }
}
