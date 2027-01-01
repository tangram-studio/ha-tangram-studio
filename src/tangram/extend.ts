import { BLOCK_KEYS, isNode, isTemplate, type Node } from "../schema/check";
import { same } from "../schema/same";
import { HISTORY, oldNames, oldTangrams, ownByNewNames, retiredIn, type History } from "./history";
import { ALIASES, idOf, type RegistryEntry, type Tangrams } from "./resolve";
import { tooNew } from "../version";

// `extends`: a tangram that builds on another and says only what differs. Parameters, slots and
// variants are laid over the other's by name and the options of `render` by option, each replaced
// whole but for the blocks (`style`, `slider`...), laid over by option too; `null` takes one away. It is put together here, once, where the registry arrives, so
// everything else sees whole tangrams. The Studio takes it apart again to save it.
//
// The standard tangrams work the same way: `light` is a tangram that extends `std_light` and changes
// nothing, until someone changes it.

const PREFIX = "std_";
/** Laid over the other's name by name. */
const NAMED = ["params", "slots", "variants"];
const OWN = ["tangram", "extends", "picker"];
/** The variants in another order than the other's: names, those left out after them. */
const ORDER = "variant_order";

/** A copy of a mapping with one key left out. */
export const without = (node: Node, key: string): Node =>
  Object.fromEntries(Object.entries(node).filter(([each]) => each !== key));

/** `own` over `base`, one key at a time; `null` takes one away. */
function laid(base: unknown, own: Node): Node {
  const out: Node = isNode(base) ? { ...base } : {};
  for (const [key, value] of Object.entries(own)) {
    if (value === null) delete out[key];
    else out[key] = value;
  }
  return out;
}

/** The names of the variants, in the order they are shown in. */
const namesOf = (variants: unknown): string[] => (isNode(variants) ? Object.keys(variants) : []);

/** Variants with the names in `order` first; a name that is gone is passed over. */
function inOrder(variants: Node, order: unknown): Node {
  if (!Array.isArray(order)) return variants;
  const first = order.map(String).filter((name) => Object.hasOwn(variants, name));
  return Object.fromEntries(
    [...new Set([...first, ...Object.keys(variants)])].map((name) => [name, variants[name]]),
  );
}

/** Whether two `render`s are the same component, so that one can change options of the other. */
const alike = (base: unknown, own: unknown): base is Node =>
  isNode(base) &&
  isNode(own) &&
  ("$find" in own ? "$find" in base : own.type === undefined || own.type === base.type);

/** A block of options that another can be laid over: not a parameter's value, nor a template's. */
const isBlock = (key: string, value: unknown): value is Node =>
  BLOCK_KEYS.has(key) &&
  isNode(value) &&
  !isTemplate(value) &&
  !Object.keys(value).some((each) => each.startsWith("$"));

/** `own` options over `base`'s, and those of a block both have over each other's. */
function laidOptions(base: Node, own: Node): Node {
  const out = laid(base, own);
  for (const [key, value] of Object.entries(own))
    if (isBlock(key, value))
      out[key] = laid(isBlock(key, base[key]) ? base[key] : undefined, value);
  return out;
}

/** The whole tangram: what `own` says, over the whole one it extends. */
export function merge(base: Node, own: Node): Node {
  const { tangram, extends: from, [ORDER]: order, ...rest } = own;
  // Whether the card picker lists the other says nothing about this one.
  const out = laid({ ...without(base, "picker"), tangram, extends: from }, rest);
  for (const key of NAMED) {
    if (!isNode(rest[key])) continue;
    const named = laid(base[key], rest[key]);
    if (Object.keys(named).length) out[key] = named;
    else delete out[key];
  }
  if (isNode(out.variants)) out.variants = inOrder(out.variants, order);
  if (alike(base.render, rest.render)) out.render = laidOptions(base.render, rest.render as Node);
  return out;
}

