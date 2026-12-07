import { fireAction } from "./adapters/actions";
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

// Home Assistant runs the action itself, through its `hass-action` event (./adapters/actions).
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
  // A command's panel, such as a media player's volume, opened by the card it is on.
  if (action?.action === "tangram-panel") {
    element.dispatchEvent(
      new CustomEvent("tgs-panel", { bubbles: true, composed: true, detail: action.panel }),
    );
    return;
  }
  // An action may name another entity to act on; Home Assistant itself allows that for more-info only.
  const entity = typeof action?.entity === "string" ? action.entity : host.entity;
  fireAction(element, { ...host, entity }, gesture);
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
