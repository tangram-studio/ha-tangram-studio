import type { Action } from "../schema/components";
import { doesSomething, withDefaults, type ActionHost, type Gesture } from "./actions";

// What a part's actions do, in words: for the list of them that Shift+F10 or the Menu key opens,
// and for what a screen reader is told about the part beyond its name.

export const GESTURE_WORDS: Record<Gesture, string> = {
  tap: "Tap",
  hold: "Hold",
  double_tap: "Double tap",
};

/** What an action does, in a few words. */
export function actionWords(action: Action): string {
  const target = (key: string): string | undefined =>
    typeof action[key] === "string" && action[key] ? String(action[key]) : undefined;
  switch (action.action) {
    case "toggle":
      return "Toggle";
    case "more-info":
      return "Details";
    case "navigate": {
      const path = target("navigation_path");
      return path ? `Go to ${path}` : "Go to another view";
    }
    case "url":
      return "Open link";
    case "perform-action":
    case "call-service": {
      const service = target("perform_action") ?? target("service");
      return service ? `Run ${service}` : "Run an action";
    }
    case "assist":
      return "Assist";
    case "menu":
      return "Options";
    case "popup":
      return "Open pop-up";
    case "tangram-panel":
      return target("panel") === "volume" ? "Set the volume" : "Open";
    default:
      return "Custom action";
  }
}

export interface ActionChoice {
  gesture: Gesture;
  label: string;
}

/** Each gesture that does something, as the list of a part's actions names it. */
export function actionChoices(host: ActionHost): ActionChoice[] {
  const actions = withDefaults(host);
  return (["tap", "hold", "double_tap"] as const).flatMap((gesture) => {
    const action = actions[`${gesture}_action`];
    return action && doesSomething(action)
      ? [{ gesture, label: `${GESTURE_WORDS[gesture]}: ${actionWords(action)}` }]
      : [];
  });
}

/**
 * What a screen reader is told beyond the part's name, when a hold or a double tap does something:
 * those actions, and how to reach them from the keyboard. Empty when a tap is all there is.
 */
export function describeActions(host: ActionHost): string {
  const more = actionChoices(host).filter(({ gesture }) => gesture !== "tap");
  if (!more.length) return "";
  // On a phone or a tablet there is no such key: there a long press is a hold.
  const keys = globalThis.matchMedia?.("(any-pointer: fine)").matches !== false;
  return `${more.map(({ label }) => label).join(". ")}.${keys ? " Shift+F10 lists the actions." : ""}`;
}
