import type { Action } from "../schema/components";

export type Gesture = "tap" | "hold" | "double_tap";
export interface ActionHost {
  entity?: string | undefined;
  /** An enabled menu: tapping opens it, unless a tap action says otherwise. */
  menu?: { enabled?: boolean | undefined } | undefined;
  tap_action?: Action | undefined;
  hold_action?: Action | undefined;
  double_tap_action?: Action | undefined;
}

// The single place that depends on Home Assistant's `hass-action` event. The frontend handles it
// and Mushroom relies on it, but it is not a documented promise to custom cards.
export function runAction(element: HTMLElement, host: ActionHost, gesture: Gesture): void {
  const action = host[`${gesture}_action`];
  if (action?.action === "menu") {
    element.dispatchEvent(new CustomEvent("tgs-menu"));
    return;
  }
  // Opened by the pop-up module, which listens for it on the window (`components/popup.ts`).
  if (action?.action === "popup") {
    element.dispatchEvent(
      new CustomEvent("tgs-popup-open", { bubbles: true, composed: true, detail: action }),
    );
    return;
  }
  // An action may name another entity to act on; Home Assistant itself allows that for more-info only.
  const entity = typeof action?.entity === "string" ? action.entity : host.entity;
  element.dispatchEvent(
    new CustomEvent("hass-action", {
      bubbles: true,
      composed: true,
      detail: { config: { ...host, entity }, action: gesture },
    }),
  );
}

/** What actually happens on tap when nothing is configured, filled in explicitly. */
export function withDefaults(host: ActionHost): ActionHost {
  const none: Action = { action: "none" };
  const fallback: Action = host.entity ? { action: "more-info" } : none;
  return {
    entity: host.entity,
    tap_action:
      host.tap_action ?? (host.menu && host.menu.enabled !== false ? { action: "menu" } : fallback),
    hold_action: host.hold_action ?? fallback,
    double_tap_action: host.double_tap_action ?? none,
  };
}

export const doesSomething = (action: Action | undefined): boolean =>
  action !== undefined && action.action !== "none";
