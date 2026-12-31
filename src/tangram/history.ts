import { isNode, type Node } from "../schema/check";
import { renameParam, renameSlot } from "./rename";
import { idOf, type Tangrams } from "./resolve";

// What the library's tangrams were called before, and which of them it no longer offers
// (custom_components/tangram_studio/shipped/history.yaml). From 1.0 nothing of the library's stops
// working before the next major version (src/names.test.ts): a new name keeps the old one here, and
// dashboards and people's own tangrams follow it by themselves.

const KINDS = ["params", "slots", "variants"] as const;
type Kind = (typeof KINDS)[number];

/** By plain names, `light` for `std_light`; a tangram by the name it has now. */
export interface History {
  /** Old names of tangrams, and what each is now. */
  tangrams?: Record<string, string>;
  /** Tangrams that work but are not offered any more, and what to use instead, if anything. */
  retired?: Record<string, string | null>;
  /** Old names of a tangram's inputs, and what each is now; and of its slots and its variants. */
  params?: Record<string, Record<string, string>>;
  slots?: Record<string, Record<string, string>>;
  variants?: Record<string, Record<string, string>>;
}

/** The library's history, beside the tangrams. Not a key like the others, as the old names. */
export const HISTORY = Symbol("history");

const PREFIX = "std_";

/** The old names of the library's tangrams, plain and `std_`, over the ones people gave. */
export function oldTangrams(
  { tangrams = {} }: History,
  sent: Tangrams,
  given: Readonly<Record<string, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [from, to] of Object.entries(tangrams)) {
    out[PREFIX + from] = PREFIX + to;
    // Someone's own of that name is theirs, and stays what a card means by it.
    if (!Object.hasOwn(sent, from)) out[from] = given[to] ?? to;
  }
  return { ...out, ...given };
}

/** The library's tangrams that this one is made from, itself among them, by plain name. */
function fromLibrary(id: string, tangrams: Tangrams): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let at: string | undefined = id; at !== undefined && !seen.has(at);) {
    seen.add(at);
    const entry: Tangrams[string] | undefined = tangrams[at];
    if (entry?.origin === "shipped") out.push(at.slice(PREFIX.length));
    const from: unknown = isNode(entry?.definition) ? entry.definition.extends : undefined;
    at = typeof from === "string" ? idOf(from, tangrams) : undefined;
  }
  return out;
}

export type OldNames = Record<Kind, Readonly<Record<string, string>>>;
const NONE: OldNames = { params: {}, slots: {}, variants: {} };

/** What a tangram's inputs, slots and variants were called before, and are now. */
export function oldNames(id: string, tangrams: Tangrams): OldNames {
  const history = tangrams[HISTORY];
  if (!history || !KINDS.some((kind) => history[kind])) return NONE;
  const names = fromLibrary(id, tangrams);
  const definition = tangrams[id]?.definition;
  const of = (kind: Kind): Record<string, string> => {
    const now = isNode(definition) && isNode(definition[kind]) ? definition[kind] : {};
    return Object.fromEntries(
      names
        .flatMap((name) => Object.entries(history[kind]?.[name] ?? {}))
        .filter(([old]) => !Object.hasOwn(now, old)),
    );
  };
  return { params: of("params"), slots: of("slots"), variants: of("variants") };
}

/**
 * What a version of the library's from before a rename still calls its inputs and slots, by the
 * names of now: a newer card that uses it gives those.
 */
export function namesBefore(id: string, tangrams: Tangrams): Omit<OldNames, "variants"> {
  const definition = tangrams[id]?.definition;
  const names = fromLibrary(id, tangrams);
  const of = (kind: "params" | "slots"): Record<string, string> => {
    const here = isNode(definition) && isNode(definition[kind]) ? definition[kind] : {};
    return Object.fromEntries(
      names
        .flatMap((name) => Object.entries(tangrams[HISTORY]?.[kind]?.[name] ?? {}))
        .filter(([old, now]) => Object.hasOwn(here, old) && !Object.hasOwn(here, now))
        .map(([old, now]) => [now, old]),
    );
  };
  return { params: of("params"), slots: of("slots") };
}

/** What a use gives, by the names of now. One that is given by both names keeps the new one's. */
export function byNewNames<T>(
  given: Record<string, T>,
  old: Readonly<Record<string, string>>,
  said?: (from: string, to: string) => void,
): Record<string, T> {
  if (!Object.keys(given).some((name) => Object.hasOwn(old, name))) return given;
  const out: Record<string, T> = {};
  for (const [name, value] of Object.entries(given)) {
    const to = Object.hasOwn(old, name) ? old[name]! : name;
    if (to !== name) said?.(name, to);
    if (to === name || !Object.hasOwn(given, to)) out[to] = value;
  }
  return out;
}

/** What someone's own says over the library's, by the names that has now. */
export function ownByNewNames(own: Node, old: OldNames): Node {
  let out = own;
  const each = (kind: "params" | "slots", rename: typeof renameParam): void => {
    for (const [from, to] of Object.entries(old[kind])) {
      const all = isNode(out[kind]) ? out[kind] : {};
      const said = [to, from].find((name) => Object.hasOwn(all, name));
      const rest = Object.fromEntries(Object.entries(all).filter(([name]) => name !== to));
      // Its own may only read it, so it is declared for as long as it is renamed.
      out = rename(
        { ...out, [kind]: { ...rest, [from]: said === undefined ? {} : all[said] } },
        from,
        to,
      );
      if (said !== undefined) continue;
      const left = { ...(out[kind] as Node) };
      delete left[to];
      out = { ...out, [kind]: left };
      if (!Object.keys(left).length) delete out[kind];
    }
  };
  each("params", renameParam);
  each("slots", renameSlot);
  if (!Object.keys(old.variants).length) return out;
  const now = (name: unknown): unknown =>
    typeof name === "string" && Object.hasOwn(old.variants, name) ? old.variants[name] : name;
  return {
    ...out,
    ...(isNode(out.variants) && { variants: byNewNames(out.variants, old.variants) }),
    ...(Array.isArray(out.variant_order) && { variant_order: out.variant_order.map(now) }),
    ...(out.thumbnail !== undefined && { thumbnail: now(out.thumbnail) }),
  };
}

/**
 * The library's tangram this one is made from, or is, if the library no longer offers it: it works
 * until the next major version. With what to use instead, if there is something.
 */
export function retiredIn(
  id: string,
  tangrams: Tangrams,
): { name: string; instead: string | undefined } | undefined {
  const { retired } = tangrams[HISTORY] ?? {};
  if (!retired) return undefined;
  const name = fromLibrary(id, tangrams).find((one) => Object.hasOwn(retired, one));
  return name === undefined ? undefined : { name, instead: retired[name] ?? undefined };
}