/** What a mapping says that another does not; `keep` is said even where it is the same. */
function apart(whole: unknown, base: unknown, keep: unknown): Node {
  const [to, from, said] = [whole, base, keep].map((node) => (isNode(node) ? node : {})) as [
    Node,
    Node,
    Node,
  ];
  const out: Node = {};
  for (const [key, value] of Object.entries(to))
    if (Object.hasOwn(said, key) || !Object.hasOwn(from, key) || !same(value, from[key]))
      out[key] = value;
  for (const key of Object.keys(from)) if (!Object.hasOwn(to, key)) out[key] = null;
  for (const [key, value] of Object.entries(said))
    if (value === null && !Object.hasOwn(to, key)) out[key] = null;
  return out;
}

/**
 * What to write for a whole tangram that extends another: only what differs. `keep` is what was
 * written before: a line that says what the other says too stays, as its writer put it there.
 */
export function difference(whole: Node, base: Node, keep?: Node): Node {
  const { tangram, extends: from, picker, ...rest } = whole;
  const out: Node = { tangram, extends: from, ...(picker !== undefined && { picker }) };
  const top = (node: Node | undefined): Node =>
    Object.fromEntries(
      Object.entries(node ?? {}).filter(
        ([key]) => ![...OWN, ...NAMED, ORDER, "render"].includes(key),
      ),
    );
  Object.assign(out, apart(top(rest), top(base), top(keep)));
  for (const key of NAMED) {
    const named = apart(rest[key], base[key], keep?.[key]);
    if (Object.keys(named).length) out[key] = named;
  }
  const names = namesOf(rest.variants);
  const laidOut = laid(base.variants, isNode(out.variants) ? out.variants : {});
  const said = keep?.[ORDER];
  if (said !== undefined && same(namesOf(inOrder(laidOut, said)), names)) out[ORDER] = said;
  else if (!same(namesOf(laidOut), names)) out[ORDER] = names;
  if (!alike(base.render, rest.render)) out.render = rest.render;
  else {
    const said = isNode(keep?.render) ? keep.render : {};
    const options = apart(rest.render, base.render, said);
    for (const [key, value] of Object.entries(options))
      if (isBlock(key, value) && isBlock(key, base.render[key]))
        options[key] = apart(value, base.render[key], said[key]);
    if (Object.keys(options).length) out.render = options;
  }
  return out;
}

/** One thing a tangram says otherwise than the one it extends. */
export interface Change {
  /** Where it is; `top` for the tangram's own, such as its description. */
  in: "params" | "slots" | "variants" | "render" | "top";
  name: string;
  how: "changed" | "added" | "removed";
}

const PLACES = ["render", "params", "slots", "variants"] as const;

/** Everything a whole tangram says otherwise than the whole one it extends. */
export function changesOf(whole: Node, base: Node): Change[] {
  const own = difference(whole, base);
  const how = (name: string, to: Node, from: unknown): Change["how"] =>
    to[name] === null ? "removed" : isNode(from) && Object.hasOwn(from, name) ? "changed" : "added";
  const swapped = own.render !== undefined && !alike(base.render, whole.render);
  return [
    ...PLACES.flatMap((place) =>
      isNode(own[place]) && !(place === "render" && swapped)
        ? Object.keys(own[place]).map((name) => ({
            in: place,
            name,
            how: how(name, own[place] as Node, base[place]),
          }))
        : [],
    ),
    ...Object.keys(own)
      .filter((name) => !OWN.includes(name) && !(PLACES as readonly string[]).includes(name))
      .concat(swapped ? ["render"] : [])
      .map((name) => ({
        in: "top" as const,
        name,
        how: name === ORDER ? "changed" : how(name, own, base),
      })),
  ];
}

/** The whole tangram with one change taken back. */
export function putBack(whole: Node, base: Node, change: Pick<Change, "in" | "name">): Node {
  const back = (to: Node, from: Node, name: string): Node => {
    if (Object.hasOwn(from, name)) return { ...to, [name]: from[name] };
    return without(to, name);
  };
  if (change.name === ORDER && change.in === "top" && isNode(whole.variants))
    return { ...whole, variants: inOrder(whole.variants, namesOf(base.variants)) };
  if (change.in === "top") return back(whole, base, change.name);
  const [to, from] = [whole, base].map((node) => (isNode(node[change.in]) ? node[change.in] : {}));
  const next = back(to as Node, from as Node, change.name);
  if (Object.keys(next).length) return { ...whole, [change.in]: next };
  return without(whole, change.in);
}

