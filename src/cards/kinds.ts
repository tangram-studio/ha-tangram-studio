import { isStandard, offeredIn } from "../tangram/extend";
import type { Listed } from "../tangram/registry-client";
import { SHELVES } from "../tangram/shelves";
import type { Level } from "../schema/components";
import { levelOf } from "../tangram/level";
import type { Tangrams } from "../tangram/resolve";
import { definitionSchema, type Definition, type Param } from "../schema/tangram";

// Which tangrams the dashboard editor offers in a home: every one somebody made, and of the library's
// those there is something for, so a home without a vacuum is not offered a vacuum card. The Tangram
// entry holds them all; which have an entry of their own, the integration's options say, and each
// tangram for itself with `picker`.

/**
 * What these standard tangrams are for: they find it by themselves, so no input of theirs says so.
 */
const MEANT: Record<string, readonly string[]> = {
  batteries: ["sensor"],
  active: ["light", "switch", "fan", "cover", "valve", "lock", "media_player"],
  thermostats: ["climate"],
  lights: ["light"],
  big_icon: ["light", "switch", "fan", "input_boolean", "media_player"],
  now_playing: ["media_player"],
  people: ["person"],
};

export interface Offered {
  id: string;
  definition: Definition;
  /** Whether it is the library's, changed or not. */
  library: boolean;
  /** Whether this home has something for it. */
  fits: boolean;
}

/** What is listed until the integration's options say otherwise. */
export const LISTED: Listed = { mine: true, library: false };

/** Whether it has an entry of its own where nothing in it says so. */
export const listedBy = (library: boolean, options: Listed = LISTED): boolean =>
  library ? options.library : options.mine;

const domainOf = (entity: string): string => entity.split(".")[0]!;

/** The domains a parameter needs one entity of; undefined where any will do, or none. */
function needs(param: Param): readonly string[] | undefined {
  if (param.type === "list") {
    if (!param.min) return undefined;
    // Each item is an entity, or a few fields with one that it cannot do without.
    if (typeof param.of.type === "string") return domainsOf(param.of as Param);
    return Object.values(param.of as Record<string, Param>)
      .filter((field) => field.type === "entity" && field.required)
      .map(domainsOf)
      .find((domains) => domains);
  }
  return param.type === "entity" && param.required ? domainsOf(param) : undefined;
}
const domainsOf = (param: Param): readonly string[] | undefined =>
  param.type === "entity" && param.domain !== undefined ? [param.domain].flat() : undefined;

/** The tangrams of one level that a home with these entities could be offered, by id. */
export function offeredFor(
  tangrams: Tangrams,
  level: Level,
  entities: readonly string[],
): Offered[] {
  const here = new Set(entities.map(domainOf));
  return offeredIn(tangrams).flatMap((id) => {
    const { definition } = tangrams[id]!;
    const parsed = definitionSchema.safeParse(definition);
    if (!parsed.success || levelOf(definition, tangrams) !== level) return [];
    const library = isLibrary(id, tangrams);
    const wanted = library ? Object.values(parsed.data.params ?? {}).map(needs) : [];
    if (library) wanted.push(MEANT[id]);
    const fits = !wanted.some((domains) => domains && !domains.some((domain) => here.has(domain)));
    return [{ id, definition: parsed.data, library, fits }];
  });
}

/** Whether it is the library's: `light`, also once somebody changed it. */
export const isLibrary = (id: string, tangrams: Tangrams): boolean =>
  tangrams[id]?.origin === "standard" || isStandard(id, tangrams[id]?.definition);

/** Those with an entry of their own; one that asks for it has one whatever the home has. */
export const listed = (offered: readonly Offered[], options?: Listed): Offered[] =>
  offered.filter(
    ({ definition: { picker }, library, fits }) => picker ?? (fits && listedBy(library, options)),
  );

const SPECIAL = new Set(SHELVES.flatMap(({ special, ids }) => (special ? ids : [])));
const ORDER = SHELVES.flatMap(({ ids }) => ids);

/**
 * For an entity picked before a card, the library's that suits it best, by id and card, unless one
 * of those with an entry of its own is it: that entry suggests itself.
 */
export function bestFor(
  offered: readonly Offered[],
  entity: string,
  options?: Listed,
): { id: string; config: Record<string, unknown> } | undefined {
  const own = new Set(listed(offered, options).map(({ id }) => id));
  const found = offered
    .filter(({ library, definition }) => library && definition.picker !== false)
    .sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id))
    .flatMap((one) => {
      const config = suggestedFor(one, entity);
      return config ? [{ id: one.id, config }] : [];
    });
  return found.some(({ id }) => own.has(id)) ? undefined : found[0];
}

/**
 * The card to suggest for an entity picked before a card: one whose first required entity is of its
 * domain, with nothing else it cannot do without.
 */
export function suggestedFor(
  { id, definition }: Pick<Offered, "id" | "definition">,
  entity: string,
): Record<string, unknown> | undefined {
  if (SPECIAL.has(id)) return undefined;
  const wanted = Object.entries(definition.params ?? {}).filter(
    ([, param]) => param.required && param.default === undefined,
  );
  const [first] = wanted;
  if (wanted.length !== 1 || first?.[1].type !== "entity") return undefined;
  if (!domainsOf(first[1])?.includes(domainOf(entity))) return undefined;
  return { type: "custom:tangram-card", tangram: id, params: { [first[0]]: entity } };
}
