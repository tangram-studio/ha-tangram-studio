import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { plainName } from "../tangram/extend";
import type { Tangrams } from "../tangram/resolve";
import { sampleInstance } from "./draft";
import { pictured } from "./library";
import { entitiesIn, mocksOf, type Mock, type Mocks } from "./mock";
import { GALLERY_STATES } from "./theme-gallery";

// The cards somebody chose to see a theme on: tangrams, each as one of its variants or with entities
// chosen for it. What they show is made up, unless an entity of the home is chosen.

export interface MyCard {
  /** Its own, as a tangram may be there several times. */
  key: number;
  tangram: string;
  variant?: string;
  /** Entities given to its inputs, over what it would have; an empty one is still to be chosen. */
  entities?: Record<string, string>;
}

const KEY = /^[a-z0-9_]+$/;

/** The cards as they were kept; what is not one is left out. */
export function readCards(text: string | null): MyCard[] {
  let kept: unknown;
  try {
    kept = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(kept)) return [];
  return kept.filter(isNode).flatMap(({ tangram, variant, entities }, key) =>
    typeof tangram === "string" && KEY.test(tangram)
      ? [
          {
            key,
            tangram,
            ...(typeof variant === "string" && { variant }),
            ...(isNode(entities) && {
              entities: Object.fromEntries(
                Object.entries(entities).filter(
                  (one): one is [string, string] => typeof one[1] === "string",
                ),
              ),
            }),
          },
        ]
      : [],
  );
}

/** As they are kept. */
export const writeCards = (cards: readonly MyCard[]): string =>
  JSON.stringify(cards.map(({ tangram, variant, entities }) => ({ tangram, variant, entities })));

/** With these added at the end, one for each variant; or one as it comes. */
export function withAdded(
  cards: readonly MyCard[],
  tangram: string,
  variants: readonly string[],
): MyCard[] {
  let key = Math.max(-1, ...cards.map((one) => one.key));
  const added = variants.length ? variants.map((variant) => ({ tangram, variant })) : [{ tangram }];
  return [...cards, ...added.map((one) => ({ key: ++key, ...one }))];
}

/** With one a place up or down. */
export function withMoved(cards: readonly MyCard[], key: number, by: -1 | 1): MyCard[] {
  const at = cards.findIndex((one) => one.key === key);
  const to = at + by;
  if (at < 0 || to < 0 || to >= cards.length) return [...cards];
  const moved = [...cards];
  [moved[at], moved[to]] = [moved[to]!, moved[at]!];
  return moved;
}

const homes = new WeakMap<Tangrams, Mocks>();
/**
 * Made-up entities of every kind the library knows: the Themes page's own, then those of the
 * library's variants. None is in a room, as then the rest of the home would be gone.
 */
export function demoEntities(tangrams: Tangrams): Mocks {
  let all = homes.get(tangrams);
  if (all) return all;
  all = { ...GALLERY_STATES };
  for (const { origin, definition } of Object.values(tangrams)) {
    if (origin !== "standard" || !isNode(definition) || !isNode(definition.variants)) continue;
    for (const variant of Object.values(definition.variants)) {
      if (!isNode(variant) || !isNode(variant.states)) continue;
      for (const [id, state] of Object.entries(variant.states)) {
        // A preset, such as `unavailable`, needs an entity to be one of.
        if (all[id] || !isNode(state) || state.missing) continue;
        const mock: Mock = { ...state };
        delete mock.area;
        delete mock.floor;
        all[id] = mock;
      }
    }
  }
  homes.set(tangrams, all);
  return all;
}