export const extendsOf = (entry: RegistryEntry | undefined): unknown =>
  isNode(entry?.definition) ? entry.definition.extends : undefined;

/** The plain name of a shipped tangram: `light` of `std_light`. */
export const plainName = (id: string): string =>
  id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;

/** Whether this is `light` over `std_light`, changed or not. */
export const isStandard = (id: string, definition: unknown): boolean =>
  isNode(definition) && definition.extends === PREFIX + id;

/**
 * Whether this is an original, `std_light`, that `light` stands for: it works everywhere, but
 * nothing offers it. One whose plain name is someone's own tangram is offered as it is.
 */
export const isOriginal = (id: string, tangrams: Tangrams): boolean =>
  id.startsWith(PREFIX) && extendsOf(tangrams[plainName(id)]) === id;

/**
 * Whether it is to choose where a tangram is picked: the library's `light` while nobody changed it,
 * and from then on both yours and the original, so that the library always has everything.
 */
export const isChoosable = (id: string, tangrams: Tangrams): boolean =>
  !isRetired(id, tangrams) &&
  !(isOriginal(id, tangrams) && tangrams[plainName(id)]?.origin === "standard");

/** The tangrams that Home Assistant's own pickers offer, by id: each name once. */
export const offeredIn = (tangrams: Tangrams): string[] =>
  Object.keys(tangrams)
    .filter((id) => !isOriginal(id, tangrams) && !isRetired(id, tangrams))
    .sort();

/** Whether the library has it for those who use it, and offers it no more. */
export const isRetired = (id: string, tangrams: Tangrams): boolean =>
  ["shipped", "standard"].includes(tangrams[id]?.origin ?? "") &&
  retiredIn(id, tangrams) !== undefined;

/** With the standard tangrams it holds by their plain names, so a changed `light` is in `room` too. */
function byPlainName(value: unknown, tangrams: Tangrams): unknown {
  if (Array.isArray(value)) {
    const next = value.map((item) => byPlainName(item, tangrams));
    return next.some((item, i) => item !== value[i]) ? next : value;
  }
  if (!isNode(value)) return value;
  let next = value;
  for (const [key, child] of Object.entries(value)) {
    const changed =
      key === "tangram" && value.type === "tangram" && isOriginal(String(child), tangrams)
        ? plainName(String(child))
        : byPlainName(child, tangrams);
    if (changed === child) continue;
    if (next === value) next = { ...value };
    next[key] = changed;
  }
  return next;
}

/** The whole tangram that one of these names extends, as it is laid under the other. */
export function baseOf(name: unknown, tangrams: Tangrams): Node | undefined {
  const id = typeof name === "string" ? idOf(name, tangrams) : undefined;
  const entry = id === undefined ? undefined : tangrams[id];
  if (!entry || entry.problem || !isNode(entry.definition)) return undefined;
  if (entry.origin !== "shipped") return entry.definition;
  return byPlainName(entry.definition, tangrams) as Node;
}

/** What to write for a whole tangram: all of it, or what differs from the one it extends. */
export function written(whole: Node, tangrams: Tangrams, keep?: Node): Node {
  const base = whole.extends === undefined ? undefined : baseOf(whole.extends, tangrams);
  return base ? difference(whole, base, keep) : whole;
}

/** A whole tangram's own changes, over what it extends as that is now. */
export function rebased(whole: Node, before: Tangrams, now: Tangrams): Node {
  const { definition, problem } = wholeOf(written(whole, before), now);
  return problem ? whole : definition;
}

