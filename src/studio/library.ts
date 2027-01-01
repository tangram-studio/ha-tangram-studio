import { isNode, type Node } from "../schema/check";
import { extendsOf, isOriginal, plainName } from "../tangram/extend";
import { idOf, type Tangrams } from "../tangram/resolve";
import { SHELVES } from "../tangram/shelves";
import { mentions, namesOfTangram } from "./named";
import { navigate } from "./backend";
import { openFresh } from "./fresh";
import { instancesOf, namesIn, ownOf, type Instance, type Root } from "./usage";

// The tangrams to choose from as they are shown wherever one is picked: yours first, then the
// library, which holds the ones that ship with Tangram Studio by what they are for. The library is a
// catalogue that nobody changes: one that is changed is yours once saved, as `light` over `std_light`.

export interface Shelf<T> {
  title: string;
  of: T[];
}

/** Whether somebody made or added it, so that it is kept: in the Studio, or in a file. */
export const isKept = (id: string, tangrams: Tangrams): boolean =>
  !["shipped", "standard"].includes(tangrams[id]?.origin ?? "file");

const yours = new WeakMap<Tangrams, { roots: unknown; ids: ReadonlySet<string> }>();
/**
 * Yours: what is kept, and each of the library's that a dashboard or one of yours names. One that
 * is only inside another of the library's is not.
 */
export function yoursIn(tangrams: Tangrams, roots: readonly Root[] | undefined) {
  const known = yours.get(tangrams);
  if (known && known.roots === roots) return known.ids;
  const kept = Object.keys(tangrams).filter((id) => isKept(id, tangrams));
  const named = [
    ...(roots ?? []).flatMap(({ config }) => [...mentions(ownOf(config), tangrams)]),
    ...kept.flatMap((id) => [
      ...namesOfTangram(id, tangrams),
      ...[extendsOf(tangrams[id])].filter((from) => typeof from === "string"),
    ]),
  ];
  const used = named
    .map((name) => idOf(name, tangrams))
    .filter((id) => id !== undefined && tangrams[id]?.origin === "standard");
  const ids = new Set([...kept, ...(used as string[])]);
  yours.set(tangrams, { roots, ids });
  return ids;
}

/** Of the library's `std_light`, the one of yours made from it: `light`, or else another. */
export function yoursOf(
  original: string,
  tangrams: Tangrams,
  mine: ReadonlySet<string>,
): string | undefined {
  const from = [...mine].filter((id) => extendsOf(tangrams[id]) === original);
  return from.find((id) => id === plainName(original)) ?? from.sort()[0];
}

/**
 * What the editor opens to change the library's `std_light`: yours made from it, or else `light`,
 * which is yours once it is saved. Undefined where the name is taken by another of yours.
 */
export function editedAs(
  original: string,
  tangrams: Tangrams,
  mine: ReadonlySet<string>,
): string | undefined {
  const there = yoursOf(original, tangrams, mine) ?? nameToUse(original, tangrams);
  return there === original ? undefined : there;
}

/** Opens one of the library's to change it. Nothing is kept until it is saved. */
export function editLibrary(original: string, tangrams: Tangrams, mine: ReadonlySet<string>): void {
  const id = editedAs(original, tangrams, mine);
  const { definition } = tangrams[original]!;
  if (id) navigate(`/tangram-studio/${id}`);
  else if (isNode(definition))
    openFresh(namesIn(tangrams), {
      definition: { ...definition, extends: original },
      samples: {},
      touched: false,
    });
}

/** Every use on a dashboard or in one of yours; those inside the library's own are none. */
export function usesOf(id: string, roots: readonly Root[], tangrams: Tangrams): Instance[] {
  const mine = yoursIn(tangrams, roots);
  return instancesOf(id, roots, tangrams).filter(({ url }) => {
    const [, holder] = url.split("/tangram-studio/");
    return holder === undefined || mine.has(holder);
  });
}

/** The library's that hold one of yours, by plain name: a change to it is in them too. */
export const heldIn = (id: string, tangrams: Tangrams): string[] =>
  Object.keys(tangrams)
    .filter((other) => tangrams[other]!.origin === "standard" && other !== id)
    .filter((other) => namesOfTangram(other, tangrams).has(id));

/** What a dashboard names to use the library's `std_light`: `light`, unless that is changed. */
export const nameToUse = (original: string, tangrams: Tangrams): string => {
  const plain = plainName(original);
  const same = isOriginal(original, tangrams) && tangrams[plain]?.origin === "standard";
  return same ? plain : original;
};

/** Whether it is as the library has it: `std_light`, or `light` while nobody changed it. */
export const isOfLibrary = (id: string, tangrams: Tangrams): boolean =>
  ["shipped", "standard"].includes(tangrams[id]?.origin ?? "file");

/**
 * Yours, and the library on its shelves; a shelf with nothing on it is left out. The library is
 * always whole: one that is used, or that yours was made from, stays in it.
 */
export function shelved<T extends { id: string }>(
  all: readonly T[],
  mine: ReadonlySet<string>,
  ofLibrary: (id: string) => boolean,
): { yours: T[]; library: Shelf<T>[] } {
  const rest = all.filter(({ id }) => ofLibrary(id));
  const placed = new Set(SHELVES.flatMap(({ ids }) => ids));
  const shelves = [
    ...SHELVES.map(({ title, ids }) => ({
      title,
      of: ids.flatMap((id) => rest.filter((one) => plainName(one.id) === id)),
    })),
    { title: "Other", of: rest.filter(({ id }) => !placed.has(plainName(id))) },
  ];
  return {
    yours: all.filter(({ id }) => mine.has(id)),
    library: shelves.filter(({ of }) => of.length),
  };
}

/** The variant that stands for a tangram: the one it names as its `thumbnail`, or its first. */
export function pictured({ thumbnail, variants }: { thumbnail?: unknown; variants?: unknown }): {
  variant: Node | undefined;
  /** Whether the tangram names it. */
  named: boolean;
} {
  const all = isNode(variants) ? variants : {};
  const own =
    typeof thumbnail === "string" && Object.hasOwn(all, thumbnail) ? all[thumbnail] : undefined;
  if (isNode(own)) return { variant: own, named: true };
  return { variant: Object.values(all).find(isNode), named: false };
}
