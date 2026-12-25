import { appHass } from "../ha/adapters/app-root";
import { likely } from "../ha/likely";
import type { Hass } from "../ha/types";
import type { Root } from "../studio/usage";
import { registry, type Snapshot } from "../tangram/registry-client";
import { offeredFor, startedWith, suggestedFor } from "./kinds";

// Each card-level tangram in Home Assistant's card picker, and each section-level one in its
// "Automatic section" dialog, under its own name: those somebody made, and the standard ones this
// home has something for (kinds.ts). The plain Tangram entries hold them all, picked in their
// editor. Both make a pick from the entry's `getStubConfig`, whose own type wins (measured in
// 2026.11's and 2026.12's frontend): these elements are only entries, and a pick is a plain
// `custom:tangram-card`, or a section whose strategy is `custom:tangram`. With an entity picked
// first, Home Assistant asks each entry for a card for it (`getEntitySuggestion`).

const PREFIX = "tangram-pick-";

/** The dashboards, read once for all the entries the picker draws together. */
let read: { from: Hass["connection"]; at: number; roots: Promise<Root[]> } | undefined;
const FRESH_MS = 10_000;
function rootsFor(hass: Hass): Promise<Root[]> {
  if (read?.from !== hass.connection || Date.now() - read.at > FRESH_MS) {
    const roots = Promise.all([import("../studio/backend"), import("../studio/usage")])
      .then(async ([{ loadDashboards }, { rootsOf }]) => rootsOf(await loadDashboards(hass)))
      // Without them an entry starts as a tangram used nowhere does.
      .catch(() => []);
    read = { from: hass.connection, at: Date.now(), roots };
  }
  return read.roots;
}

/** What an entry's pick starts from: the registry, and what the tangram's first use gives it. */
async function startOf(hass: Hass, id: string) {
  const [{ tangrams }, roots, { firstUse }, stubs] = await Promise.all([
    registry.ready(hass),
    rootsFor(hass),
    import("../studio/usage"),
    import("../studio/draft"),
  ]);
  const entities = likely(hass.states);
  return { tangrams, entities, use: firstUse(id, roots, tangrams), ...stubs };
}

class CardEntry extends HTMLElement {
  static tangram = "";

  static async getStubConfig(hass: Hass): Promise<Record<string, unknown>> {
    const { tangrams, entities, use, cardStub } = await startOf(hass, this.tangram);
    const stub = cardStub(tangrams, entities, this.tangram, use);
    const offered = offeredFor(tangrams, "card", entities).find(({ id }) => id === this.tangram);
    return offered ? startedWith(stub, offered, entities) : stub;
  }
}

class SectionEntry extends HTMLElement {
  static tangram = "";

  static async getStubConfig(hass: Hass): Promise<Record<string, unknown>> {
    const { tangrams, entities, use, sectionStub } = await startOf(hass, this.tangram);
    return sectionStub(tangrams, entities, this.tangram, use);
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

function offer({ tangrams }: Snapshot): void {
  const name = (id: string) => `Tangram: ${id}`;
  // Not there yet while the page loads; the entities are looked at again when they change.
  const entities = Object.keys((appHass()?.states as Hass["states"] | undefined) ?? {});
  const cards = offeredFor(tangrams, "card", entities).map((offered) => {
    const { id, definition } = offered;
    define(PREFIX + id, CardEntry, id);
    return {
      type: PREFIX + id,
      name: name(id),
      description: definition.description ?? "",
      preview: true,
      getEntitySuggestion: (_hass: Hass, entity: string) => {
        const config = suggestedFor(offered, entity);
        // Home Assistant puts the card's name, Tangram, before it.
        return config ? { label: id, config } : null;
      },
    };
  });
  const sections = offeredFor(tangrams, "section", entities).map(({ id, definition }) => {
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

/** The domains there are entities of, as text: what the entries depend on. */
const domainsHere = (): string =>
  [
    ...new Set(
      Object.keys((appHass()?.states as Hass["states"] | undefined) ?? {}).map(
        (id) => id.split(".")[0],
      ),
    ),
  ]
    .sort()
    .join();

/** Starts when Home Assistant's page has its `hass`: this module loads before it does. */
export function offerTangrams(tries = 0): void {
  const hass = appHass();
  if (!hass?.connection || !domainsHere()) {
    if (tries < 120) setTimeout(() => offerTangrams(tries + 1), 1000);
    return;
  }
  let latest: Snapshot | undefined;
  let made = "";
  const update = (): void => {
    if (!latest) return;
    made = domainsHere();
    offer(latest);
  };
  registry.subscribe(hass, (snapshot) => {
    latest = snapshot;
    update();
  });
  // A first vacuum added while the page is open is offered a card without a reload.
  let soon: ReturnType<typeof setTimeout> | undefined;
  void hass.connection
    .subscribeMessage(
      () => {
        clearTimeout(soon);
        soon = setTimeout(() => domainsHere() !== made && update(), 2000);
      },
      { type: "subscribe_events", event_type: "entity_registry_updated" },
    )
    .catch(() => undefined);
}
