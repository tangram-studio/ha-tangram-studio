import { CHILDREN, isNode, isTemplate, type Node } from "../schema/check";
import { isMap } from "../ha/maps";
import { kindOf } from "../components/shape-model";
import { isTinted } from "../ha/types";
import { OVERFLOWS } from "../schema/components";
import { helpFor } from "../schema/help";
import { controlsOf } from "../schema/controls";
import { isGiven } from "../studio/draft";
import type { OptionGroup, Tab } from "./component-form";
import { choice, labelFor, type Field } from "./forms";
import { kindName } from "./parts-model";

// How the options of a part are laid out: in groups by what they mean, the most used first, and
// what an option needs before it can do anything. The Studio and the card editors draw from it.

/** One line of the options: an option, a block that is on or off, or several options asked as one. */
export type Item =
  { kind: "field"; field: Field; block?: string } | { kind: "block"; group: OptionGroup };

/** A box of options. */
export interface Section {
  title: string;
  items: Item[];
  /** Seldom set: shown once set, or when all of the box is asked for. */
  rare: Item[];
}

// --- options that are one question together ---------------------------------------------------------

/** One question over several options, such as what stands in the place of the icon. */
export interface Joined {
  about: string;
  parts: readonly string[];
  read(node: Node): string;
  write(node: Node, value: string): Node;
}

const without = (node: Node, ...keys: string[]): Node =>
  Object.fromEntries(Object.entries(node).filter(([key]) => !keys.includes(key)));

export const JOINED: Record<string, Joined> = {
  shows: {
    about: "What stands in the icon's place.",
    parts: ["show_icon", "picture"],
    read: (node) =>
      node.show_icon === false
        ? "none"
        : node.picture !== undefined && node.picture !== false
          ? "picture"
          : "icon",
    write: (node, value) => {
      if (value === "none") return { ...node, show_icon: false };
      const { picture } = node;
      const rest = without(node, "show_icon", "picture");
      return value === "icon"
        ? rest
        : { ...rest, picture: picture === undefined || picture === false ? true : picture };
    },
  },
  long_text: {
    about: "What becomes of text that does not fit: cut, on more lines, or sliding back and forth.",
    parts: ["overflow"],
    read: (node) => String(node.overflow ?? "cut"),
    write: (node, value) => {
      const rest = without(node, "overflow");
      return value === "cut" ? rest : { ...rest, overflow: value };
    },
  },
};
const SHOWS: Field = { name: "shows", selector: choice(["icon", "picture", "none"]) };
const LONG_TEXT: Field = { name: "long_text", selector: choice(["cut", ...OVERFLOWS]) };
const SHOWS_ICON: Field = { name: "shows", selector: choice(["icon", "picture"]) };

/** Asked apart where one of them is no plain value: an input, a template, or one for each state. */
const askedPlainly = (node: Node, { parts }: Joined): boolean =>
  parts.every((name) => {
    const value = node[name];
    return !isGiven(value) && !isTemplate(value) && !isMap(value);
  });

// --- the groups -------------------------------------------------------------------------------------

type Plan = [title: string, names: readonly string[], rare?: readonly string[]][];
// The first tab has the same groups in the same order on every part: what it says, its icon, what
// only this kind of part has, what is worked on it, what a press does, and when it is there.
const TEXT = ["entity", "name", "title", "subtitle", "value"];
const ICON = ["shows", "icon", "picture", "state_color", "icon_badge", "badge"];
export const CONTROLS = "Controls";
export const SHOWN = "Shown when";
export const CHANGES = "Changes when";
/** What only this kind of part has, the most used first; one that is not here shows all it has. */
const OWN: Record<string, readonly string[] | undefined> = {
  button: [],
  sub_button: [],
  badge: [],
  icon: [],
  shape: ["shape", "path", "variation", "entity"],
  row: [],
  heading: ["heading_style", "line"],
  popup: ["hash", "show_header", "show_close", "close_outside", "close_after"],
  picture: ["image", "aspect_ratio", "fit_mode", "camera_view"],
  canvas: ["min_height", "aspect_ratio", "entity", "name"],
  list: ["visible_rows", "bullet", "bullet_color"],
};
/** What is worked on a part, beside its slider, menu and the like. */
const WORKED = ["input", "confirmation"];
/** Of the texts and the icon, what is seldom set on a part. */
const SELDOM: Record<string, readonly string[] | undefined> = {
  heading: ["entity", "area", "name"],
};

