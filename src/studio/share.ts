import { Document, parseAllDocuments } from "yaml";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { wholeOf, without } from "../tangram/extend";
import { idOf, type Tangrams } from "../tangram/resolve";
import { bind, getAt, setAt, setParam, unique, type Path } from "./draft";
import { mocksOf, placeOf } from "./mock";
import { asTangrams, namesOfTangram, namesWithVariants, withNames } from "./named";
import { same } from "./yaml-text";

// Export and import of tangrams, to share them with other people (S14). What is shared is the
// template, not the house it was made in: entity ids are taken out. A parameter's default that
// names one is dropped; one written into the render becomes a parameter, or a placeholder that
// whoever imports it fills in; variants keep working with neutral ids and made-up states.

const OPTIONS = { version: "1.1", merge: true, uniqueKeys: true } as const;

/** Home Assistant's entity platforms (`homeassistant.const.Platform`, 2026.11) and its helpers. */
const DOMAINS = new Set([
  ...["ai_task", "air_quality", "alarm_control_panel", "assist_satellite", "binary_sensor"],
  ...["button", "calendar", "camera", "climate", "conversation", "cover", "date", "datetime"],
  ...["device_tracker", "event", "fan", "geo_location", "humidifier", "image"],
  ...["image_processing", "infrared", "lawn_mower", "light", "lock", "media_player", "notify"],
  ...["number", "radio_frequency", "remote", "scene", "select", "sensor", "siren", "stt"],
  ...["switch", "text", "time", "todo", "tts", "update", "vacuum", "valve", "wake_word"],
  ...["water_heater", "weather"],
  ...["automation", "counter", "group", "input_boolean", "input_button", "input_datetime"],
  ...["input_number", "input_select", "input_text", "person", "plant", "proximity"],
  ...["schedule", "script", "sun", "timer", "zone"],
]);

/** Keys whose text names something other than an entity, such as an action (`light.turn_on`). */
const NOT_ENTITIES = new Set([
  ...["action", "service", "perform_action", "tangram", "type", "icon", "condition"],
  ...["$param", "$slot", "$each", "$find", "$if", "$item", "as"],
]);

const WHOLE = /^([a-z][a-z0-9_]*)\.[a-z0-9_]+$/;

// After a word or a dot, it is part of something else, except in `states.light.x`; after `${`, it is a
// repeated item's field.
const INSIDE = new RegExp(
  `(?<!\\w|\\$\\{)(?:(?<!\\.)|(?<=\\bstates\\.))(${[...DOMAINS].join("|")})\\.[a-z0-9_]+(?![\\w(])`,
  "g",
);

export const isEntityId = (text: string): boolean => {
  const match = WHOLE.exec(text);
  return match !== null && DOMAINS.has(match[1]!);
};

/** The entity ids written inside a text, such as a template. */
export const idsInText = (text: string): string[] =>
  [...text.matchAll(INSIDE)].filter((m) => DOMAINS.has(m[1]!)).map((m) => m[0]);

const domainOf = (id: string): string => id.split(".")[0]!;

/** The token a placeholder is written as, alone or inside a text. */
export const fillToken = (name: string): string => `<fill:${name}>`;
const FILL = /<fill:([a-z][a-z0-9_]*)>/g;

/** A tangram and every tangram it uses, at any depth, the one asked for first. */
export function bundleOf(id: string, tangrams: Tangrams): Node[] {
  const order: string[] = [];
  const visit = (name: string): void => {
    const found = idOf(name, tangrams);
    if (found === undefined || order.includes(found)) return;
    const { definition } = tangrams[found]!;
    if (!isNode(definition)) return;
    order.push(found);
    // Variants may put tangrams in slots, and they go along.
    for (const used of namesWithVariants(found, tangrams)) visit(used);
  };
  visit(id);
  return order.map((one) => alone(tangrams[one]!.definition as Node));
}

/** Whole, so that it is the same wherever it is taken: what it extended is in it. */
const alone = (definition: Node): Node => without(definition, "extends");

export interface Found {
  tangram: string;
  /** From the top of the definition. */
  path: Path;
  id: string;
  /**
   * `default`: a parameter's default, dropped. `fixed`: a whole value, to become a parameter or a
   * placeholder. `text`: inside a text such as a template, to become a placeholder.
   */
  kind: "default" | "fixed" | "text";
}

