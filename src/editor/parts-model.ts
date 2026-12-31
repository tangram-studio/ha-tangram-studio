import { kindOf } from "../components/shape-model";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import {
  CANVAS_PARTS,
  COMPONENT_LEVEL,
  HEADER_PARTS,
  LIST_PARTS,
  PICTURE_PARTS,
  SECTION_CARDS,
  STACK_PARTS,
  SUB_PARTS,
} from "../schema/components";
import { labelFor } from "./forms";

// What the editors of parts need to know about lists of parts, kept apart from the elements.

/** The lists of parts a component holds, what each takes, and the type an item may leave out. */
export interface Children {
  key: string;
  title: string;
  accepts: readonly string[];
  implied?: string;
}

export const CHILDREN: Record<string, readonly Children[] | undefined> = {
  button: [
    {
      key: "sub_buttons",
      title: "Sub-buttons",
      accepts: SUB_PARTS,
      implied: "sub_button",
    },
    {
      key: "bottom",
      title: "Sub-buttons below",
      accepts: SUB_PARTS,
      implied: "sub_button",
    },
  ],
  row: [
    {
      key: "sub_buttons",
      title: "Sub-buttons",
      accepts: SUB_PARTS,
      implied: "sub_button",
    },
  ],
  heading: [
    {
      key: "sub_buttons",
      title: "Sub-buttons",
      accepts: SUB_PARTS,
      implied: "sub_button",
    },
  ],
  list: [{ key: "rows", title: "Rows", accepts: LIST_PARTS, implied: "row" }],
  badges: [{ key: "badges", title: "Badges", accepts: ["badge", "spacer"], implied: "badge" }],
  section: [{ key: "cards", title: "Cards", accepts: SECTION_CARDS }],
  nav_bar: [{ key: "badges", title: "Badges", accepts: ["badge"], implied: "badge" }],
  picture: [
    {
      key: "elements",
      title: "Parts over the picture",
      accepts: PICTURE_PARTS,
    },
  ],
  group: [
    {
      key: "cards",
      title: "Cards",
      accepts: SECTION_CARDS.filter((type) => type !== "popup" && type !== "nav_bar"),
    },
  ],
  tabs: [{ key: "tabs", title: "Tabs", accepts: ["tab"], implied: "tab" }],
  tab: [
    {
      key: "cards",
      title: "Cards",
      accepts: SECTION_CARDS.filter((type) => type !== "popup" && type !== "nav_bar"),
    },
  ],
  stack: [{ key: "parts", title: "Parts", accepts: STACK_PARTS }],
  canvas: [{ key: "elements", title: "Parts", accepts: CANVAS_PARTS }],
  popup: [
    { key: "header", title: "Header", accepts: HEADER_PARTS },
    {
      key: "cards",
      title: "Cards",
      accepts: SECTION_CARDS.filter((type) => type !== "popup" && type !== "nav_bar"),
    },
  ],
};

/** The type of a part, or undefined for one this cannot edit, such as a nested tangram. */
export function typeOfPart(item: unknown, implied?: string): string | undefined {
  if (!isNode(item)) return undefined;
  const type = item.type ?? implied;
  return typeof type === "string" && Object.hasOwn(COMPONENT_LEVEL, type) ? type : undefined;
}

const textOf = (line: unknown): string | undefined => {
  const first = [line].flat()[0];
  if (typeof first === "string") return undefined;
  return isNode(first) && typeof first.text === "string" ? first.text : undefined;
};

/** How a part is shown in a list: an icon, what it is called, and what tells it from others. */
export interface PartRow {
  icon: string;
  title: string;
  about: string;
}

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/** An icon's picture in words: "fan speed 1" for `mdi:fan-speed-1`. */
const pictured = (icon: unknown): string =>
  typeof icon === "string" ? icon.replace(/^[a-z]+:/, "").replaceAll("-", " ") : "";

