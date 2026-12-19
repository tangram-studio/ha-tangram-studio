import { appHass } from "../ha/adapters/app-root";
import type { Hass } from "../ha/types";
import { registry, type Snapshot } from "../tangram/registry-client";
import { ownOfLevel } from "../schema/tangram";

// Each of the user's card-level tangrams in Home Assistant's card picker, and each section-level
// one in its "Automatic section" dialog, under its own name; the standard tangrams share the plain
// Tangram entries, whose editor picks one. Both make a pick from the entry's `getStubConfig`, whose
// own type wins (measured in 2026.11's and 2026.12's frontend): these elements are only entries, and
// a pick is a plain `custom:tangram-card`, or a section whose strategy is `custom:tangram`.

const PREFIX = "tangram-pick-";

class CardEntry extends HTMLElement {
  static tangram = "";

  static async getStubConfig(hass: Hass): Promise<Record<string, unknown>> {
    const { tangrams } = await registry.ready(hass);
    const { cardStub } = await import("../studio/draft");
    return cardStub(tangrams, Object.keys(hass.states), this.tangram);
  }
}

class SectionEntry extends HTMLElement {
  static tangram = "";

  static async getStubConfig(hass: Hass): Promise<Record<string, unknown>> {
    const { tangrams } = await registry.ready(hass);
    const { sectionStub } = await import("../studio/draft");
    return sectionStub(tangrams, Object.keys(hass.states), this.tangram);
  }
}

function define(element: string, base: typeof CardEntry, id: string): void {
  if (!customElements.get(element))
    customElements.define(
      element,
      class extends base {
        static override tangram = id;
      },
    );
}

/** Changed in place: other cards' code may hold these lists. */
function replace(list: Record<string, unknown>[], entries: Record<string, unknown>[]): void {
  for (let at = list.length - 1; at >= 0; at--)
    if (String(list[at]!.type).startsWith(PREFIX)) list.splice(at, 1);
  list.push(...entries);
}

function offer(snapshot: Snapshot): void {
  const name = (id: string) => `Tangram: ${id}`;
  const cards = ownOfLevel(snapshot.tangrams, "card").map(({ id, definition }) => {
    define(PREFIX + id, CardEntry, id);
    return {
      type: PREFIX + id,
      name: name(id),
      description: definition.description ?? "",
      preview: true,
    };
  });
  const sections = ownOfLevel(snapshot.tangrams, "section").map(({ id, definition }) => {
    define(`ll-strategy-section-${PREFIX}${id}`, SectionEntry, id);
    return {
      type: PREFIX + id,
      strategyType: "section",
      name: name(id),
      description: definition.description ?? "",
    };
  });
  replace((window.customCards ??= []), cards);
  replace((window.customStrategies ??= []), sections);
}

/** Starts when Home Assistant's page has its `hass`: this module loads before it does. */
export function offerTangrams(tries = 0): void {
  const hass = appHass();
  if (hass?.connection) registry.subscribe(hass, offer);
  else if (tries < 120) setTimeout(() => offerTangrams(tries + 1), 1000);
}
