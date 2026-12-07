// Adapter: the events Home Assistant's frontend listens for from cards. `hass-action` runs a tap,
// hold or double tap as its own cards do (Mushroom relies on it too); `haptic` asks for a
// vibration in its app; `ll-custom` is what its `fire-dom-event` action sends. None is a documented
// promise to custom cards, and none can be checked without acting.

export const NAME = "Actions";

/** Runs an action of a card's, as Home Assistant's own cards ask for one. */
export function fireAction(element: HTMLElement, config: object, gesture: string): void {
  element.dispatchEvent(
    new CustomEvent("hass-action", {
      bubbles: true,
      composed: true,
      detail: { config, action: gesture },
    }),
  );
}

/** Asks Home Assistant's app for a short vibration. */
export function haptic(element: HTMLElement, type: string): void {
  element.dispatchEvent(new CustomEvent("haptic", { bubbles: true, composed: true, detail: type }));
}

/** Listens for what a `fire-dom-event` action sends. */
export function onDomEvent(listener: (event: CustomEvent) => void): void {
  window.addEventListener("ll-custom", (event) => listener(event as CustomEvent));
}

export const adapter = {
  name: NAME,
  relies: ["hass-action", "haptic", "ll-custom (fire-dom-event)"],
  used: "every tap, hold and double tap; vibration in the app; pop-ups opened by other cards",
  fallback: "none: if Home Assistant stops listening, actions do nothing",
  check(): string | undefined {
    // Sending one would run an action; that they still work shows on every card.
    return undefined;
  },
  checkable: false,
};
