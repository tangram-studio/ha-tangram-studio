import { isNode, schemaAt, type Node } from "../schema/check";
import type { ComponentType } from "../schema/components";
import { same } from "../schema/same";
import { acceptedTypes } from "../schema/tangram";
import { asThemeNames, themeList } from "../tangram/themes";
import { resolveInstance, type Tangrams } from "../tangram/resolve";
import {
  definitionOf,
  getAt,
  groupsOf,
  hasReference,
  insert,
  isAround,
  itemOf,
  placeIn,
  paramOf,
  paramsOf,
  removeParam,
  renameParam,
  setAt,
  setParam,
  slotOf,
  standsInList,
  typeInside,
  unique,
  type Draft,
  type Path,
} from "./draft";

// A tangram grows from any part of it, the outermost one too: a part gets one beside it, goes into
// something that holds it, or gives its place to another, and keeps what the new one can take.

/** The parts that can go around another, the likeliest first, and where in them it goes. */
const HOLDERS: { type: ComponentType; at: Path; make: (part: Node) => Node }[] = [
  { type: "list", at: ["rows", 0], make: (part) => ({ rows: [part] }) },
  { type: "badges", at: ["badges", 0], make: (part) => ({ badges: [part] }) },
  { type: "tabs", at: ["tabs", 0], make: (part) => ({ tabs: [part] }) },
  { type: "group", at: ["cards", 0], make: (part) => ({ cards: [part] }) },
  {
    type: "button",
    at: ["sub_buttons", 0],
    make: (part) => ({
      title: { text: "Button" },
      icon: "mdi:gesture-tap",
      sub_buttons: [part],
    }),
  },
  { type: "stack", at: ["parts", 0], make: (part) => ({ parts: [part] }) },
  {
    type: "canvas",
    at: ["elements", 0],
    make: (part) => ({ min_height: 120, elements: [part] }),
  },
  { type: "section", at: ["cards", 0], make: (part) => ({ cards: [part] }) },
  {
    type: "tabs",
    at: ["tabs", 0, "cards", 0],
    make: (part) => ({ tabs: [{ name: "First", icon: "mdi:numeric-1-box", cards: [part] }] }),
  },
  {
    type: "popup",
    at: ["cards", 0],
    make: (part) => ({
      hash: "popup",
      header: [{ type: "button", icon: "mdi:card-outline", name: "Pop-up" }],
      cards: [part],
    }),
  },
];
/** What only a section holds. */
const OUTSIDE = ["popup", "nav_bar"];

/** What the list of a holder takes. */
function takenBy({ type, at }: (typeof HOLDERS)[number]): string[] {
  const inner = at.length > 2 ? "tab" : type;
  const accepts = groupsOf({}, inner, {}).find(({ key }) => same(key, at.slice(-2, -1)))?.accepts;
  const types: string[] = accepts === undefined ? [] : acceptedTypes(accepts);
  return type === "section" ||
    type === "list" ||
    type === "badges" ||
    type === "stack" ||
    type === "canvas"
    ? types
    : types.filter((one) => !OUTSIDE.includes(one));
}

/** What a holder is there for, where it takes other cards too. */
const FOR: Partial<Record<ComponentType, string>> = { list: "row", button: "sub_button" };
const madeFor = ({ type }: (typeof HOLDERS)[number], types: string[]): boolean => {
  const own = FOR[type];
  return own === undefined || types.includes(own);
};

/** The kinds of part that a part of this type can be put in, where `accepts` is taken, or anywhere. */
export const holdersOf = (type: string, accepts?: readonly string[]): ComponentType[] =>
  HOLDERS.filter((holder) => takenBy(holder).includes(type))
    // What is made for small parts comes last for a card that can stand in it too.
    .sort((a, b) => Number(!madeFor(a, [type])) - Number(!madeFor(b, [type])))
    .map((holder) => holder.type)
    .filter((one) => !accepts || accepts.includes(one));

/** The kinds of part that can stand beside one of this type, once something holds them both. */
export const besideOf = (type: string): ComponentType[] => {
  const types = HOLDERS.map(takenBy).filter((taken) => taken.includes(type));
  return [...new Set(types.flat())] as ComponentType[];
};

/** What holds two parts of these types, the likeliest one; undefined if nothing does. */
export const holderFor = (type: string, other: string): ComponentType | undefined =>
  HOLDERS.find(
    (holder) =>
      madeFor(holder, [type, other]) && [type, other].every((one) => takenBy(holder).includes(one)),
  )?.type;