/** The whole tangram for what was written; without what it extends, `problem` says why. */
export function wholeOf(own: Node, tangrams: Tangrams): { definition: Node; problem?: string } {
  const newer = tooNew(own);
  if (newer) return { definition: own, problem: newer };
  if (own.extends === undefined) return { definition: own };
  const id = typeof own.extends === "string" ? idOf(own.extends, tangrams) : undefined;
  const name = String(own.extends);
  if (id === undefined)
    return { definition: own, problem: `it extends ${name}, and there is no such tangram` };
  if (id === own.tangram) return { definition: own, problem: "it extends itself" };
  const base = baseOf(id, tangrams);
  if (!base)
    return { definition: own, problem: `it extends ${name}, which has an error of its own` };
  return { definition: merge(base, ownByNewNames(own, oldNames(id, tangrams))) };
}

/**
 * The registry as it was sent, made whole: each tangram with what it extends in it, and each
 * standard one under its plain name too, where that name is free. It is not where a file that is
 * for it cannot be read: its cards say so, rather than quietly showing the standard one.
 */
export function complete(
  sent: Tangrams,
  aliases: Record<string, string> = {},
  unread: readonly { file: string; message: string; tangram?: string }[] = [],
  history: History = {},
): Tangrams {
  const raw: Tangrams = {
    ...sent,
    [ALIASES]: oldTangrams(history, sent, aliases),
    [HISTORY]: history,
  };
  for (const [id, { origin }] of Object.entries(sent)) {
    const plain = plainName(id);
    if (origin !== "shipped" || plain === id) continue;
    if (Object.hasOwn(sent, plain) || Object.hasOwn(aliases, plain)) continue;
    const broken = unread.find(({ tangram }) => tangram === plain);
    if (broken) {
      raw[plain] = {
        file: broken.file,
        origin: "file",
        writable: false,
        problem: broken.message,
        definition: undefined,
      };
      continue;
    }
    raw[plain] = {
      file: `Standard: ${plain}`,
      origin: "standard",
      definition: { tangram: plain, extends: id },
    };
  }
  const out: Tangrams = { ...raw };
  const done = new Set<string>();
  const visit = (id: string, stack: string[]): void => {
    if (done.has(id)) return;
    const { definition } = raw[id]!;
    if (isNode(definition) && (definition.extends ?? definition.min_version) !== undefined) {
      const from = typeof definition.extends === "string" && idOf(definition.extends, raw);
      const loop = from && [...stack, id].includes(from);
      if (from && !loop) visit(from, [...stack, id]);
      out[id] = {
        ...raw[id]!,
        ...(from && out[from]?.earlier && { earlier: true }),
        ...(loop
          ? { problem: `it extends itself, through ${[...stack, id, from].join(" → ")}` }
          : wholeOf(definition, out)),
      };
    }
    done.add(id);
  };
  for (const id of Object.keys(raw)) visit(id, []);
  return out;
}

/** The registry once someone's own tangram is deleted, where a standard one then has its name. */
export function withoutOwn(id: string, tangrams: Tangrams): Tangrams | undefined {
  const standard = PREFIX + id;
  if (!Object.hasOwn(tangrams, standard) || tangrams[standard]!.origin !== "shipped")
    return undefined;
  return withChanged(tangrams, id, {
    file: `Standard: ${id}`,
    origin: "standard",
    ...wholeOf({ tangram: id, extends: standard }, tangrams),
  });
}

/** The registry with one tangram changed, and those that extend it, at any depth, with it. */
export function withChanged(tangrams: Tangrams, id: string, entry: RegistryEntry): Tangrams {
  const next: Tangrams = { ...tangrams, [id]: entry };
  const follow = (changed: string, seen: string[]): void => {
    for (const [other, one] of Object.entries(tangrams)) {
      const from = extendsOf(one);
      if (seen.includes(other) || typeof from !== "string" || one.problem) continue;
      if (idOf(from, tangrams) !== changed) continue;
      next[other] = { ...one, ...wholeOf(written(one.definition as Node, tangrams), next) };
      follow(other, [...seen, other]);
    }
  };
  follow(id, [id]);
  return next;
}
