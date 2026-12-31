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
  /** Its part is for so many of them at a time, given as a list, not for each. */
  split?: number;
  /** Those left over, where they do not come out even, are the first group, not the last. */
  rest_first?: boolean;
  /** Over what is found, only while something is. */
  heading?: Node;
  empty?: string | Node;
  /** After those `max` lets through, while there are others: a text, with their number as `{count}`. */
  more?: string;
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

const MARK = /\b([a-z_]+)\.tangram_studio_found_(\d+)(?:_(\d+))?\b/g;

/**
 * Stands for the entity found, of the filter's domain so that what depends on it can be checked. For
 * an area or a floor, which has an id of another shape, the domain is `area` or `floor`.
 * `depth` counts the live repeats around it: one inside what another repeats has its own entity.
 * `place` is which of them it is, from 0, where they come several at a time.
 */
export const mark = (domain: string | undefined, depth: number, place?: number | string): string =>
  `${domain ?? "sensor"}.tangram_studio_found_${depth}${place === undefined ? "" : `_${place}`}`;

export const isMark = (value: unknown): boolean =>
  typeof value === "string" && /^[a-z_]+\.tangram_studio_found_\d+(_\d+)?$/.test(value);

/** The configuration with the entity, the area or the floor in place of its marks; those of repeats inside move one out. */
export function replaceMarks(value: unknown, entity: string): unknown {
  if (typeof value === "string") {
    if (!value.includes(".tangram_studio_found_")) return value;
    return value.replace(MARK, (_, domain: string, depth: string, place?: string) =>
      depth === "0" ? entity : mark(domain, Number(depth) - 1, place),
    );
  }
  if (Array.isArray(value)) return value.map((item) => replaceMarks(item, entity));
  if (!isNode(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, replaceMarks(child, entity)]),
  );
}

/** Items so many at a time. Those left over are the last group, or the first with `restFirst`. */
export function inGroups<T>(items: readonly T[], size: number, restFirst = false): T[][] {
  const short = restFirst ? (size - (items.length % size)) % size : 0;
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(Math.max(index * size - short, 0), (index + 1) * size - short),
  );
}

/** Between the parts of a row. */
const GAP = 8;

/**
 * A row made for a group, as the fullest row of its loop goes: in a row of fewer, each part is wider,
 * so what is set for a width would hold in one row and not in the next. The widths its parts ask for
 * are raised by as much.
 */
export function alike<T>(row: T, size: number, fullest: number): T {
  if (size >= fullest || !size || !isNode(row)) return row;
  if (row.type !== "stack" || row.direction !== "horizontal" || !Array.isArray(row.parts))
    return row;
  const wider = (width: unknown) =>
    typeof width === "number" ? (fullest * width + (fullest - size) * GAP) / size : width;
  const raised = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(raised);
    if (!isNode(value)) return value;
    if (value.condition === "width")
      return {
        ...value,
        ...(value.above !== undefined && { above: wider(value.above) }),
        ...(value.below !== undefined && { below: wider(value.below) }),
      };
    return Array.isArray(value.conditions)
      ? { ...value, conditions: raised(value.conditions) }
      : value;
  };
  const parts = (row.parts as unknown[]).map((part) =>
    isNode(part) && Array.isArray(part.when)
      ? {
          ...part,
          when: part.when.map((rule: unknown) =>
            isNode(rule) ? { ...rule, if: raised(rule.if) } : rule,
          ),
        }
      : part,
  );
  return { ...row, parts };
}

/** The most in one of the groups. */
export const fullestOf = (groups: readonly (readonly unknown[])[]): number =>
  Math.max(0, ...groups.map((group) => group.length));

/** Whether something is about one of the group that is there, and about one that is not. */
function about(value: unknown, there: number): { some: boolean; none: boolean } {
  const found = { some: false, none: false };
  const visit = (one: unknown): void => {
    if (typeof one === "string") {
      if (!one.includes(".tangram_studio_found_")) return;
      for (const [, , depth, place] of one.matchAll(MARK))
        if (depth === "0" && place !== undefined)
          found[Number(place) < there ? "some" : "none"] = true;
    } else if (typeof one === "object" && one !== null) Object.values(one).forEach(visit);
  };
  visit(value);
  return found;
}

/**
 * The configuration for a group of what was found, each in place of its own mark. A group can be
 * smaller than the part was made for, as that of the rest is: what is only for those that are not there
 * goes, the whole of it, such as a button of a row.
 */
export function replaceGroup(value: unknown, group: readonly string[]): unknown {
  const gone = (one: unknown): boolean => {
    const { some, none } = about(one, group.length);
    return none && !some;
  };
  const fill = (one: unknown): unknown => {
    if (typeof one === "string") {
      if (!one.includes(".tangram_studio_found_")) return one;
      return one.replace(MARK, (_, domain: string, depth: string, place?: string) =>
        depth === "0" ? (group[Number(place)] ?? "") : mark(domain, Number(depth) - 1, place),
      );
    }
    if (Array.isArray(one)) return one.filter((item) => !gone(item)).map(fill);
    if (!isNode(one)) return one;
    return Object.fromEntries(
      Object.entries(one)
        .filter(([, child]) => !gone(child))
        .map(([key, child]) => [key, fill(child)]),
    );
  };
  return fill(value);
}