/** The type a part draws: its own, or what the tangram draws; around it, what is repeated. */
export function typeOf(node: unknown, tangrams: Tangrams, implied?: string): string | undefined {
  if (isAround(node)) return typeOf([node.render].flat()[0], tangrams, implied);
  if (!isNode(node)) return undefined;
  if (node.type === "tangram") return typeInside(node.tangram, tangrams);
  return typeof node.type === "string" ? node.type : implied;
}

/** A part put in something that holds it; its place in a section goes to what is around it. */
export function heldIn(
  part: Node,
  holder: string,
  type: string,
): { node: Node; at: Path } | undefined {
  const found = HOLDERS.find((one) => one.type === holder && takenBy(one).includes(type));
  if (!found) return undefined;
  const { grid_options, place, ...rest } = part;
  // Where a list says what its items are, one may leave it out; elsewhere it may not.
  const inside: Node =
    (isAround(rest) as boolean) || rest.type !== undefined ? rest : { type, ...rest };
  const node: Node = { type: holder, ...found.make(inside) };
  return {
    node: {
      ...node,
      ...(grid_options !== undefined && { grid_options }),
      ...(place !== undefined && { place }),
    },
    at: found.at,
  };
}

/**
 * The cards of a group that says nothing else about itself. Such a group is only there to hold them,
 * so what goes around it takes its place.
 */
const onlyCards = (node: Node): unknown[] | undefined =>
  node.type === "group" &&
  Array.isArray(node.cards) &&
  node.cards.length > 0 &&
  Object.keys(node).every((key) => ["type", "cards", "grid_options"].includes(key))
    ? node.cards
    : undefined;

/** Puts the part at `path` in a new part around it. `path` in the result is where it is then. */
export function wrapIn(
  draft: Draft,
  path: Path,
  holder: string,
  type: string,
): { draft: Draft; path: Path } | undefined {
  const node = getAt(draft.render, path);
  const held = isNode(node) ? heldIn(node, holder, type) : undefined;
  if (!held) return undefined;
  const cards = onlyCards(node as Node);
  if (cards && held.at.at(-2) === "cards") {
    const list = held.at.slice(0, -1);
    const whole = setAt(held.node, list, cards);
    return {
      draft: { ...draft, render: setAt(draft.render, path, whole) },
      path: [...path, ...held.at],
    };
  }
  return {
    draft: { ...draft, render: setAt(draft.render, path, held.node) },
    path: [...path, ...held.at],
  };
}

/** The part of a list that `path` is: itself, or what finds its item, around it. Empty for the whole. */
export function inList(render: unknown, path: Path): Path {
  let at = path;
  while (at.length && !standsInList(render, at)) {
    if (at.at(-1) !== "render") return [];
    at = at.slice(0, -1);
  }
  return at;
}

/** Where the part at `path` is once the one at `gone` is taken out of its list; nothing if it went too. */
export function pathAfter(path: Path, gone: Path): Path | undefined {
  if (typeof gone.at(-1) !== "number")
    return gone.every((key, i) => path[i] === key) ? undefined : path;
  const last = gone.length - 1;
  if (!gone.slice(0, last).every((key, i) => path[i] === key)) return path;
  const [at, was] = [path[last], gone[last]];
  if (at === was) return undefined;
  return typeof at === "number" && typeof was === "number" && at > was
    ? path.with(last, at - 1)
    : path;
}

/** Puts a part right before or after the one at `path`, in the same list. */
export function addBeside(
  draft: Draft,
  path: Path,
  item: Node,
  after: boolean,
): { draft: Draft; path: Path } {
  const { list, index: own } = placeIn(inList(draft.render, path));
  const index = own + (after ? 1 : 0);
  return { draft: insert(draft, list, item, index), path: [...list, index] };
}

// --- another part in its place -------------------------------------------------------------------

/** Where a part stands and when: the same whatever stands there. */
const OF_PLACE = ["grid_options", "place", "visibility", "hidden", "when", "theme", "style"];
/** The lists of parts, which go along by what they hold rather than by name. */
const LISTS = [
  "cards",
  "parts",
  "elements",
  "rows",
  "badges",
  "tabs",
  "header",
  "sub_buttons",
  "bottom",
];
/** Kinds of part that show only entities of one domain. */
const ONLY: Record<string, string | undefined> = { graph: "sensor", forecast: "weather" };

/** What stands right inside a part, whatever list it is in; a tab gives what is in it. */
const partsIn = (node: Node, type: string | undefined): { part: unknown; type?: string }[] =>
  LISTS.flatMap((key) => {
    const items = node[key];
    if (!Array.isArray(items)) return [];
    const implied =
      key === "rows"
        ? "row"
        : key === "badges"
          ? "badge"
          : key.startsWith("sub") || key === "bottom"
            ? "sub_button"
            : undefined;
    return (items as unknown[]).flatMap((part) =>
      key === "tabs" && type === "tabs" && isNode(part)
        ? partsIn(part, "tab")
        : [{ part, ...(implied && { type: implied }) }],
    );
  });