function walk(value: unknown, path: Path, visit: (text: string, path: Path) => void): void {
  if (typeof value === "string") visit(value, path);
  else if (Array.isArray(value)) value.forEach((item, i) => walk(item, [...path, i], visit));
  else if (isNode(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (NOT_ENTITIES.has(key) && typeof item === "string") continue;
      walk(item, [...path, key], visit);
    }
  }
}

/** The entity ids a definition names outside its variants, which are dealt with on their own. */
export function findIds(definition: Node): Found[] {
  const tangram = String(definition.tangram);
  const found: Found[] = [];
  for (const [key, value] of Object.entries(definition)) {
    if (key === "variants" || key === "tangram") continue;
    walk(value, [key], (text, path) => {
      const isDefault = path[0] === "params" && path[2] === "default";
      if (isEntityId(text)) {
        found.push({ tangram, path, id: text, kind: isDefault ? "default" : "fixed" });
      } else {
        for (const id of idsInText(text)) {
          found.push({ tangram, path, id, kind: isDefault ? "default" : "text" });
        }
      }
    });
  }
  return found;
}

/** Whether a fixed id can become a parameter: in the render of a tangram nothing else here uses. */
export function canBeParam(found: Found, bundle: readonly Node[]): boolean {
  if (found.kind !== "fixed" || found.path[0] !== "render") return false;
  const tangrams = asTangrams(bundle);
  return !Object.keys(tangrams).some(
    (other) => other !== found.tangram && namesOfTangram(other, tangrams).has(found.tangram),
  );
}

/** What to do with a fixed id, keyed by `keyOf`, or with a user id, keyed by `userKey`. */
export type Choice = "param" | "fill" | "keep";
export const userKey = (id: string): string => `user:${id}`;

/** What a placeholder is filled with: an entity of a domain (any, if empty), or a user. */
export type Fill = { kind: "entity"; domain: string } | { kind: "user" };

/** Maps the user ids of `user` conditions, wherever they are. */
function mapUsers(value: unknown, to: (id: string) => string): unknown {
  if (Array.isArray(value)) return value.map((item) => mapUsers(item, to));
  if (!isNode(value)) return value;
  const out = Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, mapUsers(item, to)]),
  );
  if (value.condition === "user" && Array.isArray(value.users)) {
    out.users = value.users.map((id) => (typeof id === "string" ? to(id) : id));
  }
  return out;
}

/** The user ids that `user` conditions name, in a tangram or anywhere in a bundle. */
export function usersIn(value: unknown): string[] {
  const found = new Set<string>();
  mapUsers(value, (id) => (found.add(id), id));
  return [...found];
}
export const keyOf = (found: Found): string => `${found.tangram}:${found.path.join(".")}`;

interface Names {
  fills: Map<string, string>;
  users: Map<string, string>;
  neutral: Map<string, string>;
}

const named = (map: Map<string, string>, id: string, make: (n: number) => string): string => {
  let name = map.get(id);
  if (name === undefined) {
    const domain = domainOf(id);
    const n = [...map.keys()].filter((other) => domainOf(other) === domain).length + 1;
    name = make(n);
    map.set(id, name);
  }
  return name;
};

const fillName = (names: Names, id: string): string =>
  named(names.fills, id, (n) => `${domainOf(id)}_${n}`);
const neutralId = (names: Names, id: string): string =>
  named(names.neutral, id, (n) => `${domainOf(id)}.example_${n}`);

const replaceIds = (text: string, to: (id: string) => string): string =>
  isEntityId(text)
    ? to(text)
    : text.replace(INSIDE, (m, d: string) => (DOMAINS.has(d) ? to(m) : m));

function mapStrings(value: unknown, to: (text: string) => string): unknown {
  if (typeof value === "string") return to(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, to));
  if (isNode(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        NOT_ENTITIES.has(key) && typeof item === "string" ? item : mapStrings(item, to),
      ]),
    );
  }
  return value;
}

const titleCase = (domain: string): string =>
  domain.charAt(0).toUpperCase() + domain.slice(1).replaceAll("_", " ");

