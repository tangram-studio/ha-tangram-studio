import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { COMPONENT_LEVEL } from "../schema/components";
import { labelFor } from "./forms";

// What the editors of parts need to know about lists of parts, kept apart from the elements.

/** The lists of parts a component holds, what each takes, and the type an item may leave out. */
export interface Children {
  key: string;
  title: string;
  accepts: readonly string[];
  implied?: string;
}

const SECTION_CARDS = [
  "button",
  "slider",
  "list",
  "badges",
  "heading",
  "ha_card",
  "picture",
  "group",
  "stack",
  "popup",
  "footer",
] as const;

export const CHILDREN: Record<string, readonly Children[] | undefined> = {
  button: [
    { key: "sub_buttons", title: "Sub-buttons", accepts: ["sub_button"], implied: "sub_button" },
    {
      key: "bottom_sub_buttons",
      title: "Sub-buttons below",
      accepts: ["sub_button"],
      implied: "sub_button",
    },
  ],
  row: [
    { key: "sub_buttons", title: "Sub-buttons", accepts: ["sub_button"], implied: "sub_button" },
  ],
  list: [{ key: "rows", title: "Rows", accepts: ["row"], implied: "row" }],
  badges: [
    { key: "badges", title: "Badges", accepts: ["badge"], implied: "badge" },
    { key: "end_badges", title: "Badges at the far end", accepts: ["badge"], implied: "badge" },
  ],
  section: [{ key: "cards", title: "Cards", accepts: SECTION_CARDS }],
  footer: [{ key: "badges", title: "Badges", accepts: ["badge"], implied: "badge" }],
  picture: [
    {
      key: "elements",
      title: "Elements over the picture",
      accepts: ["icon", "text", "badge", "sub_button"],
    },
  ],
  group: [
    {
      key: "cards",
      title: "Cards",
      accepts: SECTION_CARDS.filter((type) => type !== "popup" && type !== "footer"),
    },
  ],
  stack: [
    {
      key: "parts",
      title: "Parts",
      accepts: [
        "button",
        "list",
        "row",
        "text",
        "icon",
        "slider",
        "stepper",
        "sub_button",
        "badge",
        "badges",
        "heading",
        "picture",
        "divider",
        "stack",
      ],
    },
  ],
  popup: [
    {
      key: "sub_buttons",
      title: "Header sub-buttons",
      accepts: ["sub_button"],
      implied: "sub_button",
    },
    {
      key: "cards",
      title: "Cards",
      accepts: SECTION_CARDS.filter((type) => type !== "popup" && type !== "footer"),
    },
  ],
};

/** What a slot of a tangram takes, as types of parts. */
export const slotAccepts = (accepts: string): readonly string[] =>
  accepts === "card" ? SECTION_CARDS : [accepts];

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

/** A few words that tell one part from another in a list. */
export function partLabel(item: unknown, hass: Hass | undefined, implied?: string): string {
  if (!isNode(item)) return "YAML";
  if (typeof item.tangram === "string")
    return item.tangram ? `Tangram ${item.tangram}` : "Tangram (pick one)";
  const noun = nounOf(String(item.type ?? implied ?? "part"));
  const type = noun.charAt(0).toUpperCase() + noun.slice(1);
  if (typeof item.name === "string" && item.name) return item.name;
  const title = textOf(item.title) ?? textOf(item.content) ?? textOf(item.label);
  if (title) return title;
  if (typeof item.entity === "string" && item.entity) {
    const name = hass?.states[item.entity]?.attributes.friendly_name;
    return `${type}: ${typeof name === "string" ? name : item.entity}`;
  }
  if (isNode(item.card) && typeof item.card.type === "string") return `Card: ${item.card.type}`;
  return type;
}

const NOUNS: Record<string, string | undefined> = {
  sub_button: "sub-button",
  ha_card: "other card",
};
/** What a part of a type is called in a sentence. */
export const nounOf = (type: string): string => NOUNS[type] ?? labelFor(type).toLowerCase();