/** The same option on another type of part, if it can have this value there. */
const takesOption = (type: string, key: string, value: unknown): boolean => {
  const schema = schemaAt(type, [key]);
  return !!schema && (hasReference(value) || schema.safeParse(value).success);
};

/** The entity a part shows: its own, or the one its tangram is given. */
function entityOf(node: Node, tangrams: Tangrams): unknown {
  if (node.type !== "tangram") return node.entity;
  const params = paramsOf(definitionOf(tangrams, node.tangram) ?? {});
  const given = isNode(node.params) ? node.params : {};
  const name = Object.keys(params).find((one) => {
    const param = params[one];
    return isNode(param) && param.type === "entity" && given[one] !== undefined;
  });
  return name === undefined ? undefined : given[name];
}

const inDomain = (entity: unknown, domain: unknown): boolean =>
  typeof entity !== "string" ||
  domain === undefined ||
  [domain].flat().includes(entity.split(".")[0]);

/**
 * `next` in the place of `old`, with what it can keep of it: the entity, the options both have, the
 * parts inside, and where and when it is shown. `next` is a new part or a use of a tangram.
 */
export function replaced(old: Node, next: Node, tangrams: Tangrams): Node {
  const out: Node = { ...next };
  for (const key of OF_PLACE) if (old[key] !== undefined) out[key] = old[key];
  const entity = entityOf(old, tangrams);
  if (next.type === "tangram") {
    const params = paramsOf(definitionOf(tangrams, next.tangram) ?? {});
    const from = old.type === "tangram" ? (isNode(old.params) ? old.params : {}) : old;
    const before =
      old.type === "tangram" ? paramsOf(definitionOf(tangrams, old.tangram) ?? {}) : undefined;
    const given: Node = isNode(next.params) ? { ...next.params } : {};
    let shown = false;
    for (const [name, param] of Object.entries(params)) {
      if (!isNode(param)) continue;
      const own = from[name];
      if (param.type === "entity") {
        // The first that takes it, unless one of the same name has its own.
        const value = before && own !== undefined ? own : shown ? undefined : entity;
        if (value === undefined || !inDomain(value, param.domain)) continue;
        given[name] = value;
        shown = true;
      } else if (own !== undefined && (before ? sameKind(before[name], param) : isText(param, own)))
        given[name] = own;
    }
    if (Object.keys(given).length) out.params = given;
    // The same slots, where it has them.
    const slots = Object.keys(slotsIn(next, tangrams)).filter(
      (name) => isNode(old.slots) && old.slots[name] !== undefined,
    );
    if (slots.length)
      out.slots = Object.fromEntries(slots.map((name) => [name, (old.slots as Node)[name]]));
    return out;
  }
  const type = String(next.type);
  // A use of a tangram keeps its texts in parameters of the same name.
  const options = old.type === "tangram" ? (isNode(old.params) ? old.params : {}) : old;
  for (const [key, value] of Object.entries(options)) {
    if (["type", "entity", "tangram", ...LISTS].includes(key) || OF_PLACE.includes(key)) continue;
    if (takesOption(type, key, value)) out[key] = value;
  }
  if (entity !== undefined && schemaAt(type, ["entity"]) && inDomain(entity, ONLY[type])) {
    out.entity = entity;
    // The text of a part with no entity to name it.
    if (!("title" in options) && isNode(next.title) && takesOption(type, "name", "x"))
      delete out.title;
  }
  const inside = partsIn(old, typeof old.type === "string" ? old.type : undefined);
  const kept = inside.length ? keptIn(type, inside, out, tangrams) : undefined;
  return kept ?? out;
}

/** The parts that a part of another type takes, in its first list that takes any. */
function keptIn(
  type: string,
  inside: { part: unknown; type?: string }[],
  out: Node,
  tangrams: Tangrams,
): Node | undefined {
  const kinds = inside.map(({ part, type: implied }) => ({
    part:
      isNode(part) && implied && !(isAround(part) as boolean) ? { type: implied, ...part } : part,
    // What a slot takes is not known here, and it stays as it is.
    type: slotOf(part) === undefined ? typeOf(part, tangrams, implied) : undefined,
  }));
  const groups =
    type === "tabs"
      ? groupsOf({}, "tab", {}).map((group) => ({ ...group, key: ["tabs", 0, ...group.key] }))
      : groupsOf({ type }, type, {});
  for (const { key, accepts } of groups.toReversed()) {
    const taken: string[] = acceptedTypes(accepts).filter(
      (one) => type === "section" || !OUTSIDE.includes(one),
    );
    const parts = kinds.filter((one) => one.type !== undefined && taken.includes(one.type));
    if (!parts.length) continue;
    const whole = type === "tabs" ? { ...out, tabs: [(out.tabs as unknown[])[0]] } : out;
    return setAt(
      whole,
      key,
      parts.map(({ part }) => part),
    );
  }
  return undefined;
}

