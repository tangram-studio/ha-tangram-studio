// Adapter: Home Assistant's card helpers (`window.loadCardHelpers()`), which make its own cards
// (`createCardElement`) and header and footer elements (`createHeaderFooterElement`). The frontend
// defines them for its dashboards; they are not a documented promise to custom cards.
import type { Hass } from "../types";
import { fellBack } from "./status";

export const NAME = "Card helpers";

export interface Made extends HTMLElement {
  hass?: Hass;
  setConfig?(config: Record<string, unknown>): void;
}
interface CardHelpers {
  createCardElement?(config: Record<string, unknown>): Made;
  createHeaderFooterElement?(config: Record<string, unknown>): Made;
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

/** How long to wait for them, in ms: outside a dashboard its code may still be on its way. */
const PATIENCE = 5000;

async function helpers(): Promise<CardHelpers | undefined> {
  const until = Date.now() + PATIENCE;
  while (!window.loadCardHelpers && Date.now() < until)
    await new Promise((resolve) => setTimeout(resolve, 50));
  try {
    return await window.loadCardHelpers?.();
  } catch {
    return undefined;
  }
}

/** One of Home Assistant's cards, or undefined (said once) where it cannot be made. */
export async function createCard(config: Record<string, unknown>): Promise<Made | undefined> {
  const made = await helpers();
  if (typeof made?.createCardElement !== "function") {
    fellBack(NAME, "Home Assistant's cards cannot be made in this version (createCardElement)");
    return undefined;
  }
  return made.createCardElement(config);
}

/** One of Home Assistant's header and footer elements, such as its graph, or undefined. */
export async function createHeaderFooter(
  config: Record<string, unknown>,
): Promise<Made | undefined> {
  const made = await helpers();
  if (typeof made?.createHeaderFooterElement !== "function") {
    fellBack(
      NAME,
      "Home Assistant's graph cannot be made in this version (createHeaderFooterElement)",
    );
    return undefined;
  }
  return made.createHeaderFooterElement(config);
}

export const adapter = {
  name: NAME,
  relies: [
    "window.loadCardHelpers()",
    "createCardElement",
    "createHeaderFooterElement",
    "ll-rebuild, from a card that loads later",
  ],
  used: "Home Assistant cards inside ours, pictures, the graph",
  fallback: "a message in place of the card; no graph",
  async check(): Promise<string | undefined> {
    if (typeof window.loadCardHelpers !== "function") return "window.loadCardHelpers is missing";
    const made = await helpers();
    if (typeof made?.createCardElement !== "function") return "createCardElement is missing";
    if (typeof made.createHeaderFooterElement !== "function")
      return "createHeaderFooterElement is missing";
    return undefined;
  },
};
