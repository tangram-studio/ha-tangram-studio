import { actionWords } from "../ha/action-words";
import { isNode, type Node } from "../schema/check";
import type { Action } from "../schema/components";
import { repeatWords } from "./filter-model";
import { labelFor } from "./forms";

// Home Assistant's action picker knows its own actions and shows any other as YAML. Those of this
// library are said in words here, with a way to pick another in their place.

const target = (action: Node): Node => (isNode(action.target) ? action.target : {});

/** Whether an action is one that Home Assistant's picker has no form for. */
export const isOwnAction = (value: unknown): value is Action =>
  isNode(value) &&
  (["popup", "run", "menu"].includes(String(value.action)) || isNode(target(value).filter));

/** What it does: "Opens a pop-up: Room". */
export function ownActionWords(action: Action): string {
  switch (action.action) {
    case "popup": {
      const what = action.tangram ?? action.popup;
      return typeof what === "string"
        ? `Opens a pop-up: ${labelFor(what.replace(/^#/, "").replace(/^std_/, "")).toLowerCase()}`
        : "Opens a pop-up";
    }
    case "run":
      return "Runs it";
    case "menu":
      return "Opens its menu";
    default:
      return `${actionWords(action)}: ${repeatWords({ filter: target(action).filter })}`;
  }
}