const slotsIn = (node: Node, tangrams: Tangrams): Node => {
  const slots = definitionOf(tangrams, node.tangram)?.slots;
  return isNode(slots) ? slots : {};
};

const sameKind = (before: unknown, param: Node): boolean =>
  isNode(before) && (before.type === param.type || same(before, param));

/** Whether an option's value is a plain text that a parameter of a text's kind takes. */
const isText = (param: Node, value: unknown): boolean =>
  (typeof value === "string" || paramOf(value) !== undefined || itemOf(value) !== undefined) &&
  ["string", "icon", "color"].includes(String(param.type));

// --- a tangram taken apart -----------------------------------------------------------------------

/** What a use says itself, over the part it draws, as it is when drawn. */
function withUse(render: Node, use: Node): Node {
  const { visibility, grid_options, place, theme, style, hidden, when } = use;
  const list = (a: unknown, b: unknown) => [...((a as unknown[]) ?? []), ...(b as unknown[])];
  return {
    ...render,
    ...(visibility !== undefined && { visibility: list(render.visibility, visibility) }),
    ...(grid_options !== undefined && { grid_options }),
    ...(place !== undefined && { place }),
    ...(theme !== undefined && {
      theme: asThemeNames([...themeList(render.theme), ...themeList(theme)]),
    }),
    ...(style !== undefined && {
      style: isNode(render.style) && isNode(style) ? { ...render.style, ...style } : style,
    }),
    ...(hidden !== undefined && { hidden }),
    ...(when !== undefined && { when: list(render.when, when) }),
  };
}

const holdsSlot = (value: unknown): boolean =>
  Array.isArray(value) && value.some((item) => slotOf(item) !== undefined);

/** What a tangram draws with what a use gives it written into it, still linked where the use is. */
function writtenIn(use: Node, definition: Node): Node | undefined {
  const given = isNode(use.params) ? use.params : {};
  const outer = Object.values(given).flatMap((value) => paramOf(value) ?? []);
  let inner: Draft = { params: definition.params, render: definition.render };
  // Out of the way of the names outside first.
  const names = Object.keys(paramsOf(definition)).map((name) => {
    const free = unique(`own_${name}`, [...Object.keys(paramsOf(inner)), ...outer]);
    inner = renameParam(inner, name, free);
    return [name, free] as const;
  });
  for (const [name, free] of names) {
    const value = given[name];
    const link = paramOf(value);
    if (link !== undefined) {
      inner = renameParam(inner, free, link);
      const rest = Object.entries(paramsOf(inner)).filter(([key]) => key !== link);
      inner = { ...inner, params: Object.fromEntries(rest) };
    } else {
      if (value !== undefined)
        inner = setParam(inner, free, {
          ...(paramsOf(inner)[free] as Node),
          default: value,
        });
      inner = removeParam(inner, free);
    }
  }
  const slots = isNode(use.slots) ? use.slots : {};
  const fill = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.flatMap((item: unknown) => {
          const slot = slotOf(item);
          return slot === undefined ? [fill(item)] : ((slots[slot] as unknown[] | undefined) ?? []);
        })
      : isNode(value)
        ? Object.fromEntries(
            Object.entries(value)
              .map(([key, one]) => [key, fill(one)] as const)
              // A list with nothing but a slot that nothing was put in goes with the slot.
              .filter(
                ([key, one]) => !(Array.isArray(one) && !one.length && holdsSlot(value[key])),
              ),
          )
        : value;
  const render = fill(inner.render);
  return isNode(render) ? render : undefined;
}

/**
 * Puts what a used tangram draws in the place of the use at `path`, as parts of this one. Undefined
 * where that would look different and the use is linked to parameters or items, which the drawn
 * parts would lose. `drawn` says how the whole tangram looks, for before and after to be compared.
 */