/** A variant's made-up states, laid over the real ones so they look the same without them. */
function neutralStates(
  variant: Node,
  names: Names,
  real: Hass["states"],
  inParams: readonly string[],
): Node | undefined {
  const given = isNode(variant.states) ? variant.states : {};
  const mocks = mocksOf(given, real);
  const ids = new Set([...Object.keys(given), ...inParams.filter((id) => real[id])]);
  if (ids.size === 0) return undefined;
  const out: Node = {};
  for (const id of ids) {
    const mock = mocks[id];
    const entity = real[id];
    const neutral = neutralId(names, id);
    if (mock?.missing || (!entity && !mock)) {
      out[neutral] = mock?.missing ? "missing" : (given[id] ?? "missing");
      continue;
    }
    const attributes: Node = { ...entity?.attributes };
    delete attributes.entity_picture;
    // Unset ones say nothing, and make the text long.
    for (const [key, value] of Object.entries(attributes))
      if (value === null) delete attributes[key];
    attributes.friendly_name = `${titleCase(domainOf(id))} ${neutral.split("_").at(-1)}`;
    Object.assign(attributes, mock?.attributes);
    const state: Node = {
      state: mock?.state ?? entity?.state ?? "unknown",
      attributes: mapStrings(attributes, (text) =>
        replaceIds(text, (one) => neutralId(names, one)),
      ),
    };
    if (isNode(given[id]) && typeof given[id].last_changed === "string") {
      state.last_changed = given[id].last_changed;
    }
    Object.assign(state, placeOf(mock));
    out[neutral] = state;
  }
  return out;
}

/** A name for a new parameter, after the option it takes over. */
function paramName(path: Path, taken: string[]): string {
  const keys = path.filter((part): part is string => typeof part === "string" && part !== "render");
  const wanted = (keys.at(-1) ?? "entity").replace(/^entity_id$/, "entity");
  return unique(wanted, taken);
}

export interface Exported {
  text: string;
  /** Placeholders, by name, and what each is filled with. */
  fills: Record<string, Fill>;
}

/**
 * The bundle as one text: each tangram a YAML document. `choices` says, for each fixed id, whether
 * it becomes a parameter (where `canBeParam`) or a placeholder, and for each user id whether it is
 * kept or becomes a placeholder; a placeholder is the default.
 */
export function exportBundle(
  bundle: readonly Node[],
  choices: Record<string, Choice>,
  real: Hass["states"],
): Exported {
  const names: Names = { fills: new Map(), users: new Map(), neutral: new Map() };
  const documents = bundle.map((original) => {
    // Each tangram numbers its own made-up entities, so it reads the same whatever goes with it.
    names.neutral = new Map();
    let definition: Node = structuredClone(original);
    const found = findIds(definition);
    const params = isNode(definition.params) ? { ...definition.params } : {};
    const dropped: string[] = [];
    // Defaults that name an entity go; variants that needed one get a neutral id instead.
    for (const { path } of found.filter((one) => one.kind === "default")) {
      const name = String(path[1]);
      const param = params[name];
      if (isNode(param) && "default" in param) {
        dropped.push(name);
        const rest = { ...param };
        delete rest.default;
        params[name] = rest;
      }
    }
    const defaults = Object.fromEntries(
      dropped.map((name) => [name, (getAt(original, ["params", name]) as Node).default]),
    );
    if (Object.keys(params).length) definition.params = params;
    const fills = new Set<string>();
    const asParams = new Map<string, string>();
    const added: Record<string, string> = {};
    // Deepest first, so a path stays good while what is around it changes.
    const rest = found
      .filter((one) => one.kind !== "default")
      .sort((a, b) => b.path.length - a.path.length);
    for (const one of rest) {
      const param =
        one.kind === "fixed" && choices[keyOf(one)] === "param" && canBeParam(one, bundle);
      if (param) {
        let name = asParams.get(one.id);
        if (name === undefined) {
          name = paramName(one.path, Object.keys(definition.params ?? {}));
          asParams.set(one.id, name);
          added[name] = one.id;
          definition = setParam(definition, name, {
            type: "entity",
            domain: domainOf(one.id),
            required: true,
          });
        }
        definition = bind(definition, one.path.slice(1), name);
        continue;
      }
      const text = getAt(definition, one.path);
      if (typeof text !== "string") continue;
      const name = fillName(names, one.id);
      fills.add(name);
      definition = setAt(
        definition,
        one.path,
        one.kind === "fixed"
          ? fillToken(name)
          : text.replace(INSIDE, (m) => (m === one.id ? fillToken(name) : m)),
      );
    }
    if (isNode(definition.variants)) {
      const variants: Node = {};
      for (const [title, variant] of Object.entries(definition.variants)) {
        if (!isNode(variant)) continue;
        const given = isNode(variant.params) ? { ...variant.params } : {};
        for (const [name, value] of Object.entries(defaults)) given[name] ??= value;
        for (const [name, id] of Object.entries(added)) given[name] ??= id;
        const inParams: string[] = [];
        walk([given, variant.slots], [], (text) => {
          if (isEntityId(text)) inParams.push(text);
          else inParams.push(...idsInText(text));
        });
        const next: Node = { ...variant };
        const toNeutral = (text: string) => replaceIds(text, (id) => neutralId(names, id));
        if (Object.keys(given).length) next.params = mapStrings(given, toNeutral);
        if (variant.slots !== undefined) next.slots = mapStrings(variant.slots, toNeutral);
        const states = neutralStates(variant, names, real, inParams);
        if (states) next.states = states;
        else delete next.states;
        variants[title] = next;
      }
      definition.variants = variants;
    }
    // User ids, everywhere: kept, or a placeholder for one of the importer's users.
    const users = new Set<string>();
    definition = mapUsers(definition, (id) => {
      if (choices[userKey(id)] === "keep") return id;
      let name = names.users.get(id);
      if (name === undefined) {
        name = `user_${names.users.size + 1}`;
        names.users.set(id, name);
      }
      users.add(name);
      return fillToken(name);
    }) as Node;
    const domains: Record<string, Fill> = Object.fromEntries([
      ...[...names.fills]
        .filter(([, name]) => fills.has(name))
        .map(([id, name]) => [name, { kind: "entity", domain: domainOf(id) }]),
      ...[...users].map((name) => [name, { kind: "user" }]),
    ]);
    return { definition, domains };
  });
  const fills: Record<string, Fill> = {};
  const text = documents
    .map(({ definition, domains }) => {
      Object.assign(fills, domains);
      // The order a person reads it in, with what needs filling in near the top.
      const { tangram, description, ...rest } = definition;
      const ordered: Node = { tangram };
      if (description !== undefined) ordered.description = description;
      if (Object.keys(domains).length) {
        ordered.fill = Object.fromEntries(
          Object.entries(domains).map(([name, fill]) => [
            name,
            fill.kind === "user" ? { type: "user" } : { domain: fill.domain },
          ]),
        );
      }
      return new Document({ ...ordered, ...rest }, OPTIONS).toString({ lineWidth: 0 });
    })
    .join("---\n");
  return { text, fills };
}

