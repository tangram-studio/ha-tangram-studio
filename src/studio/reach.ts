import { isNode, type Node } from "../schema/check";

// What a tangram someone else made would do here besides showing entities: told before it is
// imported, and before anything that loads or reads more than states is drawn in its preview.

export interface Reach {
  /** Actions it calls by name, such as `light.turn_on`. */
  actions: string[];
  /** Addresses elsewhere that it loads a picture from, or opens. */
  addresses: string[];
  /** Its templates, which can read any entity. */
  templates: string[];
  /** Cards that are not Tangram Studio's, by their type. */
  cards: string[];
}

const CALLS = new Set(["perform_action", "service", "action"]);
const CALL = /^[a-z0-9_]+\.[a-z0-9_]+$/;
/** An address with a server in it, wherever it stands in a text, or one that runs a script. */
const ADDRESS =
  /(?:\b(?:https?|wss?|ftp):)?\/\/(?!\s)[^\s"'()<>\\]*[^\s"'()<>\\.,;]|\bjavascript:[^\s]*/gi;

export function reachOf(definition: unknown): Reach {
  const actions = new Set<string>();
  const addresses = new Set<string>();
  const templates = new Set<string>();
  const cards = new Set<string>();
  const visit = (value: unknown, key?: string): void => {
    if (typeof value === "string") {
      if (key !== undefined && CALLS.has(key) && CALL.test(value)) actions.add(value);
      if (/\{[{%]/.test(value)) templates.add(value.trim());
      // A picture written into the text comes from nowhere else; its `xmlns` is only a name.
      if (!/^\s*data:/i.test(value))
        for (const [one] of value.matchAll(ADDRESS)) addresses.add(one);
    } else if (Array.isArray(value)) value.forEach((item) => visit(item, key));
    else if (isNode(value)) {
      if (value.type === "ha_card") card(value.card);
      for (const [name, child] of Object.entries(value)) visit(child, name);
      // An action whose name is a parameter is whichever is given, or the parameter's default.
      if (isNode(value.perform_action)) actions.add("one it is given");
    }
  };
  /** A card, and the cards inside it. */
  const card = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(card);
    if (!isNode(value)) return;
    if (typeof value.type === "string") cards.add(value.type);
    for (const key of ["card", "cards", "elements"]) card((value as Node)[key]);
  };
  visit(definition);
  return {
    actions: [...actions].sort(),
    addresses: [...addresses].sort(),
    templates: [...templates],
    cards: [...cards].sort(),
  };
}
