import { isNode, type Node } from "../schema/check";
import { foundName, isLive } from "../schema/found";
import { idOf, type Tangrams } from "../tangram/resolve";

// Which tangrams something uses, by name: written out (`tangram: light`), or given through a
// parameter. A card may take the name of a part as a parameter (`tangram: { $param: open }`), so
// what that parameter offers is used too, and so is what is given to it elsewhere, also through a
// card in between that passes its own parameter on.

export const INSTANCES = ["custom:tangram-card", "custom:tangram-badge", "custom:tangram"];

/** Whether something names a tangram to put here. */
export const isInstance = (node: Node): boolean =>
  node.type === "tangram" || INSTANCES.includes(String(node.type));

/**
 * Whether something uses a tangram: one put here, or a pop-up that an action opens, as
 * `{ action: popup, tangram: room }` or under `tangram_popup` in an action of any other card.
 */
export const isUse = (node: Node, key?: string): boolean =>
  isInstance(node) || node.action === "popup" || key === "tangram_popup";

/**
 * Of each tangram, where in its parameters the names of tangrams stand: `open`, or `controls.part`
 * for a field of a list's items.
 */
type Naming = ReadonlyMap<string, ReadonlySet<string>>;
/** Where in the parameters each loop's items come from. */
type Loops = Readonly<Record<string, string | undefined>>;

interface Found {
  names: Set<string>;
  /** As in `Naming`, of the tangram looked at. */
  places: Set<string>;
}
const isLoop = (node: Node): boolean => "$each" in node || "$find" in node;

interface Known {
  naming: Naming;
  tangrams: Tangrams;
}

const step = (from: string | undefined, fields: readonly string[]): string | undefined =>
  from === undefined ? undefined : [from, ...fields].join(".");

/** Where in the parameters `{ $item: name.field }` reads, or undefined if from none. */
function placeOf(item: unknown, loops: Loops): string | undefined {
  if (typeof item !== "string") return undefined;
  const [name, ...fields] = item.split(".");
  return step(loops[name!], fields);
}

/** The loops inside a `$each` or a `$find`. */
function inside(node: Node, loops: Loops): Loops {
  const source = node.$each ?? node.$find;
  // Entities, which name no tangram.
  if (isLive(node)) return { ...loops, [String(node.as ?? foundName(node))]: undefined };
  const { as } = node;
  const path = isNode(source) ? source.$item : undefined;
  const from = typeof source === "string" ? source : placeOf(path, loops);
  const name = as ?? (typeof path === "string" ? path.split(".").at(-1) : source);
  return { ...loops, [String(name)]: from };
}

/** The names at `fields` in a value, or the parameters they come from. */
function named(value: unknown, fields: readonly string[], loops: Loops, found: Found): void {
  if (Array.isArray(value)) {
    for (const item of value) named(item, fields, loops, found);
  } else if (typeof value === "string") {
    if (!fields.length) found.names.add(value);
  } else if (isNode(value)) {
    if (typeof value.$param === "string") found.places.add(step(value.$param, fields)!);
    else if ("$item" in value) {
      const place = step(placeOf(value.$item, loops), fields);
      if (place !== undefined) found.places.add(place);
      named(value.default, fields, loops, found);
    } else if (isLoop(value)) {
      named(value.render, fields, inside(value, loops), found);
      named(value.default, fields, loops, found);
    } else if ("$if" in value) named(value.render, fields, loops, found);
    else if (fields.length) named(value[fields[0]!], fields.slice(1), loops, found);
  }
}

/** The places in an instance's parameters that name tangrams. */
function placesFor(tangram: unknown, { naming, tangrams }: Known): string[] {
  if (typeof tangram === "string") return [...(naming.get(idOf(tangram, tangrams) ?? "") ?? [])];
  // One chosen by a parameter may be any of them.
  return [...new Set([...naming.values()].flatMap((places) => [...places]))];
}

