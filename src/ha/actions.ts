import type { Action } from "../schema/components";

export type Gesture = "tap" | "hold" | "double_tap";
export interface ActionHost {
  entity?: string | undefined;
  tap_action?: Action | undefined;
  hold_action?: Action | undefined;
  double_tap_action?: Action | undefined;
}

// The single place that depends on Home Assistant's `hass-action` event. The frontend handles it
// and Mushroom relies on it, but it is not a documented promise to custom cards.
export function runAction(element: HTMLElement, host: ActionHost, gesture: Gesture): void {
  element.dispatchEvent(
    new CustomEvent("hass-action", {
      bubbles: true,
      composed: true,
      detail: { config: host, action: gesture },
    }),
  );
}

/** What actually happens on tap when nothing is configured, filled in explicitly. */
export function withDefaults(host: ActionHost): ActionHost {
  const none: Action = { action: "none" };
  const fallback: Action = host.entity ? { action: "more-info" } : none;
  return {
    entity: host.entity,
    tap_action: host.tap_action ?? fallback,
    hold_action: host.hold_action ?? fallback,
    double_tap_action: host.double_tap_action ?? none,
  };
}

export const doesSomething = (action: Action | undefined): boolean =>
  action !== undefined && action.action !== "none";
