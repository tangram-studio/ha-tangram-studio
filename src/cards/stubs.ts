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
    header: [{ type: "button", icon: "mdi:card-outline", title: { text: "Pop-up" } }],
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