function visit(
  value: unknown,
  loops: Loops,
  found: Found,
  known: Known | undefined,
  key?: string,
): void {
  if (Array.isArray(value)) {
    for (const item of value) visit(item, loops, found, known);
    return;
  }
  if (!isNode(value)) return;
  if (isLoop(value)) {
    visit(value.render, inside(value, loops), found, known);
    visit(value.default, loops, found, known);
    return;
  }
  if (isUse(value, key) && value.tangram !== undefined) {
    named(value.tangram, [], loops, found);
    if (known && isNode(value.params))
      for (const place of placesFor(value.tangram, known)) {
        const [param, ...fields] = place.split(".");
        named(value.params[param!], fields, loops, found);
      }
  }
  for (const [name, child] of Object.entries(value)) visit(child, loops, found, known, name);
}

const nothing = (): Found => ({ names: new Set(), places: new Set() });
const namings = new WeakMap<Tangrams, Naming>();

function namingOf(tangrams: Tangrams): Naming {
  const before = namings.get(tangrams);
  if (before) return before;
  const naming = new Map<string, Set<string>>();
  // Again until nothing is added: a card passes its parameter to one that is read after it. A
  // tangram cannot hold itself, so there are no more rounds than tangrams.
  for (let round = Object.keys(tangrams).length, more = true; more && round >= 0; round--) {
    more = false;
    for (const [id, { definition }] of Object.entries(tangrams)) {
      if (!isNode(definition)) continue;
      const found = nothing();
      visit(definition.render, {}, found, { naming, tangrams });
      if (found.places.size === (naming.get(id)?.size ?? 0)) continue;
      naming.set(id, found.places);
      more = true;
    }
  }
  namings.set(tangrams, naming);
  return naming;
}

/**
 * The tangrams named anywhere inside; with the registry, what is given to a parameter that names
 * one too.
 */
export function mentions(value: unknown, tangrams?: Tangrams): Set<string> {
  const found = nothing();
  visit(value, {}, found, tangrams && { naming: namingOf(tangrams), tangrams });
  return found.names;
}

/** The parameter, or the field of a list's items, at a place. */
function paramAt(params: unknown, place: string): unknown {
  const [name, ...fields] = place.split(".");
  let param = isNode(params) ? params[name!] : undefined;
  while (isNode(param) && isNode(param.of) && typeof param.of.type === "string") param = param.of;
  for (const field of fields) {
    param = isNode(param) && isNode(param.of) ? param.of[field] : undefined;
  }
  return param;
}

const used = new WeakMap<Tangrams, Map<string, Set<string>>>();

/** The names a tangram uses: in its render, and as what its parameters offer and default to. */
export function namesOfTangram(id: string, tangrams: Tangrams): ReadonlySet<string> {
  const all = used.get(tangrams) ?? new Map<string, Set<string>>();
  used.set(tangrams, all);
  const before = all.get(id);
  if (before) return before;
  const definition = tangrams[id]?.definition;
  const found = nothing();
  if (isNode(definition)) {
    const { params, render } = definition;
    // What an input is when left out may be an action that opens one.
    for (const name of mentions([render, params], tangrams)) found.names.add(name);
    for (const place of namingOf(tangrams).get(id) ?? []) {
      const param = paramAt(params, place);
      if (isNode(param)) named([param.options, param.default], [], {}, found);
      const [list, ...fields] = place.split(".");
      const whole = isNode(params) ? params[list!] : undefined;
      if (isNode(whole)) named(whole.default, fields, {}, found);
    }
  }
  all.set(id, found.names);
  return found.names;
}

/** Those, and what its variants put in its slots and give its parameters. */
export function namesWithVariants(id: string, tangrams: Tangrams): Set<string> {
  const definition = tangrams[id]?.definition;
  const variants = isNode(definition) && isNode(definition.variants) ? definition.variants : {};
  const uses = Object.values(variants)
    .filter(isNode)
    .map(({ params, slots }) => ({ type: "tangram", tangram: id, params, slots }));
  const names = mentions(uses, tangrams);
  names.delete(id);
  return new Set([...namesOfTangram(id, tangrams), ...names]);
}