const firstTab = (type: string, names: readonly string[]): Plan => {
  const seldom = SELDOM[type] ?? [];
  const common = new Set([
    ...[...TEXT, ...ICON, ...WORKED, ...seldom],
    ...[...PRESSES, ...CONDITIONS].flatMap(([, some]) => some),
  ]);
  const own = OWN[type] ?? BLOCK_FIRST[type] ?? names.filter((name) => !common.has(name));
  return [
    ["Text", TEXT.filter((name) => !seldom.includes(name) && !own.includes(name)), seldom],
    ["Icon", ICON],
    [kindName(type), own],
    [CONTROLS, WORKED],
    ...PRESSES,
    ...CONDITIONS,
  ];
};
/** The slider's and the stepper's own options, as a part and as a block of a button. */
const BLOCK_FIRST: Record<string, readonly string[] | undefined> = {
  slider: [
    "control",
    "activation",
    "hold_time",
    "show_value",
    "min",
    "max",
    "stops",
    "free",
    "show_ticks",
    "saturation",
  ],
  stepper: ["control", "position", "step", "min", "max"],
  menu: ["list", "options"],
  commands: ["buttons", "position"],
};
const LOOKS: Plan = [
  [
    "Color",
    ["color", "tint", "contrast", "use_light_color", "background", "value_color", "artwork"],
  ],
  [
    "Layout",
    [
      "layout",
      "icon_position",
      "align",
      "bar",
      "tabs_style",
      "frame",
      "width",
      "sub_position",
      "sub_rows",
      "long_text",
      "overflow",
    ],
  ],
  [
    "Movement",
    ["animation", "change_animation", "appear_animation", "icon_animation", "subtitle_animation"],
  ],
];
const PRESSES: Plan = [
  [
    "When pressed",
    [
      "tap_action",
      "hold_action",
      "double_tap_action",
      "icon_tap_action",
      "icon_hold_action",
      "icon_double_tap_action",
      "ask_code",
      "confirm_unlock",
      "open_action",
      "close_action",
    ],
  ],
];
const CONDITIONS: Plan = [
  ["Opens by itself", ["open_when", "stay_open", "close_when"]],
  [SHOWN, ["hidden", "hide_empty", "visibility"]],
  [CHANGES, ["when"]],
];

/** Lines a switch of their own turned off before: the line itself says so now (`LINE_NONE`). */
const SWITCHES = new Set(["show_subtitle", "show_value_line", "show_title"]);
/** The lines that can be left out where they would show something by themselves. */
export const LINE_NONE: Record<string, string | undefined> = {
  button: "subtitle",
  row: "value",
  badge: "title",
};

/** The groups of a tab's options, each option once. */
export function layoutOf(
  type: string,
  tab: Tab,
  groups: readonly OptionGroup[],
  node: Node,
): Section[] {
  const features = groups.find(({ title }) => title === "Card features")?.fields ?? [];
  const plain = groups.filter(({ block, title }) => title !== "Card features" && !block);
  const holders = groups.filter(({ block }) => block && block !== "style");
  const left = new Map(
    plain
      .flatMap(({ fields }) => fields)
      // CSS has a box of its own, after everything else (`cssBox`).
      .filter(({ name }) => !SWITCHES.has(name) && name !== "css")
      .map((field) => [field.name, field]),
  );
  for (const field of [
    ...(left.has("overflow") ? [LONG_TEXT] : []),
    ...(left.has("picture") ? [left.has("show_icon") ? SHOWS : SHOWS_ICON] : []),
  ]) {
    const joined = JOINED[field.name]!;
    if (!askedPlainly(node, joined)) continue;
    left.set(field.name, field);
    // The picture's address stays a line of its own, under the choice.
    for (const part of joined.parts) if (part !== "picture") left.delete(part);
  }
  const plan = tab === "look" ? LOOKS : firstTab(type, [...left.keys()]);
  const take = (names: readonly string[]): Item[] =>
    names.flatMap((name): Item[] => {
      const field = left.get(name);
      left.delete(name);
      return field ? [{ kind: "field", field }] : [];
    });
  const sections = plan.map(([title, names, rare = []]): Section => ({
    title,
    items: take(names),
    rare: take(rare),
  }));
  // What has no place of its own is with what only this kind of part has, or with its layout.
  const own = sections.find(({ title }) => title === (tab === "look" ? "Layout" : kindName(type)));
  own!.rare.push(...take([...left.keys()]));
  sections
    .find(({ title }) => title === CONTROLS)
    ?.items.push(
      ...holders.map((group): Item => ({ kind: "block", group })),
      ...features.map((field): Item => ({
        kind: "field",
        field: field.name === "features" ? { ...field, title: "Card features" } : field,
      })),
    );
  return sections.filter(({ items, rare }) => items.length || rare.length);
}

