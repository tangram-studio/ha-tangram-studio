import { fireAction } from "./adapters/actions";
import { asksCode, lockService, withCode } from "../components/alarm-code";
import type { Action } from "../schema/components";
import { isNode, type Node } from "../schema/check";
import { entitiesThatFit } from "./entity-filter";
import { said } from "./said";
import { domainOf, type Hass } from "./types";
import type { EntityFilter } from "../schema/components";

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

/** What running an entity once is called; anything else is not run but switched. */
const RUNS: Record<string, string | undefined> = {
  scene: "scene.turn_on",
  script: "script.turn_on",
  automation: "automation.trigger",
  button: "button.press",
  input_button: "input_button.press",
};

/**
 * `run` as Home Assistant's own action: a script that is running is started again as its own mode
 * says, never stopped, which `toggle` would do. Undefined for an entity that cannot be run.
 */
export function runs(action: Action, own: string | undefined): Action | undefined {
  const entity = typeof action.entity === "string" ? action.entity : own;
  const service = entity && RUNS[domainOf(entity)];
  return service
    ? {
        ...(action.confirmation !== undefined && { confirmation: action.confirmation }),
        action: "perform-action",
        perform_action: service,
        target: { entity_id: entity },
      }
    : undefined;
}

/**
 * An action on what fits a filter, as one on the entities that fit now; undefined when none does.
 * What is off already is not switched off again, and what the service is not there for is left out.
 */
export function aimed(hass: Hass, action: Action): Action | undefined {
  const { filter, ...target } = (action.target ?? {}) as Node & { filter?: EntityFilter };
  if (!filter) return action;
  const [domain, service] = String(action.perform_action ?? action.service ?? "").split(".");
  const known = (hass as { services?: Record<string, Node | undefined> }).services;
  const found = entitiesThatFit(hass, filter)
    .filter(
      ({ entity_id, state }) =>
        state !== "unavailable" &&
        !(service === "turn_off" && state === "off") &&
        (domain !== "homeassistant" ||
          !known ||
          known[domainOf(entity_id)]?.[service ?? ""] !== undefined),
    )
    .map(({ entity_id }) => entity_id);
  return found.length
    ? {
        ...action,
        target: { ...target, entity_id: [...[target.entity_id ?? []].flat(), ...found] },
      }
    : undefined;
}

/** So many names a question gives; the rest are counted. */
const NAMED = 6;

/** An action whose question says what it is about: `{names}` and `{count}` of what it acts on. */
export function asking(hass: Hass, action: Action, own: string | undefined): Action {
  const { confirmation } = action;
  const text = isNode(confirmation) ? confirmation.text : undefined;
  if (typeof text !== "string" || !/\{(names|count)\}/.test(text)) return action;
  const data = { ...(action.service_data as object), ...(action.data as object) } as Node;
  const given = (action.target as Node | undefined)?.entity_id ?? data.entity_id ?? action.entity;
  const about = [given ?? own ?? []].flat().map(String);
  const names = about.map((id) => String(hass.states[id]?.attributes.friendly_name ?? id));
  const more = names.length - NAMED;
  // One more is named, as "and 1 more" takes as much room.
  const list =
    more > 1
      ? `${names.slice(0, NAMED).join(", ")} ${said(hass, "and {count} more").replace("{count}", String(more))}`
      : names.join(", ");
  const asked = text.replace(/\{(names|count)\}/g, (_, what) =>
    what === "names" ? list : String(names.length),
  );
  return { ...action, confirmation: { ...(confirmation as Node), text: asked } };
}

// Home Assistant runs the action itself, through its `hass-action` event (./adapters/actions).
export function runAction(element: HTMLElement, host: ActionHost, gesture: Gesture): void {
  const given = host[`${gesture}_action`];
  const { hass } = element as { hass?: Hass };
  let action = given;
  if (given?.action === "run") action = runs(given, host.entity);
  else if (given?.target?.filter && hass) action = aimed(hass, given);
  // Nothing to do it to.
  if (given && !action) return;
  if (action && hass) action = asking(hass, action, host.entity);
  if (action !== given) host = { ...host, [`${gesture}_action`]: action };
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
        // A code that was typed is an answer; without one, there is still the question.
        ...(action.confirmation !== undefined &&
          code.code === undefined && { confirmation: action.confirmation }),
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