/** Tangrams that are not (or not yet) in the registry, as one. */
export const asTangrams = (definitions: readonly Node[]): Tangrams =>
  Object.fromEntries(
    definitions.map((definition) => [
      String(definition.tangram),
      { file: String(definition.tangram), definition },
    ]),
  );

/** The names at `fields` in a value, given others; what comes from a parameter stays. */
function otherNames(
  value: unknown,
  fields: readonly string[],
  to: (name: string) => string,
): unknown {
  if (Array.isArray(value)) return value.map((item) => otherNames(item, fields, to));
  if (typeof value === "string") return fields.length ? value : to(value);
  if (!isNode(value)) return value;
  if ("$find" in value)
    return {
      ...value,
      render: otherNames(value.render, fields, to),
      ...("default" in value && { default: otherNames(value.default, fields, to) }),
    };
  const key =
    "$item" in value ? "default" : "$each" in value || "$if" in value ? "render" : fields[0];
  if (key === undefined || !(key in value)) return value;
  return {
    ...value,
    [key]: otherNames(value[key], key === fields[0] ? fields.slice(1) : fields, to),
  };
}

/**
 * A definition with other names for the tangrams it uses, also where its parameters offer them or a
 * use gives them. `tangrams` holds it, and those it uses, under their names from before.
 */
export function withNames(
  definition: Node,
  tangrams: Tangrams,
  renames: Readonly<Record<string, string>>,
): Node {
  const to = (name: string): string => (Object.hasOwn(renames, name) ? renames[name]! : name);
  const known = { naming: namingOf(tangrams), tangrams };
  const id = String(definition.tangram);
  const given = (tangram: unknown, params: Node): Node => {
    const out = { ...params };
    for (const place of placesFor(tangram, known)) {
      const [param, ...fields] = place.split(".");
      if (param! in out) out[param!] = otherNames(out[param!], fields, to);
    }
    return out;
  };
  const renamed = (value: unknown, key?: string): unknown => {
    if (Array.isArray(value)) return value.map((item) => renamed(item));
    if (!isNode(value)) return value;
    const out = Object.fromEntries(
      Object.entries(value).map(([name, item]) => [name, renamed(item, name)]),
    );
    if (!isUse(value, key) || value.tangram === undefined) return out;
    out.tangram = otherNames(value.tangram, [], to);
    if (isNode(out.params)) out.params = given(value.tangram, out.params);
    return out;
  };
  const offering = (param: unknown, fields: readonly string[]): unknown => {
    if (!isNode(param)) return param;
    const out = { ...param };
    if (param.default !== undefined) out.default = otherNames(param.default, fields, to);
    if (!fields.length && param.options !== undefined)
      out.options = otherNames(param.options, [], to);
    if (isNode(param.of)) {
      if (typeof param.of.type === "string") out.of = offering(param.of, fields);
      else if (fields.length)
        out.of = { ...param.of, [fields[0]!]: offering(param.of[fields[0]!], fields.slice(1)) };
    }
    return out;
  };
  const out = renamed(definition) as Node;
  if (isNode(out.params)) {
    const params = { ...out.params };
    for (const place of namingOf(tangrams).get(id) ?? []) {
      const [param, ...fields] = place.split(".");
      if (param! in params) params[param!] = offering(params[param!], fields);
    }
    out.params = params;
  }
  if (isNode(out.variants)) {
    out.variants = Object.fromEntries(
      Object.entries(out.variants).map(([title, variant]) => [
        title,
        isNode(variant) && isNode(variant.params)
          ? { ...variant, params: given(id, variant.params) }
          : variant,
      ]),
    );
  }
  return out;
}