/** A part of a list; the kind a list is of (`implied`) goes without saying. */
export function partRow(item: unknown, hass: Hass | undefined, implied?: string): PartRow {
  if (!isNode(item)) return { icon: ICONS.other!, title: "YAML", about: "" };
  const friendly = (id: unknown): string => {
    if (typeof id !== "string" || !id) return "";
    const name = hass?.states[id]?.attributes.friendly_name;
    return typeof name === "string" ? name : id;
  };
  if (typeof item.tangram === "string") {
    const params = isNode(item.params) ? Object.values(item.params) : [];
    const entity = params.find((value) => typeof value === "string" && hass?.states[value]);
    return {
      icon: ICONS.tangram!,
      title: item.tangram || "Pick a tangram",
      about: ["Tangram", friendly(entity)].filter(Boolean).join(" · "),
    };
  }
  const type = String(item.type ?? implied ?? "part");
  // A drawing goes by what it draws: several are often about one entity.
  const drawn = type === "shape" ? labelFor(kindOf(item)) : "";
  const kind = kindName(type);
  const card = isNode(item.card) && typeof item.card.type === "string" ? item.card.type : "";
  const title =
    (typeof item.name === "string" && item.name) ||
    textOf(item.title) ||
    textOf(item.subtitle) ||
    drawn ||
    friendly(item.entity) ||
    card ||
    capital(pictured(item.icon)) ||
    kind;
  const about = [
    type === implied || title === kind ? "" : kind,
    typeof item.entity === "string" && item.entity !== title ? item.entity : "",
  ];
  return {
    icon: typeof item.icon === "string" ? item.icon : (ICONS[type] ?? ICONS.other!),
    title,
    about: about.filter(Boolean).join(" · "),
  };
}

/** What another card is until one is chosen. */
export const NEW_CARD = { type: "heading", heading: "Heading" };

export const ICONS: Record<string, string | undefined> = {
  button: "mdi:gesture-tap-button",
  sub_button: "mdi:circle-medium",
  list: "mdi:format-list-bulleted",
  badges: "mdi:label-multiple-outline",
  picture: "mdi:image-outline",
  group: "mdi:card-multiple-outline",
  tabs: "mdi:tab",
  tab: "mdi:tab",
  popup: "mdi:dock-window",
  nav_bar: "mdi:dock-bottom",
  row: "mdi:table-row",
  section: "mdi:view-grid-outline",
  ha_card: "mdi:home-assistant",
  heading: "mdi:format-header-pound",
  stack: "mdi:card-outline",
  canvas: "mdi:layers-outline",
  divider: "mdi:minus",
  graph: "mdi:chart-line",
  forecast: "mdi:weather-partly-cloudy",
  spacer: "mdi:arrow-expand-horizontal",
  slider: "mdi:tune-variant",
  stepper: "mdi:plus-minus-variant",
  badge: "mdi:label-outline",
  icon: "mdi:emoticon-outline",
  text: "mdi:format-text",
  shape: "mdi:shape-outline",
  tangram: "mdi:puzzle-outline",
  slot: "mdi:tray-arrow-down",
  each: "mdi:repeat",
  other: "mdi:code-braces",
};

const NOUNS: Record<string, string | undefined> = {
  sub_button: "sub-button",
  ha_card: "other card",
  popup: "pop-up",
  stepper: "plus and minus",
};
/** What a part of a type is called in a sentence. */
export const nounOf = (type: string): string => NOUNS[type] ?? labelFor(type).toLowerCase();

const SEVERAL: Record<string, string> = {
  person: "people",
  climate: "thermostats",
  weather: "weather entities",
};
/** Several entities of a domain, in words: "switches", "media players". */
export function severalOf(domain: string): string {
  const word = domain.replaceAll("_", " ");
  if (SEVERAL[domain]) return SEVERAL[domain];
  return /(s|x|ch|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

/** What a part of a type is called on its own: "Sub-button". */
export const kindName = (type: string): string => capital(nounOf(type));

/** What a list or a slot takes, in words: "row", "sub-button or divider". */
export function kindsInWords(accepts: unknown): string {
  const kinds = (Array.isArray(accepts) ? accepts : [accepts]).map((one) => nounOf(String(one)));
  return kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} or ${kinds.at(-1)}` : kinds[0]!;
}
