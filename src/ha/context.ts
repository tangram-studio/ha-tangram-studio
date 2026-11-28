import type { Hass } from "./types";

// Home Assistant's newer elements, such as its card features, do not read the `hass` they are
// given: they ask for parts of it with the Lit context protocol, a `context-request` event that
// the dashboard's root answers. Answering here instead, from the hass this part was given, keeps
// them showing what everything else on the card shows: in the Studio, the made-up states, with
// presses played on the mock rather than sent to the device. The names and the shape of the API
// are Home Assistant's own (frontend 2026.11, `src/data/context.ts`).

type Callback = (value: unknown, unsubscribe?: () => void) => void;

interface ContextRequest extends Event {
  context: unknown;
  callback: Callback;
  subscribe?: boolean;
}

type Provided = "states" | "hassApi";
const PROVIDED = new Set<unknown>(["states", "hassApi"] satisfies Provided[]);
const API = ["callService", "callApi", "callApiRaw", "callWS", "sendWS", "fetchWithAuth"] as const;

export class HassContexts {
  private readonly listeners = new Map<Callback, { context: Provided; unsubscribe: () => void }>();
  private last: Record<Provided, unknown> = { states: undefined, hassApi: undefined };

  constructor(
    host: EventTarget,
    private readonly hass: () => Hass | undefined,
  ) {
    host.addEventListener("context-request", (event) => this.request(event as ContextRequest));
  }

  private value(context: Provided): unknown {
    const hass = this.hass();
    if (!hass) return undefined;
    if (context === "states") return hass.states;
    const source = hass as unknown as Record<string, unknown>;
    const last = this.last.hassApi as Record<string, unknown> | undefined;
    // The same object while nothing in it changed, as Home Assistant does, so nothing redraws.
    if (last && API.every((key) => last[key] === source[key])) return last;
    return Object.fromEntries(API.map((key) => [key, source[key]]));
  }

  private request(event: ContextRequest): void {
    if (!PROVIDED.has(event.context) || !this.hass()) return;
    event.stopPropagation();
    const context = event.context as Provided;
    const value = this.value(context);
    this.last[context] = value;
    if (!event.subscribe) {
      event.callback(value);
      return;
    }
    let entry = this.listeners.get(event.callback);
    if (!entry) {
      const callback = event.callback;
      entry = { context, unsubscribe: () => this.listeners.delete(callback) };
      this.listeners.set(callback, entry);
    }
    event.callback(value, entry.unsubscribe);
  }

  /** Hands the subscribers what changed. Call it after each new hass. */
  update(): void {
    for (const context of ["states", "hassApi"] as const) {
      const value = this.value(context);
      if (value === this.last[context]) continue;
      this.last[context] = value;
      for (const [callback, entry] of this.listeners) {
        if (entry.context === context) callback(value, entry.unsubscribe);
      }
    }
  }
}