export function separate(
  draft: Draft,
  path: Path,
  tangrams: Tangrams,
  drawn: (draft: Draft) => unknown,
): Draft | undefined {
  const use = getAt(draft.render, path);
  if (!isNode(use) || use.type !== "tangram") return undefined;
  const definition = definitionOf(tangrams, use.tangram);
  if (!definition) return undefined;
  const before = drawn(draft);
  const put = (node: Node): Draft => ({ ...draft, render: setAt(draft.render, path, node) });
  const render = writtenIn(use, definition);
  const next = render && put(withUse(render, use));
  if (next && before !== undefined && same(drawn(next), before)) return next;
  // Its repeats and conditions as they come out for this use: every part as it is drawn.
  if (hasReference(use)) return undefined;
  const { grid_options, place, ...rest } = use;
  const resolved = resolveInstance({ ...rest, type: "custom:tangram-card" }, tangrams);
  if (!resolved.ok) return undefined;
  const flat = put({
    ...(structuredClone(resolved.config) as unknown as Node),
    ...(grid_options !== undefined && { grid_options }),
    ...(place !== undefined && { place }),
  });
  return same(drawn(flat), before) ? flat : undefined;
}

// --- outwards ------------------------------------------------------------------------------------

/** One step outwards: something beside a part, or something around it. */
export type Grow = { how: "before" | "after"; item: Node } | { how: "in"; holder: string };

/** Takes the step from the part at `path`; around the outermost one, what holds both is made. */
export function grown(
  draft: Draft,
  path: Path,
  step: Grow,
  tangrams: Tangrams,
  implied?: string,
): { draft: Draft; path: Path } | undefined {
  const type = typeOf(getAt(draft.render, path), tangrams, implied);
  if (type === undefined) return undefined;
  if (step.how === "in") {
    const made = wrapIn(draft, path, step.holder, type);
    return made && { draft: made.draft, path };
  }
  const after = step.how === "after";
  if (inList(draft.render, path).length) return addBeside(draft, path, step.item, after);
  const other = typeOf(step.item, tangrams);
  // One that holds such parts already gets it among them, rather than another one around both.
  const root = getAt(draft.render, []);
  const own = HOLDERS.find((one) => isNode(root) && one.type === root.type && one.at.length === 2);
  if (own && own.type !== "button" && isNode(root) && other && takenBy(own).includes(other)) {
    const list = own.at.slice(0, -1);
    const items = getAt(root, list);
    const index = after && Array.isArray(items) ? items.length : 0;
    return { draft: insert(draft, list, step.item, index), path: [...list, index] };
  }
  const holder = other && holderFor(type, other);
  const made = holder && wrapIn(draft, [], holder, type);
  return made ? addBeside(made.draft, made.path, step.item, after) : undefined;
}

/**
 * A use of a tangram that passes its inputs on, and those inputs, for what is made around it. Of a
 * standard one, which has many, only those it needs or was given a value for.
 */
export function passedOn(
  id: string,
  definition: Node,
  given: { params: Node; slots: Node },
  every: boolean,
): { use: Node; params: Node; slots: Node; samples: Node } {
  const params = Object.fromEntries(
    Object.entries(paramsOf(definition)).filter(
      ([name, param]) =>
        every ||
        given.params[name] !== undefined ||
        (isNode(param) && param.required === true && param.default === undefined),
    ),
  );
  const slots = Object.fromEntries(
    Object.entries(isNode(definition.slots) ? definition.slots : {}).filter(
      ([name, slot]) =>
        every || given.slots[name] !== undefined || (isNode(slot) && slot.required === true),
    ),
  );
  const linked = (names: Node, link: (name: string) => unknown): Node =>
    Object.fromEntries(Object.keys(names).map((name) => [name, link(name)]));
  const samples = Object.fromEntries(
    Object.entries(given.params).filter(([name]) => Object.hasOwn(params, name)),
  );
  return {
    use: {
      type: "tangram",
      tangram: id,
      ...(Object.keys(params).length && { params: linked(params, (name) => ({ $param: name })) }),
      ...(Object.keys(slots).length && { slots: linked(slots, (name) => [{ $slot: name }]) }),
    },
    params,
    slots,
    samples,
  };
}

/** Whether what a tangram draws has another in it, at any depth, so that it cannot go inside that. */
export function leadsTo(
  id: string,
  other: string,
  tangrams: Tangrams,
  seen: string[] = [],
): boolean {
  if (id === other) return true;
  if (seen.includes(id)) return false;
  let found = false;
  const visit = (value: unknown): void => {
    if (found) return;
    if (Array.isArray(value)) value.forEach(visit);
    else if (isNode(value)) {
      const name = value.type === "tangram" ? value.tangram : undefined;
      if (typeof name === "string") found = leadsTo(name, other, tangrams, [...seen, id]);
      Object.values(value).forEach(visit);
    }
  };
  visit(definitionOf(tangrams, id)?.render);
  return found;
}