/** The options of a block, the most used first. */
export function blockLayout(group: OptionGroup): { items: Item[]; more: Item[] } {
  const { block } = group;
  const first = (block && BLOCK_FIRST[block]) || group.fields.map(({ name }) => name);
  const fields = group.fields.filter(({ name }) => name !== "enabled");
  const item = (field: Field): Item => ({ kind: "field", field, ...(block && { block }) });
  const byName = (name: string) => fields.find((field) => field.name === name);
  return {
    items: first.flatMap((name) => byName(name) ?? []).map(item),
    more: fields.filter(({ name }) => !first.includes(name)).map(item),
  };
}

// --- what an option needs --------------------------------------------------------------------------

export interface Need {
  /** The option it stands under, if that is in the same group. */
  under?: string;
  /** Whether it can do something now. */
  met: boolean;
  /** Why it cannot. */
  why: string;
}
/** What is known of a part beside its options. */
export interface Around {
  /** Its entity, or its holder's. */
  entity?: string | undefined;
  /** Whether it stands in a stack; undefined where that is not known. */
  stacked?: boolean | undefined;
  /** Whether it stands among sub-buttons; undefined where that is not known. */
  small?: boolean | undefined;
}

/** Whether the part at a path stands among sub-buttons, or in a repeat among them. */
export function amongSubs(path: readonly unknown[]): boolean | undefined {
  const list = path.findLast(
    (key) => typeof key === "string" && (key === "slots" || Object.hasOwn(CHILDREN, key)),
  );
  // In a slot, or the outermost part of a tangram: that depends on where it is used.
  return list === undefined || list === "slots"
    ? undefined
    : list === "sub_buttons" || list === "bottom";
}

/** Entities whose row has a box to type in or a Press button (`input-model.ts`, `row.ts`). */
const TYPED_IN = new Set([
  "button",
  "input_button",
  "input_text",
  "text",
  "number",
  "input_number",
]);

const set = (value: unknown): boolean =>
  value !== undefined &&
  value !== null &&
  value !== false &&
  value !== "" &&
  !(Array.isArray(value) && !value.length) &&
  !(isNode(value) && !Object.keys(value).length);

