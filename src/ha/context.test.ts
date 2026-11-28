import { describe, expect, it, vi } from "vitest";
import { HassContexts } from "./context";
import type { Hass } from "./types";

class Request extends Event {
  constructor(
    readonly context: unknown,
    readonly callback: (value: unknown, unsubscribe?: () => void) => void,
    readonly subscribe = false,
  ) {
    super("context-request", { bubbles: true, composed: true });
  }
}

const make = (states: Record<string, unknown>, callService = vi.fn()) =>
  ({ states, callService, callWS: vi.fn() }) as unknown as Hass;

describe("HassContexts", () => {
  it("answers states and the API from the hass it was given, and nothing else", () => {
    const host = new EventTarget();
    const hass = make({ "light.a": { state: "on" } });
    new HassContexts(host, () => hass);
    const got: unknown[] = [];
    host.dispatchEvent(new Request("states", (v) => got.push(v)));
    host.dispatchEvent(new Request("hassApi", (v) => got.push(v)));
    host.dispatchEvent(new Request("locale", (v) => got.push(v)));
    expect(got[0]).toBe(hass.states);
    expect((got[1] as Record<string, unknown>).callService).toBe(hass.callService);
    expect(got).toHaveLength(2);
  });

  it("tells subscribers about new states, and stops once they unsubscribe", () => {
    const host = new EventTarget();
    let hass = make({ "light.a": { state: "on" } });
    const contexts = new HassContexts(host, () => hass);
    const seen: unknown[] = [];
    let unsubscribe: (() => void) | undefined;
    host.dispatchEvent(
      new Request(
        "states",
        (v, u) => {
          seen.push(v);
          unsubscribe = u;
        },
        true,
      ),
    );
    const api = vi.fn();
    host.dispatchEvent(new Request("hassApi", api, true));
    hass = { ...hass, states: { "light.a": { state: "off" } } } as unknown as Hass;
    contexts.update();
    expect(seen).toHaveLength(2);
    expect(seen[1]).toBe(hass.states);
    // The API did not change, so it is not handed out again.
    expect(api).toHaveBeenCalledTimes(1);
    unsubscribe!();
    hass = { ...hass, states: {} } as unknown as Hass;
    contexts.update();
    expect(seen).toHaveLength(2);
  });

  it("hands a new API when a call changes, as the Studio's mock does", () => {
    const host = new EventTarget();
    let hass = make({});
    const contexts = new HassContexts(host, () => hass);
    const api: Record<string, unknown>[] = [];
    host.dispatchEvent(new Request("hassApi", (v) => api.push(v as Record<string, unknown>), true));
    const mocked = vi.fn();
    hass = { ...hass, callService: mocked } as unknown as Hass;
    contexts.update();
    expect(api).toHaveLength(2);
    expect(api[1]!.callService).toBe(mocked);
  });

  it("lets a request pass when there is no hass yet", () => {
    const host = new EventTarget();
    new HassContexts(host, () => undefined);
    const callback = vi.fn();
    const request = new Request("states", callback);
    host.dispatchEvent(request);
    expect(callback).not.toHaveBeenCalled();
  });
});
