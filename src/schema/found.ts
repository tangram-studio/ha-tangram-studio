// Parts made while a card is drawn, one for each entity that fits a filter (`rows_from`,
// `badges_from`, `cards_from`). What each is made from is resolved once, before any entity is known,
// so `{ $item: entity }` in it becomes a mark shaped like an entity id, which the drawing replaces.

/** The options that make parts: the key that holds what each is made from, and its type. */
export const MAKERS: Record<string, { item: string; type?: "row" | "badge" } | undefined> = {
  rows_from: { item: "row", type: "row" },
  badges_from: { item: "badge", type: "badge" },
  cards_from: { item: "card" },
};
export const isMaker = (key: string): boolean => Object.hasOwn(MAKERS, key);

/** What a part's maker adds to, which can then be left out. */
export const MADE_INTO: Record<string, string | undefined> = {
  list: "rows",
  badges: "badges",
  group: "cards",
  tab: "cards",
};

/** Types whose own entity is the one found, unless they name another. */
const TAKES_ENTITY = new Set(["button", "slider", "badge", "picture"]);
export const takesEntity = (type: unknown): boolean =>
  typeof type === "string" && TAKES_ENTITY.has(type);

const MARK = /\b([a-z_]+)\.tangram_studio_found_(\d+)\b/g;

/**
 * Stands for the entity found, of the filter's domain so that what depends on it can be checked.
 * `depth` counts the makers around it: one inside what another makes has its own entity.
 */
export const mark = (domain: string | undefined, depth: number): string =>
  `${domain ?? "sensor"}.tangram_studio_found_${depth}`;

export const isMark = (value: unknown): boolean =>
  typeof value === "string" && /^[a-z_]+\.tangram_studio_found_\d+$/.test(value);

/** The configuration with the entity in place of its marks; those of makers inside move one out. */
export function replaceMarks(value: unknown, entity: string): unknown {
  if (typeof value === "string") {
    if (!value.includes(".tangram_studio_found_")) return value;
    return value.replace(MARK, (_, domain: string, depth: string) =>
      depth === "0" ? entity : mark(domain, Number(depth) - 1),
    );
  }
  if (Array.isArray(value)) return value.map((item) => replaceMarks(item, entity));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, replaceMarks(child, entity)]),
  );
}
