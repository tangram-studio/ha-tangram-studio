// Adapter: the states Home Assistant's own pickers read. Its entity picker takes them from a Lit
// context named "states" (the `context-request` protocol of @lit/context), which the page's root
// provides (home-assistant-main), and not from the `hass` it is given. The Studio answers that request inside its own
// forms with the made-up states over the real ones, so a picker knows an entity only a variant has.
// What it relies on: the context's name, and that the picker asks for it with a `context-request`
// event that bubbles out of its shadow root, with `context`, `callback` and `subscribe`.
import type { Hass } from "../types";
import { fellBack } from "./status";

export const NAME = "States context";
const CONTEXT = "states";

type States = Hass["states"];
type Callback = (value: States, unsubscribe?: () => void) => void;
interface ContextRequest extends Event {
  context?: unknown;
  subscribe?: boolean;
  callback?: Callback;
}

/**
 * Answers the states context for what is inside `host` with `read()`; `update()` sends the latest
 * to every subscriber. Returns undefined, and the pickers read the page's states, where it cannot.
 */
export function provideStates(
  host: HTMLElement,
  read: () => States,
): { update(): void; dispose(): void } {
  // Each with the unsubscribe it was first given: a consumer that is handed another one calls the
  // old, and would be dropped after the first update.
  const subscribers = new Map<Callback, () => void>();
  const listen = (event: Event) => {
    const request = event as ContextRequest;
    if (request.context !== CONTEXT || typeof request.callback !== "function") return;
    event.stopPropagation();
    const callback = request.callback;
    const unsubscribe = subscribers.get(callback) ?? (() => void subscribers.delete(callback));
    if (request.subscribe) subscribers.set(callback, unsubscribe);
    callback(read(), unsubscribe);
  };
  host.addEventListener("context-request", listen);
  return {
    update() {
      const value = read();
      for (const [callback, unsubscribe] of [...subscribers]) callback(value, unsubscribe);
    },
    dispose() {
      host.removeEventListener("context-request", listen);
      subscribers.clear();
    },
  };
}

export const adapter = {
  name: NAME,
  relies: [`the "${CONTEXT}" context, asked for with context-request by ha-entity-picker`],
  used: "the entity pickers of the Studio's Try it with, for entities that are only made up",
  fallback: "the picker shows an entity that is only made up as unknown",
  check(): string | undefined {
    // Provided by home-assistant-main, inside the home-assistant element.
    const root = document
      .querySelector("home-assistant")
      ?.shadowRoot?.querySelector("home-assistant-main");
    if (!root) return "no home-assistant-main element";
    let answered = false;
    const request = Object.assign(new Event("context-request", { bubbles: true, composed: true }), {
      context: CONTEXT,
      subscribe: false,
      callback: (value: unknown) => (answered = typeof value === "object" && value !== null),
    });
    root.dispatchEvent(request);
    if (answered) return undefined;
    fellBack(NAME, `Home Assistant does not answer the "${CONTEXT}" context`);
    return `Home Assistant does not answer the "${CONTEXT}" context`;
  },
};
