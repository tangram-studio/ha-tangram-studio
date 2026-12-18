import { appHass } from "../ha/adapters/app-root";
import type { Hass } from "../ha/types";
import { registry, type Snapshot } from "../tangram/registry-client";
import { ofLevel } from "../schema/tangram";

// Each card-level tangram in Home Assistant's card picker, under its own name. The picker makes a
// pick `{ type, ...getStubConfig() }` (measured in 2026.11's frontend), so the stub's own type wins:
// these elements are only entries in the picker, and a pick is a plain `custom:tangram-card`.

const PREFIX = "tangram-pick-";

class PickerEntry extends HTMLElement {
  static tangram = "";

  static async getStubConfig(hass: Hass): Promise<Record<string, unknown>> {
    const { tangrams } = await registry.ready(hass);
    const { cardStub } = await import("../studio/draft");
    return cardStub(tangrams, this.tangram, Object.keys(hass.states));
  }
}

function offer(snapshot: Snapshot): void {
  const cards = (window.customCards ??= []);
  const entries = ofLevel(snapshot.tangrams, "card").map(({ id, definition }) => {
    const type = PREFIX + id;
    if (!customElements.get(type))
      customElements.define(
        type,
        class extends PickerEntry {
          static override tangram = id;
        },
      );
    return {
      type,
      name: `Tangram: ${id}`,
      description: definition.description ?? "",
      preview: true,
    };
  });
  // Changed in place: other cards' code may hold this list.
  for (let at = cards.length - 1; at >= 0; at--)
    if (String(cards[at]!.type).startsWith(PREFIX)) cards.splice(at, 1);
  cards.push(...entries);
}

/** Starts when Home Assistant's page has its `hass`: this module loads before it does. */
export function offerTangrams(tries = 0): void {
  const hass = appHass();
  if (hass?.connection) registry.subscribe(hass, offer);
  else if (tries < 120) setTimeout(() => offerTangrams(tries + 1), 1000);
}
