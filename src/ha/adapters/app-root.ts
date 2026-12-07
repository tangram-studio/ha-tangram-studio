// Adapter: the page Home Assistant's frontend makes. Its `home-assistant` element listens for what
// cards ask (`hass-action`, `hass-more-info`; measured in 2026.11's app.js), so what we put up
// outside a card (a pop-up, the footer's bar) goes inside its shadow root. Its `hass` is the one
// to use outside a card, its `location-changed` event tells it the address changed, and a view of
// a dashboard is a `hui-view`.
import type { Hass } from "../types";
import { fellBack } from "./status";

export const NAME = "Home Assistant's page";

type App = HTMLElement & { hass?: Hass };
const app = (): App | null => document.querySelector<App>("home-assistant");

/** Where something put up over the page goes: inside Home Assistant's page, or else the body. */
export function appRoot(): ParentNode {
  const root = app()?.shadowRoot;
  if (!root && customElements.get("home-assistant"))
    fellBack(NAME, "the home-assistant element has no shadow root; pop-ups go in the body");
  return root ?? document.body;
}

/** Whether a node is that place. */
export const isAppRoot = (node: ParentNode): boolean =>
  node === document.body || node === app()?.shadowRoot;

/** Home Assistant's own `hass`, for what is not inside a card. */
export const appHass = (): Hass | undefined => app()?.hass;

/** Tells Home Assistant that the address changed, as its own navigation does. */
export function announceLocation(replace: boolean): void {
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace } }));
}

/** Whether an element is a view of a dashboard. */
export const isView = (element: Element): boolean => element.localName === "hui-view";

export const adapter = {
  name: NAME,
  relies: ["the home-assistant element, its shadow root and hass", "location-changed", "hui-view"],
  used: "pop-ups and the footer's bar, navigation, the footer's width",
  fallback: "pop-ups in the page's body, where actions from their cards may not be heard",
  check(): string | undefined {
    const found = app();
    if (!found) return "no home-assistant element";
    if (!found.shadowRoot) return "the home-assistant element has no shadow root";
    if (!found.hass?.states) return "the home-assistant element has no hass";
    return undefined;
  },
};
