// Adapter: Home Assistant's own editors for what a card holds: its
// features (`hui-card-features-editor`), and a card inside it (`hui-card-picker`, `hui-card-element-editor`).
// None of them is part of what Home Assistant promises custom cards: they come with the editors of
// its own cards, which are, and are loaded by asking for those. Where one is missing, this
// library's own editor is used.
import { appHass } from "./app-root";
import { createCard } from "./card-helpers";
import { defined, fellBack } from "./status";

export const NAME = "Home Assistant's editors";

/** Each editor, and the card of Home Assistant's whose editor brings it. */
const BROUGHT_BY: Record<string, object> = {
  // The list of every card, and the editor of any one, inside a card that holds another.
  "hui-card-picker": {
    type: "conditional",
    conditions: [],
    card: { type: "markdown", content: "" },
  },
  "hui-card-element-editor": {
    type: "conditional",
    conditions: [],
    card: { type: "markdown", content: "" },
  },
  "hui-card-features-editor": { type: "tile", entity: "sun.sun" },
};

export type HaEditor = keyof typeof BROUGHT_BY;

const worded = new Set<string>();
/**
 * The words of Home Assistant's own forms, which only the pages that have them load otherwise:
 * `lovelace` for its actions and card editors, `config` for an automation's condition.
 */
export function loadWords(hass: unknown, fragment: "lovelace" | "config"): void {
  const load = (hass as { loadFragmentTranslation?: (fragment: string) => Promise<unknown> })
    ?.loadFragmentTranslation;
  if (worded.has(fragment) || typeof load !== "function") return;
  worded.add(fragment);
  void load.call(hass, fragment).catch(() => undefined);
}

const loading = new Map<string, Promise<boolean>>();

/**
 * Whether Home Assistant's editor `tag` can be used, loading it the first time, with the words its
 * dashboards use (which only a dashboard has loaded otherwise).
 */
export function loadHaEditor(hass: unknown, tag: HaEditor): Promise<boolean> {
  loadWords(hass, "lovelace");
  let loaded = loading.get(tag);
  if (!loaded) {
    loaded = (async () => {
      if (customElements.get(tag)) return true;
      try {
        const card = await createCard(BROUGHT_BY[tag] as Record<string, unknown>);
        if (!card) return false;
        await customElements.whenDefined(card.localName);
        const made = customElements.get(card.localName) as { getConfigElement?: () => unknown };
        await made.getConfigElement?.();
      } catch {
        // Said below.
      }
      const ok = await defined(tag);
      if (!ok)
        fellBack(NAME, `${tag} cannot be loaded in this version; this library's own is used`);
      return ok;
    })();
    loading.set(tag, loaded);
  }
  return loaded;
}

export const adapter = {
  name: NAME,
  relies: [
    ...Object.keys(BROUGHT_BY),
    "the editors of Home Assistant's conditional and tile cards, which load them",
    "hass.loadFragmentTranslation",
  ],
  used: "card features and a card inside another, in the Studio and the card editor",
  fallback: "this library's own editors",
  async check(): Promise<string | undefined> {
    const missing: string[] = [];
    for (const tag of Object.keys(BROUGHT_BY) as HaEditor[]) {
      if (!(await loadHaEditor(appHass(), tag))) missing.push(tag);
    }
    return missing.length ? `${missing.join(", ")} could not be loaded` : undefined;
  },
};
