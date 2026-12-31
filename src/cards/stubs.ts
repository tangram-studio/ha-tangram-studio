// What each card starts as when it is picked from Home Assistant's card picker, by component type.
// Each one is a valid configuration: `stubs.test.ts` checks it.
import { SAMPLE_PICTURE } from "../schema/components";

type CardConfig = Record<string, unknown>;

/** The button's start when the home has no light. */
export const BUTTON_STUB: CardConfig = { title: { text: "Button" }, icon: "mdi:gesture-tap" };

export const STUBS = {
  list: { rows: [{ entity: "sun.sun" }] },
  badges: { badges: [{ entity: "sun.sun" }] },
  badge: { entity: "sun.sun" },
  popup: {
    hash: "popup",
    header: [{ type: "button", icon: "mdi:card-outline", name: "Pop-up" }],
    cards: [{ type: "list", rows: [{ entity: "sun.sun" }] }],
  },
  picture: { image: SAMPLE_PICTURE, aspect_ratio: "16:9" },
  group: {
    cards: [
      { type: "heading", heading_style: "card", title: { text: "Group" } },
      { type: "button", entity: "sun.sun" },
    ],
  },
  tabs: {
    tabs: [
      { name: "Sun", icon: "mdi:weather-sunny", cards: [{ type: "button", entity: "sun.sun" }] },
      { name: "More", icon: "mdi:dots-horizontal", cards: [] },
    ],
  },
  stack: {
    parts: [
      { type: "heading", heading_style: "card", title: { text: "Stack" } },
      { type: "list", rows: [{ entity: "sun.sun" }] },
      { type: "divider" },
      { type: "row", icon: "mdi:gesture-tap", title: { text: "Footer" }, value: false },
    ],
  },
  canvas: {
    min_height: 120,
    elements: [
      { type: "icon", entity: "sun.sun", place: { at: "top_right", x: 12, y: 12 } },
      {
        type: "text",
        title: { text: "Canvas" },
        subtitle: { text: "Parts where you put them" },
        place: { at: "bottom_left", x: 16, y: 12 },
      },
    ],
  },
  heading: { title: { text: "Heading" } },
  nav_bar: {
    badges: [
      {
        icon: "mdi:home",
        title: { text: "Home" },
        tap_action: { action: "navigate", navigation_path: "#home" },
      },
    ],
  },
} satisfies Record<string, CardConfig>;

/** A copy, so that a card the editor changes never changes the next one picked. */
export const stub = (type: keyof typeof STUBS): CardConfig => structuredClone(STUBS[type]);
