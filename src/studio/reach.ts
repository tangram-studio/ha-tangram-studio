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

const CALLS = new Set(["service", "action"]);
/** Home Assistant takes capitals in one too. */
const CALL = /^\s*\w+\.\w+\s*$/;
/**
 * An address with a server in it, wherever it stands in a text, or one that runs a script. A browser
 * takes `https:/a.example`, `/\a.example` and `\\a.example` for one as well.
 */
const ADDRESS =
  /(?:\b(?:https?|wss?|ftp):[\\/]*|\/[\\/]+|(?<=^\s*|url\(\s*["']?)\\[\\/]+)(?!\s)[^\s"'()<>\\]*[^\s"'()<>\\.,;]|\bjavascript:[^\s]*/gi;
/** As a browser reads it: without line ends and tabs, and with what CSS wrote as `\68`. */
const asRead = (text: string): string[] => {
  const joined = text.replace(/[\t\n\r]/g, "");
  const css = text.replace(/\\([0-9a-f]{1,6})\s?|\\([^\n])/gi, (_, code?: string, one?: string) =>
    code === undefined ? one! : String.fromCodePoint(Math.min(parseInt(code, 16), 0x10ffff)),
  );
  // Joining lines can make an address of two words, so only one that starts the text or a value.
  const starts = /^\s*(?:[a-z]+:|[\\/])/i.test(joined) ? [joined] : [];
  return [text, ...starts, ...(css === text ? [] : [css])];
};

export function reachOf(definition: unknown): Reach {
  const actions = new Set<string>();
  const addresses = new Set<string>();
  const templates = new Set<string>();
  const cards = new Set<string>();
  const visit = (value: unknown, key?: string): void => {
    if (typeof value === "string") {
      if (key === "perform_action" ? value : key && CALLS.has(key) && CALL.test(value))
        actions.add(value.trim());
      if (/\{[{%]/.test(value)) templates.add(value.trim());
      // A picture written into the text comes from nowhere else; its `xmlns` is only a name.
      if (!/^\s*data:/i.test(value))
        for (const text of asRead(value))
          for (const [one] of text.matchAll(ADDRESS)) addresses.add(one);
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
