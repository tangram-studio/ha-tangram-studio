import type { OptionGroup } from "../editor/component-form";

/** A piece of a part, as its title or its icon: its name, and which it is of those called so. */
export interface PartPiece {
  name: string;
  nth: number;
}

const TEXT = ["long_text", "overflow", "align", "contrast"];
const ICON = ["shows", "show_icon", "picture", "icon_position", "color", "use_light_color", "tint"];

/** What it is called; one of several says which. */
export const pieceName = ({ name, nth }: PartPiece): string => (nth ? `${name} ${nth + 1}` : name);

/**
 * The options that make each piece what it is, beside the values of the theme, which are measured
 * (`pieces.ts`). An option that the part does not have is passed over.
 */
const OPTIONS: Readonly<Record<string, readonly string[]>> = {
  Title: ["name", "title", ...TEXT],
  Subtitle: ["subtitle", "subtitle_animation", ...TEXT],
  Heading: ["title", "icon", "heading_style", ...TEXT],
  Text: ["name", "title", "value", ...TEXT],
  Value: ["value", "value_color", "show_value", "slider"],
  Icon: ["icon", "state_color", "icon_animation", "animation", ...ICON],
  Picture: ["image", "aspect_ratio", "fit_mode", "camera_view", ...ICON],
  "Icon badge": ["icon_badge", "badge"],
  Slider: ["slider", "color", "use_light_color"],
  "Plus and minus": ["stepper"],
  "Progress bar": ["progress", "color"],
  Artwork: ["artwork"],
  Arrow: ["menu"],
  Menu: ["menu"],
  "Volume panel": ["commands"],
  Line: ["line", "heading_style"],
  Bullet: ["bullet", "bullet_color"],
  "Press button": ["input", "confirmation"],
  Field: ["input"],
  Tabs: ["tabs_style", "align"],
  Tab: ["tabs_style"],
};

/** Of a part's options, those that shape a piece of it. */
export function optionsOf<T extends Pick<OptionGroup, "block" | "fields">>(
  piece: string,
  groups: readonly T[],
): T[] {
  const names = new Set(OPTIONS[piece] ?? []);
  return groups.flatMap((group) => {
    if (group.block) return names.has(group.block) ? [group] : [];
    const fields = group.fields.filter(({ name }) => names.has(name));
    return fields.length ? [{ ...group, fields }] : [];
  });
}
