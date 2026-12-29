// A part repeated while the card is drawn: `{ $each: { filter: ... }, as: light, render: part }`, one
// for each entity that fits now, or for each item of a list in an entity's attribute. Resolving
// leaves it in the list it stands in, its part resolved; the component with that list draws them
// (`components/made.ts`). No entity is known when it is resolved, so `{ $item: light }` in the part
// becomes a mark shaped like an entity id, which the drawing replaces.

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export interface Live extends Node {
  $each: Node;
  render: Node | Node[];
  /** Over what is found, only while something is. */
  heading?: Node;
  empty?: string | Node;
}

/** Whether it repeats over what Home Assistant has now, not over a list written in the tangram. */
export const isLive = (value: unknown): value is Live =>
  isNode(value) && isNode(value.$each) && !("$item" in value.$each);

/** What a live repeat goes through. */
export type LiveKind = "filter" | "areas" | "floors" | "attribute";
export const kindOfLive = ({ $each }: Live): LiveKind =>
  $each.filter !== undefined
    ? "filter"
    : $each.areas !== undefined
      ? "areas"
      : $each.floors !== undefined
        ? "floors"
        : "attribute";

/** What the entity found is called in the part, unless `as` says otherwise. */
export const FOUND = "entity";
/** What is found, as the part calls it unless `as` says otherwise. */
export const foundName = (live: Live): string =>
  ({ filter: FOUND, areas: "area", floors: "floor", attribute: FOUND })[kindOfLive(live)];

/** The parts of a live repeat, each with where it is in it: those drawn, the heading, and what stands instead. */
export const partsOfLive = (live: Live): { at: (string | number)[]; part: Node }[] => [
  ...(Array.isArray(live.render)
    ? live.render.map((part, index) => ({ at: ["render", index], part }))
    : [{ at: ["render"], part: live.render }]
  ).filter(({ part }) => isNode(part)),
  ...(isNode(live.heading) ? [{ at: ["heading"], part: live.heading }] : []),
  ...(isNode(live.empty) ? [{ at: ["empty"], part: live.empty }] : []),
];

/** Types whose own entity is the one found, unless they name another. */
const TAKES_ENTITY = new Set(["button", "slider", "badge", "picture", "row", "sub_button"]);
export const takesEntity = (type: unknown): boolean =>
  typeof type === "string" && TAKES_ENTITY.has(type);

const MARK = /\b([a-z_]+)\.tangram_studio_found_(\d+)\b/g;

/**
 * Stands for the entity found, of the filter's domain so that what depends on it can be checked. For
 * an area or a floor, which has an id of another shape, the domain is `area` or `floor`.
 * `depth` counts the live repeats around it: one inside what another repeats has its own entity.
 */
export const mark = (domain: string | undefined, depth: number): string =>
  `${domain ?? "sensor"}.tangram_studio_found_${depth}`;

export const isMark = (value: unknown): boolean =>
  typeof value === "string" && /^[a-z_]+\.tangram_studio_found_\d+$/.test(value);

/** The configuration with the entity, the area or the floor in place of its marks; those of repeats inside move one out. */
export function replaceMarks(value: unknown, entity: string): unknown {
  if (typeof value === "string") {
    if (!value.includes(".tangram_studio_found_")) return value;
    return value.replace(MARK, (_, domain: string, depth: string) =>
      depth === "0" ? entity : mark(domain, Number(depth) - 1),
    );
  }
  if (Array.isArray(value)) return value.map((item) => replaceMarks(item, entity));
  if (!isNode(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, replaceMarks(child, entity)]),
  );
}