/** Its name, or one made from its id, as Home Assistant does: "Thermostat" for `demo_thermostat`. */
export function nameOf(id: string, mock?: Mock): string {
  const name = mock?.attributes?.friendly_name;
  if (typeof name === "string") return name;
  const words = id
    .slice(id.indexOf(".") + 1)
    .replace(/^demo_/, "")
    .replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The made-up entities that an input takes, by name; one of each name. */
export function demoFor(
  domain: string | string[] | undefined,
  demo: Mocks,
): { value: string; label: string }[] {
  const domains = domain === undefined ? undefined : [domain].flat();
  const found = new Map<string, string>();
  for (const [id, mock] of Object.entries(demo)) {
    if (domains && !domains.includes(id.split(".")[0]!)) continue;
    const label = nameOf(id, mock);
    if (!found.has(label)) found.set(label, id);
  }
  return [...found]
    .map(([label, value]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** The first made-up entity of a domain. */
const demoOf = (domain: string, demo: Mocks): Mock | undefined =>
  Object.entries(demo).find(([id]) => id.startsWith(`${domain}.`))?.[1];

/** An input's name as a form says it. */
const labelOf = (name: string, param: { name?: string | undefined }): string =>
  param.name ?? name.charAt(0).toUpperCase() + name.slice(1).replaceAll("_", " ");

export interface Shown {
  title: string;
  instance?: Node;
  mocks: Mocks;
  /** Why it is not drawn. */
  problem?: string;
  /** Its inputs that take an entity, with what each has. */
  inputs: { name: string; label: string; domain: string | string[] | undefined; has: string }[];
}

/** The variants of a tangram, by name. */
export function variantsOf(id: string, tangrams: Tangrams): string[] {
  const definition = tangrams[id]?.definition;
  return isNode(definition) && isNode(definition.variants) ? Object.keys(definition.variants) : [];
}

/** What a card draws, and with which states. */
export function shownAs(card: MyCard, tangrams: Tangrams, states: Hass["states"]): Shown {
  const plain = plainName(card.tangram);
  const none = { title: plain, mocks: {}, inputs: [] };
  const entry = tangrams[card.tangram];
  if (!entry) return { ...none, problem: `There is no tangram ${plain} any more.` };
  const parsed = definitionSchema.safeParse(entry.definition);
  if (!parsed.success) return { ...none, problem: "This tangram has an error." };
  const definition = parsed.data;
  const demo = demoEntities(tangrams);
  const variants: Node = isNode(definition.variants) ? definition.variants : {};
  const named = card.variant !== undefined && Object.hasOwn(variants, card.variant);
  // One that was renamed is drawn as the tangram's first.
  const variant = named ? variants[card.variant!] : pictured(definition).variant;
  const instance = sampleInstance(definition, card.tangram, {}, Object.keys(demo));
  if (isNode(variant)) {
    instance.params = isNode(variant.params) ? variant.params : {};
    instance.slots = isNode(variant.slots) ? variant.slots : {};
  }
  const takes = Object.entries(definition.params ?? {}).flatMap(([name, param]) =>
    param.type === "entity" ? [{ name, param }] : [],
  );
  const given = Object.fromEntries(
    Object.entries(card.entities ?? {}).filter(([name]) => takes.some((one) => one.name === name)),
  );
  const params: Node = { ...(instance.params as Node), ...given };
  instance.params = params;
  const own = isNode(variant) && isNode(variant.states) ? mocksOf(variant.states, states) : {};
  const mocks: Mocks = { ...own };
  for (const id of entitiesIn(instance)) if (!mocks[id] && demo[id]) mocks[id] = demo[id];
  // One written into the tangram is drawn with made-up states too, under its own name.
  for (const id of entitiesIn(definition.render)) {
    if (mocks[id] || Object.values(given).includes(id)) continue;
    const copy = demo[id] ?? demoOf(id.split(".")[0]!, demo);
    const friendly_name = states[id]?.attributes.friendly_name ?? nameOf(id);
    if (copy) mocks[id] = { ...copy, attributes: { ...copy.attributes, friendly_name } };
  }
  const wanted = takes.filter(
    ({ name, param }) => params[name] === "" || (param.required && params[name] === undefined),
  );
  return {
    title: named ? `${plain}, ${card.variant}` : plain,
    instance,
    mocks,
    inputs: takes.map(({ name, param }) => ({
      name,
      label: labelOf(name, param),
      domain: param.domain,
      has: String(params[name] ?? param.default ?? ""),
    })),
    ...(wanted.length && {
      problem: `Nothing is chosen yet for ${wanted.map(({ name, param }) => labelOf(name, param)).join(" and ")}: press Arrange, then Entities.`,
    }),
  };
}