/** What an option needs, or undefined where it needs nothing. `node` has values, not inputs. */
export function needOf(
  node: Node,
  name: string,
  block: string | undefined,
  { entity, stacked, small }: Around = {},
): Need | undefined {
  const type = String(node.type);
  const domain = entity?.split(".")[0];
  const need = (under: string | undefined, met: boolean, why: string): Need => ({
    ...(under && { under }),
    met,
    why,
  });
  // The slider on its own has the same options as the slider of a button.
  const holder = block && isNode(node[block]) ? (node[block] as Node) : node;
  if (block === "slider" || type === "slider") {
    if (name === "free" || name === "show_ticks")
      return need("stops", set(holder.stops), "it has no stops");
    if (name === "hold_time")
      return need("activation", holder.activation === "hold", "holding does not start it");
    if (name === "saturation") {
      const sets = holder.control ?? (domain ? controlsOf(domain)[0] : undefined);
      return need("control", sets === "hue", "it does not set the hue");
    }
    if (name === "value_position")
      return need("show_value", holder.show_value !== "never", "its value is not written out");
  }
  if (block) return undefined;
  const shows = JOINED.shows!.read(node);
  const pictured = isNode(node.picture) ? "icon" : shows;
  const HAS_ICON = ["button", "sub_button", "badge", "row", "icon"];
  if (HAS_ICON.includes(type)) {
    switch (name) {
      case "icon":
      case "state_color":
        return need(
          "shows",
          pictured === "icon",
          shows === "none" ? "no icon is shown" : "a picture is shown in its place",
        );
      case "picture":
        return need("shows", shows === "picture", "no picture is shown");
      case "icon_badge":
      case "badge":
      case "icon_animation":
        return need(undefined, shows !== "none", "no icon is shown");
      case "use_light_color":
        return domain && domain !== "light"
          ? need(undefined, false, "its entity is not a light")
          : undefined;
    }
  }
  // One that a template or an input gives may be any of them.
  if (type === "shape" && (node.shape === undefined || typeof node.shape === "string")) {
    const kind = kindOf(node);
    const only = (of: readonly string[], why: string): Need =>
      need("shape", of.includes(kind), why);
    switch (name) {
      case "size":
        return isNode(node.place) && (set(node.place.width) || set(node.place.height))
          ? need(undefined, false, "its place gives it a width or a height")
          : undefined;
      case "path":
        return only(["path"], "only a path has one");
      case "thickness":
        return only(["ring", "line", "blob", "path"], "a circle is filled");
      case "dash":
        return kind === "blob" || kind === "path"
          ? need("thickness", set(node.thickness), "it is filled, not an outline")
          : only(["ring", "line"], "a circle is filled");
      case "variation":
        return only(["blob"], "only a blob has one");
      case "rotate":
        return only(["line", "blob", "path"], "only a line, a blob and a path are turned");
    }
  }
  switch (name) {
    case "contrast":
      return need("tint", set(node.tint ?? isTinted(entity)), "the card is not coloured");
    case "bullet_color":
      return need("bullet", set(node.bullet), "it has no bullet");
    case "value_color":
      return need(undefined, node.value !== false, "its value is not shown");
    case "subtitle_animation":
      return need(undefined, node.subtitle !== false, "it has no subtitle");
    case "sub_rows":
    case "sub_position":
      return need(undefined, set(node.sub_buttons), "it has no sub-buttons beside the text");
    case "features_position":
      return need("features", set(node.features), "it has no card features");
    case "frame":
      return stacked === undefined ? undefined : need(undefined, stacked, "it is not in a stack");
    case "width":
      return type === "ha_card" && small === false
        ? need(undefined, false, "it is not among sub-buttons")
        : undefined;
    case "ask_code":
      return domain && domain !== "lock"
        ? need(undefined, false, "its entity is not a lock")
        : undefined;
    case "confirm_unlock":
      if (domain === "lock") return need("commands", isNode(node.commands), "it has no commands");
      return domain ? need(undefined, false, "its entity is not a lock") : undefined;
    case "confirmation":
      return need(
        "input",
        node.input !== false && (!domain || domain === "button" || domain === "input_button"),
        node.input === false ? "it has no Press button" : "its entity has no Press button",
      );
    case "input":
      return domain
        ? need(undefined, TYPED_IN.has(domain), "its entity takes nothing typed in or pressed")
        : undefined;
    case "show_close":
      return need("show_header", node.show_header !== false, "it has no header");
    case "stay_open":
      return need("open_when", set(node.open_when), "nothing opens it by itself");
    case "camera_view":
      return need(undefined, !domain || domain === "camera", "its entity is not a camera");
    case "progress":
      return need(undefined, !domain || domain === "media_player", "it is not a media player");
    case "fit_mode":
      return need(
        "aspect_ratio",
        !set(node.entity) || set(node.aspect_ratio),
        "the picture has its own shape",
      );
    case "filter_entity":
      return need("state_filter", set(node.state_filter), "it has no state filter");
    case "image":
      return need(undefined, domain !== "camera", "a camera shows its own picture");
    case "name":
      return type === "heading"
        ? need("entity", set(node.entity) || set(node.area), "the heading has no entity")
        : undefined;
    default:
      return undefined;
  }
}

// --- what is said without opening anything ---------------------------------------------------------

/** What an option is when it is left out, in words; its value too, where it is one. */
export function usualOf(
  type: string,
  name: string,
  block?: string,
): { words: string; value?: string } {
  if (name === "shows") return { words: "Icon", value: "icon" };
  if (name === "long_text") return { words: "Cut", value: "cut" };
  // Of a slider on a button, not of the slider on its own.
  if (block === "slider" && name === "activation") return { words: "Swipe", value: "swipe" };
  const said = helpFor(type, name, block)?.default ?? "";
  const value = /^`([\w-]+)`$/.exec(said)?.[1];
  const text = said.replaceAll("`", "");
  return value
    ? { words: labelFor(value), value }
    : { words: text.charAt(0).toUpperCase() + text.slice(1) };
}

/** What a closed block has, in a few words. */
export function blockSays(node: Node, { block, fields }: OptionGroup, entity?: string): string {
  const holder = block ? node[block] : undefined;
  if (!isNode(holder) || holder.enabled === false) return "";
  const domain = entity?.split(".")[0];
  const says: string[] = [];
  const first = { slider: "control", stepper: "control", menu: "list" }[block as string];
  if (first) {
    const now = holder[first];
    const field = fields.find(({ name }) => name === first);
    const options = isNode(field?.selector?.select)
      ? (field.selector.select.options as { value: string }[])
      : [];
    const usual = domain && options.length ? options[0]!.value : undefined;
    const value =
      typeof now === "string" ? now : block === "slider" && domain ? controlsOf(domain)[0] : usual;
    if (value) says.push(labelFor(value));
  }
  if (block === "commands" && Array.isArray(holder.buttons)) says.push(`${holder.buttons.length}`);
  const others = Object.keys(holder).filter((key) => key !== first && key !== "enabled").length;
  if (others) says.push(`${others} set`);
  return says.join(", ");
}
