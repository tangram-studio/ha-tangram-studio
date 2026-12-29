import { isNode, isTemplate } from "../schema/check";
import type { EntityFilter } from "../schema/components";
import { isLive, isMark } from "../schema/found";
import { fits } from "./entity-filter";
import type { Hass } from "./types";

// Home Assistant hands every card a new `hass` whenever any entity in the house changes. A part
// redraws only when something it reads changed: the states of the entities its configuration names
// (its parts' too, since they get `hass` through it), or what every part reads, such as the
// language, the theme or the user. What reads the entities that fit a filter also redraws
// when one that fits changes, or starts or stops fitting. What cannot be known in advance, such as
// an entity picked by a template or a card of Home Assistant's own, makes it redraw on every change,
// as before.

/** Anything shaped like an entity id. A few more (service names) cost nothing. */
const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
/** Types whose content reads entities this cannot see. */
const OPAQUE = new Set(["ha_card"]);

export type Watched = ReadonlySet<string> | "all";

const cache = new WeakMap<object, Watched>();

/** The entities a configuration may read, or "all" when that cannot be told. */
export function watchedBy(config: unknown): Watched {
  if (!isNode(config)) return "all";
  const known = cache.get(config);
  if (known) return known;
  const ids = new Set<string>();
  let all = false;
  const visit = (value: unknown, key?: string): void => {
    if (all) return;
    if (typeof value === "string") {
      if (ENTITY_ID.test(value)) ids.add(value);
      return;
    }
    if (isTemplate(value)) {
      // An entity picked by a template: which one is known only once it has been worked out.
      if (key === "entity") all = true;
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item));
      return;
    }
    if (!isNode(value)) return;
    if (typeof value.type === "string" && OPAQUE.has(value.type)) all = true;
    // Home Assistant's own card features read through it.
    if (Array.isArray(value.features) && value.features.length) all = true;
    for (const [name, child] of Object.entries(value)) visit(child, name);
  };
  visit(config);
  const watched: Watched = all ? "all" : ids;
  cache.set(config, watched);
  return watched;
}

const filters = new WeakMap<object, EntityFilter[]>();

/**
 * A filter without what it asks of an area or an entity that a repeat around it finds, which is not
 * known out here: more may fit, never fewer.
 */
const known = (filter: object): EntityFilter =>
  Object.fromEntries(
    Object.entries(filter).filter(([, value]) => ![value].flat().some(isMark)),
  ) as EntityFilter;

/** The filters that parts are made from in a configuration, in its parts' too. */
export function filtersIn(config: unknown): EntityFilter[] {
  if (!isNode(config)) return [];
  const before = filters.get(config);
  if (before) return before;
  const found: EntityFilter[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if (isNode(value)) {
      // What repeats a part, what is counted or combined in a text, and a condition that counts.
      const each = isLive(value) ? value.$each : {};
      const areas = isNode(each.areas) ? each.areas : isNode(each.floors) ? each.floors : {};
      const counts = value.condition === "count" ? value.filter : undefined;
      for (const filter of [each.filter, areas.with, value.count, value.combine, counts])
        if (isNode(filter)) found.push(known(filter));
      // An area's temperature: its thermostats' or a sensor's, which its settings can take from anywhere.
      if (typeof value.temperature === "string")
        found.push(
          { domain: "sensor", device_class: "temperature" },
          known({ domain: "climate", area: value.temperature }),
        );
      Object.values(value).forEach(visit);
    }
  };
  visit(config);
  filters.set(config, found);
  return found;
}

/** Whether an entity that fits one of the filters, before or after, changed. */
function changedIn(before: Hass, after: Hass, wanted: EntityFilter[]): boolean {
  if (before.states === after.states) return false;
  const matters = (id: string): boolean =>
    before.states[id] !== after.states[id] &&
    wanted.some(
      (filter) => fits(before, before.states[id], filter) || fits(after, after.states[id], filter),
    );
  return (
    Object.keys(after.states).some(matters) ||
    Object.keys(before.states).some((id) => !(id in after.states) && matters(id))
  );
}

/** What every part reads besides states. */
const SHARED = [
  "language",
  "locale",
  // Made anew when a language's texts arrive, which may be after the cards are drawn.
  "localize",
  "formatEntityState",
  "formatEntityAttributeValue",
  "themes",
  "selectedTheme",
  "user",
  "config",
  "entities",
  "devices",
  "areas",
  "floors",
  "connected",
  "callService",
] as const;

/** Whether a new `hass` changes anything for a part that reads these entities, or those that fit. */
export function concerns(
  before: Hass,
  after: Hass,
  watched: Watched,
  wanted: EntityFilter[] = [],
): boolean {
  if (watched === "all") return true;
  const a = before as unknown as Record<string, unknown>;
  const b = after as unknown as Record<string, unknown>;
  if (SHARED.some((key) => a[key] !== b[key])) return true;
  for (const id of watched) if (before.states[id] !== after.states[id]) return true;
  return wanted.length > 0 && changedIn(before, after, wanted);
}
