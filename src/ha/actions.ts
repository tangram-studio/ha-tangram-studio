import { fireAction } from "./adapters/actions";
import { asksCode, lockService, withCode } from "../components/alarm-code";
import type { Action } from "../schema/components";
import type { Node } from "../schema/check";
import type { Hass } from "./types";

export type Gesture = "tap" | "hold" | "double_tap";
export interface ActionHost {
  entity?: string | undefined;
  /** An enabled menu: tapping opens it, unless a tap action says otherwise. */
  menu?: { enabled?: boolean | undefined } | undefined;
  tap_action?: Action | undefined;
  hold_action?: Action | undefined;
  double_tap_action?: Action | undefined;
  /** Ask for a lock's code before the press that needs it. */
  ask_code?: boolean | undefined;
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
  const call = codedCall(element, host, action);
  if (action && call) {
    void withCode(element, call.hass, call.entity, call.service).then((code) => {
      if (!code) return;
      const data = { ...call.data, ...code };
      const made = {
        ...(action.confirmation !== undefined && { confirmation: action.confirmation }),
        action: "perform-action",
        perform_action: `${call.domain}.${call.service}`,
        target: { entity_id: call.entity },
        data,
      };
      fireAction(element, { ...host, [`${gesture}_action`]: made }, gesture);
    });
    return;
  }
  // An action may name another entity to act on; Home Assistant itself allows that for more-info only.
  const entity = typeof action?.entity === "string" ? action.entity : host.entity;
  fireAction(element, { ...host, entity }, gesture);
}

/**
 * An action that arms or disarms one alarm panel which wants a code, given without one; or, where
 * the part says `ask_code`, one that locks, unlocks or opens one lock.
 */
function codedCall(element: HTMLElement, host: ActionHost, action: Action | undefined) {
  const hass = (element as { hass?: Hass }).hass;
  if (!hass || !action) return undefined;
  if (action.action === "toggle") {
    const entity = typeof action.entity === "string" ? action.entity : host.entity;
    const service = lockService(entity && hass.states[entity]);
    return host.ask_code && entity && service && asksCode(hass, entity, service)
      ? { hass, entity, domain: "lock", service, data: {} as Node }
      : undefined;
  }
  if (action.action !== "perform-action" && action.action !== "call-service") return undefined;
  const [domain, service] = String(action.perform_action ?? action.service ?? "").split(".");
  const data = { ...(action.service_data as object), ...(action.data as object) } as Node;
  if (!(domain === "alarm_control_panel" || (domain === "lock" && host.ask_code))) return undefined;
  if (!service || data.code !== undefined) return undefined;
  const { entity_id: named, ...rest } = data;
  const entity = [(action.target as Node | undefined)?.entity_id ?? named].flat();
  const [only] = entity;
  return entity.length === 1 && typeof only === "string" && asksCode(hass, only, service)
    ? { hass, entity: only, domain, service, data: rest }
    : undefined;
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
    ...(host.ask_code && { ask_code: true }),
  };
}

export const doesSomething = (action: Action | undefined): boolean =>
  action !== undefined && action.action !== "none";
