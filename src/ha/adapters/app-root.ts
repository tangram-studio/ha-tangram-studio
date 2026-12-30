// Adapter: the page Home Assistant's frontend makes. Its `home-assistant` element listens for what
// cards ask (`hass-action`, `hass-more-info`; measured in 2026.11's app.js), so what we put up
// outside a card (a pop-up, the nav bar) goes inside its shadow root. Its `hass` is the one
// to use outside a card, its `location-changed` event tells it the address changed, its
// `hass-notification` event shows a notice at the bottom (with a button, kept until dismissed when
// `duration` is -1; measured in 2026.11's app.js), and a view of a dashboard is a `hui-view`.
import type { Hass } from "../types";
import { defined, fellBack } from "./status";

export const NAME = "Home Assistant's page";

type App = HTMLElement & { hass?: Hass };
const app = (): App | null => document.querySelector<App>("home-assistant");

/**
 * Waits for Home Assistant's app, which first replaces the page's element registry with one of its
 * own. An element defined before that cannot be made any more once another that shares its base class
 * is defined after it. Home Assistant 2026.10 loads modules like ours beside its app, in no order;
 * later releases load them after it.
 */
export const pageReady = (): Promise<boolean> => defined("home-assistant", 10000);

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

/**
 * Shows a notice with a button at the bottom of the page for `duration` ms, or until it is pressed
 * or dismissed.
 * Where Home Assistant's page is missing, the notice goes to the console.
 */
export function notify(
  id: string,
  message: string,
  button: string,
  action: () => void,
  duration = -1,
): void {
  const found = app();
  if (!found) {
    fellBack(NAME, "no home-assistant element; notices go to the console");
    console.warn(`Tangram Studio: ${message}`);
    return;
  }
  found.dispatchEvent(
    new CustomEvent("hass-notification", {
      detail: { id, message, duration, dismissable: true, action: { text: button, action } },
      bubbles: true,
      composed: true,
    }),
  );
}

/** Whether an element is a view of a dashboard. */
export const isView = (element: Element): boolean => element.localName === "hui-view";

/** The dialog of Home Assistant's that an element is in, through the shadow roots between. */
function dialogOf(element: Element): (Element & { requestUpdate?: () => void }) | undefined {
  let at: Element | undefined = element;
  while (at && at.localName !== "hui-dialog-edit-card") {
    const root: Node = at.getRootNode();
    at = at.parentElement ?? (root instanceof ShadowRoot ? root.host : undefined);
  }
  return at;
}

/**
 * Gives a card its name in the title of Home Assistant's card dialog while its editor is open. The
 * dialog looks the name up in `customCards`, which is also what the card picker lists; so it is there
 * only for as long as the picker is not. Returns what takes it away again.
 */
export function nameCard(editor: Element, type: string, name: string): () => void {
  const cards = (window.customCards ??= []);
  const entry = { type, name };
  cards.push(entry);
  dialogOf(editor)?.requestUpdate?.();
  return () => {
    const at = cards.indexOf(entry);
    if (at >= 0) cards.splice(at, 1);
  };
}

/** Whether an element is a preview in the card picker, which does not say so to the card. */
export const inPicker = (element: Element): boolean =>
  (element.getRootNode() as Partial<ShadowRoot>).host?.localName === "hui-card-picker";

export const adapter = {
  name: NAME,
  relies: [
    "the home-assistant element, its shadow root and hass, and that it is defined after the page's element registry is replaced",
    "location-changed",
    "hass-notification",
    "hui-view",
    "hui-card-picker",
    "hui-dialog-edit-card, whose title has the card's name in customCards",
  ],
  used: "pop-ups and the nav bar, navigation, the nav bar's width, the notices after an update and a change of theme, the name of a part in the title of its card's dialog",
  fallback:
    "pop-ups in the page's body, where actions from their cards may not be heard; notices in the console",
  check(): string | undefined {
    const found = app();
    if (!found) return "no home-assistant element";
    if (!found.shadowRoot) return "the home-assistant element has no shadow root";
    if (!found.hass?.states) return "the home-assistant element has no hass";
    return undefined;
  },
};
