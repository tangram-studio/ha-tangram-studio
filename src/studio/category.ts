import { domainOf } from "../ha/types";
import { isNode } from "../schema/check";
import { extendsOf, plainName } from "../tangram/extend";
import { levelOf } from "../tangram/level";
import type { Tangrams } from "../tangram/resolve";
import { SHELVES } from "../tangram/shelves";
import { typeDrawn } from "./draft";
import { groupOf } from "./levels";
import type { Shelf } from "./library";

// Yours on the same shelves as the library, so that both are found the same way. Each finds its own
// place by what it is made from or for, and `category` in it says another.

export const OTHER = "Other";
export const BROKEN = "With errors";

const HOME = "Home and rooms";
const CONTROLS = "Controls and headings";
const FOR: Record<string, readonly string[]> = {
  [HOME]: ["person", "device_tracker", "zone"],
  "Lights and switches": ["light", "switch", "input_boolean"],
  "Climate and water": ["climate", "fan", "humidifier", "water_heater", "valve"],
  "Weather and readings": ["weather", "sensor", "binary_sensor", "sun", "air_quality"],
  "Doors, blinds and security": ["cover", "lock", "alarm_control_panel", "camera", "siren"],
  Media: ["media_player", "remote"],
  "Appliances and devices": ["vacuum", "lawn_mower", "update"],
  [CONTROLS]: [
    "scene",
    "script",
    "automation",
    "button",
    "input_button",
    "timer",
    "number",
    "input_number",
    "select",
    "input_select",
  ],
};
const shelfFor = (domain: string): string | undefined =>
  Object.keys(FOR).find((title) => FOR[title]!.includes(domain));

/** Where one of yours stands. */
export function categoryOf(id: string, tangrams: Tangrams): string {
  const definition = tangrams[id]?.definition;
  if (!isNode(definition) || groupOf(definition, tangrams) === "broken") return BROKEN;
  if (typeof definition.category === "string" && definition.category) return definition.category;
  return automaticCategory(id, tangrams);
}

/** Where it stands unless it says so itself: by what it is made from, or for. */
export function automaticCategory(id: string, tangrams: Tangrams): string {
  const definition = tangrams[id]?.definition;
  if (!isNode(definition)) return OTHER;
  const from = extendsOf(tangrams[id]);
  const origin = plainName(typeof from === "string" ? from : id);
  const shelf = SHELVES.find(({ ids }) => ids.includes(origin))?.title;
  if (shelf && (typeof from === "string" || tangrams[id]?.origin === "standard")) return shelf;
  const params = isNode(definition.params) ? Object.values(definition.params).filter(isNode) : [];
  if (params.some(({ type }) => type === "area")) return HOME;
  const type = typeDrawn(id, tangrams);
  if (["heading", "badges", "nav_bar", "popup"].includes(type ?? "")) return CONTROLS;
  // By the entity it asks for, the one it names, or those of its first variant.
  const { render, variants } = definition;
  const first = isNode(variants) ? Object.values(variants).find(isNode) : undefined;
  const domains = [
    ...params.flatMap(({ type, domain }) => (type === "entity" && domain ? [domain].flat() : [])),
    ...(isNode(render) && typeof render.entity === "string" ? [domainOf(render.entity)] : []),
    ...(isNode(first?.states) ? Object.keys(first.states).map(domainOf) : []),
  ];
  return (
    domains.map((domain) => shelfFor(String(domain))).find(Boolean) ??
    (levelOf(definition, tangrams) === "section" ? HOME : OTHER)
  );
}

/** Yours by category: the library's in its order, then your own by name, then the rest. */
export function categorised<T extends { id: string }>(
  yours: readonly T[],
  tangrams: Tangrams,
): Shelf<T>[] {
  const found = new Map<string, T[]>();
  for (const one of yours) {
    const title = categoryOf(one.id, tangrams);
    found.set(title, [...(found.get(title) ?? []), one]);
  }
  const known = SHELVES.map(({ title }) => title);
  const own = [...found.keys()]
    .filter((title) => ![...known, OTHER, BROKEN].includes(title))
    .sort((a, b) => a.localeCompare(b));
  return [...known, ...own, OTHER, BROKEN].flatMap((title) =>
    found.has(title) ? [{ title, of: found.get(title)! }] : [],
  );
}

/** The categories there are to choose from: the library's, and those that yours name. */
export const categoriesIn = (tangrams: Tangrams): string[] => {
  const own = Object.values(tangrams).flatMap(({ definition }) =>
    isNode(definition) && typeof definition.category === "string" ? [definition.category] : [],
  );
  const known = SHELVES.map(({ title }) => title);
  return [...known, ...[...new Set(own)].filter((title) => !known.includes(title)).sort()];
};
