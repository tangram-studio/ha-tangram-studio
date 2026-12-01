// Home Assistant's own editors for what a card holds: its conditions (`ha-card-conditions-editor`),
// its features (`hui-card-features-editor`) and its size in a section (`hui-card-layout-editor`).
// None of them is part of what Home Assistant promises custom cards: they come with the editors of
// its own cards, which are, and are loaded by asking for those. Where one is missing, this
// library's own editor is used.

/** Each editor, and the card of Home Assistant's whose editor brings it. */
const BROUGHT_BY: Record<string, object> = {
  "ha-card-conditions-editor": {
    type: "conditional",
    conditions: [],
    card: { type: "markdown", content: "" },
  },
  "hui-card-layout-editor": {
    type: "conditional",
    conditions: [],
    card: { type: "markdown", content: "" },
  },
  "hui-card-features-editor": { type: "tile", entity: "sun.sun" },
};

export type HaEditor = keyof typeof BROUGHT_BY;

const loading = new Map<string, Promise<boolean>>();

interface CardHelpers {
  createCardElement(config: object): HTMLElement;
}

/**
 * Whether Home Assistant's editor `tag` can be used, loading it the first time, with the words its
 * dashboards use (which only a dashboard has loaded otherwise).
 */
export function loadHaEditor(hass: unknown, tag: HaEditor): Promise<boolean> {
  const words = (hass as { loadFragmentTranslation?: (fragment: string) => Promise<unknown> })
    ?.loadFragmentTranslation;
  if (typeof words === "function") void words.call(hass, "lovelace").catch(() => undefined);
  let loaded = loading.get(tag);
  if (!loaded) {
    loaded = (async () => {
      if (customElements.get(tag)) return true;
      try {
        const helpers = await (
          window as unknown as { loadCardHelpers?: () => Promise<CardHelpers> }
        ).loadCardHelpers?.();
        if (!helpers) return false;
        const card = helpers.createCardElement(BROUGHT_BY[tag]!);
        await customElements.whenDefined(card.localName);
        const made = customElements.get(card.localName) as { getConfigElement?: () => unknown };
        await made.getConfigElement?.();
        await Promise.race([
          customElements.whenDefined(tag),
          new Promise((resolve) => setTimeout(resolve, 5000)),
        ]);
        return customElements.get(tag) !== undefined;
      } catch {
        return false;
      }
    })();
    loading.set(tag, loaded);
  }
  return loaded;
}
