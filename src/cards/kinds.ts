import { offeredIn } from "../tangram/extend";
import type { Level } from "../schema/components";
import { levelOf } from "../tangram/level";
import type { Tangrams } from "../tangram/resolve";
import { definitionSchema, type Definition, type Param } from "../schema/tangram";

// Which tangrams the dashboard editor offers in a home: every one somebody made, and of the standard
// ones those there is something for, so a home without a vacuum is not offered a vacuum card.

/**
 * What these standard tangrams are for. They take any entity, so their parameter names no domain.
 */
const MEANT: Record<string, readonly string[]> = {
  batteries: ["sensor"],
  active: ["light", "switch", "fan", "cover", "valve", "lock", "media_player"],
  heating: ["climate"],
  light_rows: ["light"],
  now_playing: ["media_player"],
  people: ["person"],
  number: ["number", "input_number"],
  run: ["scene", "script", "button", "input_button"],
  select: ["select", "input_select"],
  sensor: ["sensor", "binary_sensor"],
  switch: ["switch", "input_boolean"],
};

export interface Offered {
  id: string;
  definition: Definition;
}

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

/** The tangrams of one level to offer in a home with these entities, by id. */
export function offeredFor(
  tangrams: Tangrams,
  level: Level,
  entities: readonly string[],
): Offered[] {
  const here = new Set(entities.map(domainOf));
  return offeredIn(tangrams).flatMap((id) => {
    const { definition, origin } = tangrams[id]!;
    const parsed = definitionSchema.safeParse(definition);
    if (!parsed.success || levelOf(definition, tangrams) !== level) return [];
    if (origin === "standard") {
      const wanted = Object.values(parsed.data.params ?? {}).map(needs);
      if (MEANT[id]) wanted.push(MEANT[id]);
      if (wanted.some((domains) => domains && !domains.some((domain) => here.has(domain))))
        return [];
    }
    return [{ id, definition: parsed.data }];
  });
}

/**
 * The card to suggest for an entity picked before a card: one whose first required entity is of its
 * domain, with nothing else it cannot do without.
 */
export function suggestedFor(
  { id, definition }: Offered,
  entity: string,
): Record<string, unknown> | undefined {
  const wanted = Object.entries(definition.params ?? {}).filter(
    ([, param]) => param.required && param.default === undefined,
  );
  const [first] = wanted;
  if (wanted.length !== 1 || first?.[1].type !== "entity") return undefined;
  const domains =
    domainsOf(first[1]) ?? (definition.extends === `std_${id}` ? MEANT[id] : undefined);
  if (!domains?.includes(domainOf(entity))) return undefined;
  return { type: "custom:tangram-card", tangram: id, params: { [first[0]]: entity } };
}

/**
 * What a standard tangram's entry starts from, with an entity of the kind it is for where its
 * parameter names none: `switch` starts with a switch.
 */
export function startedWith(
  stub: Record<string, unknown>,
  { id, definition }: Offered,
  entities: readonly string[],
): Record<string, unknown> {
  const domains = definition.extends === `std_${id}` ? MEANT[id] : undefined;
  const entity = domains && entities.find((one) => domains.includes(domainOf(one)));
  const params = (stub.params ?? {}) as Record<string, unknown>;
  if (!entity || !definition.params?.entity || params.entity !== undefined) return stub;
  return { ...stub, params: { ...params, entity } };
}