export interface Imported {
  id: string;
  definition: Node;
}

export interface Parsed {
  tangrams: Imported[];
  /** Themes, on their own or with the tangrams that name them. */
  themes: Imported[];
  /** Placeholders to fill in, and what each one wants. */
  fills: Record<string, Fill>;
}

/** What a text to import holds, or why it can't be read. */
export function parseBundle(text: string): Parsed | { error: string } {
  let documents;
  try {
    documents = parseAllDocuments(text, OPTIONS);
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  if (!Array.isArray(documents)) return { error: "There is nothing to import." };
  const tangrams: Imported[] = [];
  const themes: Imported[] = [];
  const fills: Record<string, Fill> = {};
  for (const [index, document] of documents.entries()) {
    const where = documents.length > 1 ? `Part ${index + 1}: ` : "";
    const [error] = document.errors;
    if (error) return { error: where + error.message };
    const value: unknown = document.toJS();
    if (value === null || value === undefined) continue;
    if (isNode(value) && typeof value.type === "string" && value.type.startsWith("custom:")) {
      const uses = typeof value.tangram === "string";
      return {
        error: `${where}${uses ? "this is a card that uses a tangram, not a tangram. Ask for what the Studio's Export gives" : "this is a card, not a tangram"}. A card is pasted in the dashboard's own editor.`,
      };
    }
    if (isNode(value) && typeof value.theme === "string" && value.tangram === undefined) {
      if (themes.some((one) => one.id === value.theme))
        return { error: `${where}the theme ${value.theme} is in it twice.` };
      themes.push({ id: value.theme, definition: value });
      continue;
    }
    if (!isNode(value) || typeof value.tangram !== "string") {
      return {
        error: `${where}a tangram starts with tangram: and its id, a theme with theme: and its id.`,
      };
    }
    const { fill, ...definition } = value;
    if (tangrams.some((one) => one.id === value.tangram)) {
      return { error: `${where}${value.tangram} is in it twice.` };
    }
    if (fill !== undefined) {
      if (!isNode(fill)) return { error: `${where}fill: must list placeholders.` };
      for (const [name, about] of Object.entries(fill)) {
        fills[name] =
          isNode(about) && about.type === "user"
            ? { kind: "user" }
            : {
                kind: "entity",
                domain: isNode(about) && typeof about.domain === "string" ? about.domain : "",
              };
      }
    }
    tangrams.push({ id: value.tangram, definition });
  }
  if (!tangrams.length && !themes.length) return { error: "There is nothing to import." };
  // A placeholder used but not listed still has to be filled in.
  walk(
    tangrams.map((one) => one.definition),
    [],
    (value) => {
      for (const [, name] of value.matchAll(FILL)) fills[name!] ??= { kind: "entity", domain: "" };
    },
  );
  return { tangrams, themes, fills };
}

/**
 * The definition with the placeholders filled in and other tangrams of the bundle renamed, also
 * where a parameter offers them.
 */
export function prepare(
  definition: Node,
  values: Record<string, string>,
  renames: Record<string, string>,
  bundle: readonly Node[] = [definition],
): Node {
  const filled = mapStrings(definition, (text) =>
    text.replace(FILL, (token, name: string) => values[name] || token),
  ) as Node;
  const renamed = withNames(filled, asTangrams(bundle), renames);
  const id = String(definition.tangram);
  const from = definition.extends;
  return {
    ...renamed,
    tangram: renames[id] ?? id,
    ...(typeof from === "string" && { extends: renames[from] ?? from }),
  };
}

/** Placeholders still in a definition. */
export const unfilled = (definition: Node): string[] => {
  const names = new Set<string>();
  walk(definition, [], (text) => {
    for (const [, name] of text.matchAll(FILL)) names.add(name!);
  });
  return [...names];
};

/** A definition without what only the Studio shows. */
const drawn = (definition: unknown): unknown =>
  isNode(definition) ? { ...definition, variants: undefined } : definition;

export type Status = "new" | "same" | "different";

/**
 * Whether an imported tangram is new here, the same as one here, or different from it. `shared` is
 * the text as imported, before anything was filled in: when it is what the one here exports as,
 * with neutral ids in its variants, it is the same one shared back.
 */
export function statusOf(
  imported: Node,
  tangrams: Tangrams,
  shared?: { raw: Node; real: Hass["states"] },
): Status {
  const id = String(imported.tangram);
  const here = tangrams[id];
  if (here === undefined) return "new";
  const definition = alone(wholeOf(imported, tangrams).definition);
  const mine = isNode(here.definition) ? alone(here.definition) : here.definition;
  if (same(mine, definition)) return "same";
  // Of a standard tangram, only the examples may differ, as on the documentation's pages.
  const standard = here.origin === "shipped" || here.origin === "standard";
  if (standard && same(drawn(mine), drawn(definition))) return "same";
  if (!shared) return "different";
  const back = sharedForms(id, tangrams, shared.real);
  return back.some((form) => same(form, shared.raw)) ? "same" : "different";
}

/** The choices the export starts with: a parameter where an id can be one, else a placeholder. */
export function defaultChoices(bundle: readonly Node[]): Record<string, Choice> {
  const out: Record<string, Choice> = {};
  for (const id of usersIn(bundle)) out[userKey(id)] = "fill";
  for (const one of bundle.flatMap((definition) => findIds(definition)))
    if (canBeParam(one, bundle)) out[keyOf(one)] = "param";
  return out;
}

/**
 * A tangram here as its export reads: with the export's first choices, and with every id a
 * placeholder, as it reads when another tangram of the bundle uses it.
 */
function sharedForms(id: string, tangrams: Tangrams, real: Hass["states"]): Node[] {
  const bundle = bundleOf(id, tangrams);
  return [defaultChoices(bundle), {}].flatMap((choices) => {
    const parsed = parseBundle(exportBundle(bundle, choices, real).text);
    return "error" in parsed ? [] : parsed.tangrams.slice(0, 1).map((one) => one.definition);
  });
}

/** Order to save in: what is used before what uses it. */
export const saveOrder = (definitions: readonly Node[]): Node[] => {
  const ids = new Set(definitions.map((one) => String(one.tangram)));
  const tangrams = asTangrams(definitions);
  const done: Node[] = [];
  const visit = (one: Node, seen: Set<string>): void => {
    if (done.includes(one) || seen.has(String(one.tangram))) return;
    seen.add(String(one.tangram));
    for (const used of [...namesWithVariants(String(one.tangram), tangrams), String(one.extends)]) {
      if (!ids.has(used)) continue;
      const other = definitions.find((d) => d.tangram === used);
      if (other) visit(other, seen);
    }
    done.push(one);
  };
  for (const one of definitions) visit(one, new Set());
  return done;
};
