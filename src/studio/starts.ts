import type { Node } from "../schema/check";
import type { Level } from "../schema/components";

export interface Start {
  /** The type of component, or a render of its own. */
  type: string;
  title?: string;
  about: string;
  render?: Node;
}

/** What to build on, for each kind: nothing at all, or one component to grow from. */
export const BUILDS: Record<Level, Start[]> = {
  card: [
    {
      type: "canvas",
      title: "Blank card",
      about: "Nothing in it yet: put each part where you want it",
      render: { type: "canvas", min_height: 120, elements: [] },
    },
    { type: "button", about: "An entity, with actions and a slider" },
    { type: "list", about: "Rows of readouts" },
    { type: "picture", about: "A camera or an image, with parts over it" },
    { type: "canvas", about: "Parts where you put them, one over another" },
    { type: "stack", about: "Parts in one card, in a column or a row" },
    { type: "group", about: "Cards under a title, such as a room" },
    { type: "tabs", about: "Cards in tabs, one tab's at a time" },
    { type: "badges", about: "Small readouts in a row" },
    { type: "heading", about: "A title over cards" },
    { type: "popup", about: "Cards that open over the dashboard" },
    { type: "nav_bar", about: "Ways to your views, along the bottom" },
    { type: "ha_card", about: "Home Assistant's own card, or a custom one" },
  ],
  section: [
    {
      type: "section",
      title: "Blank section",
      about: "Nothing in it yet: add cards to it",
      render: { type: "section", cards: [] },
    },
    { type: "section", about: "A heading with a card under it, to add more to" },
  ],
  part: [
    {
      type: "sub_button",
      title: "Blank part",
      about:
        "Nothing in it yet: give it an icon, a text or an entity, then use it inside your cards",
      render: { type: "sub_button" },
    },
    { type: "sub_button", about: "A small button inside a card" },
    { type: "row", about: "A line of a list" },
    { type: "badge", about: "A small readout" },
    { type: "slider", about: "A value to drag" },
    { type: "stepper", about: "Plus and minus around a value" },
    { type: "graph", about: "How a sensor has been" },
    { type: "forecast", about: "The days or hours to come" },
  ],
};
