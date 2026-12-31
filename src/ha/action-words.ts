import type { Action } from "../schema/components";
import type { Hass } from "./types";
import { said } from "./said";
import { doesSomething, withDefaults, type ActionHost, type Gesture } from "./actions";

// What a part's actions do, in words: for the list of them that Shift+F10 or the Menu key opens,
// and for what a screen reader is told about the part beyond its name.

type Speaker = Pick<Hass, "localize" | "locale">;

export const GESTURE_WORDS: Record<Gesture, string> = {
  tap: "Tap",
  hold: "Hold",
  double_tap: "Double tap",
};

export const inWords = (id: string): string => id.replaceAll("_", " ");
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** A service in plain words: "Turn off lights", "Open cover", "Run all off" for a script. */
function serviceWords(called: string, one: boolean): string {
  const [domain = "", service = ""] = called.split(".");
  if (!service) return `Run ${called}`;
  if (domain === "script" && !/^(turn_on|turn_off|toggle|reload)$/.test(service))
    return `Run ${inWords(service)}`;
  const kind = one || domain === "homeassistant" || !/^(turn_|toggle)/.test(service);
  return capital(`${inWords(service)}${kind ? "" : ` ${inWords(domain)}s`}`);
}

/** What an action does, in a few words. */
export function actionWords(action: Action, hass?: Speaker): string {
  const target = (key: string): string | undefined =>
    typeof action[key] === "string" && action[key] ? String(action[key]) : undefined;
  switch (action.action) {
    case "toggle":
      return said(hass, "Toggle", "ui.card.common.toggle");
    case "more-info":
      return said(hass, "Details");
    case "navigate": {
      const path = target("navigation_path");
      return path ? said(hass, "Go to {path}").replace("{path}", path) : "Go to another view";
    }
    case "url":
      return said(hass, "Open link");
    case "perform-action":
    case "call-service": {
      const service = target("perform_action") ?? target("service");
      const aim = action.target as { entity_id?: unknown } | null | undefined;
      const ids = [aim?.entity_id ?? (action.data as typeof aim)?.entity_id ?? []].flat();
      if (!service) return "Run an action";
      const plain = serviceWords(service, !aim || ids.length === 1);
      const [domain, name] = service.split(".");
      return said(hass, plain, `component.${domain}.services.${name}.name`);
    }
    case "assist":
      return "Assist";
    case "run":
      return "Run";
    case "menu":
      return said(hass, "Options", "ui.common.menu");
    case "popup":
      return said(hass, "Open pop-up");
    case "tangram-panel":
      return target("panel") === "volume" ? said(hass, "Set the volume") : "Open";
    default:
      return said(hass, "Custom action");
  }
}

export interface ActionChoice {
  gesture: Gesture;
  label: string;
}

/** Each gesture that does something, as the list of a part's actions names it. */
export function actionChoices(host: ActionHost, hass?: Speaker): ActionChoice[] {
  const actions = withDefaults(host);
  return (["tap", "hold", "double_tap"] as const).flatMap((gesture) => {
    const action = actions[`${gesture}_action`];
    return action && doesSomething(action)
      ? [{ gesture, label: `${said(hass, GESTURE_WORDS[gesture])}: ${actionWords(action, hass)}` }]
      : [];
  });
}

/**
 * What a screen reader is told beyond the part's name, when a hold or a double tap does something:
 * those actions, and how to reach them from the keyboard. Empty when a tap is all there is.
 */
export function describeActions(host: ActionHost, hass?: Speaker): string {
  const more = actionChoices(host, hass).filter(({ gesture }) => gesture !== "tap");
  if (!more.length) return "";
  // On a phone or a tablet there is no such key: there a long press is a hold.
  const keys = globalThis.matchMedia?.("(any-pointer: fine)").matches !== false;
  return `${more.map(({ label }) => label).join(". ")}.${keys ? ` ${said(hass, "Shift+F10 lists the actions.")}` : ""}`;
}
