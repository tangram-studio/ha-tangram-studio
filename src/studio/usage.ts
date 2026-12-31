import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import {
  idOf,
  ALIASES,
  resolveComponent,
  givenIn,
  resolveInstance,
  type Resolved,
  type Tangrams,
} from "../tangram/resolve";
import { isOriginal, isRetired } from "../tangram/extend";
import { hasReference, sampleInstance } from "./draft";
import { isUse, mentions, namesOfTangram } from "./named";

// Where tangrams are used, and whether a change would break any of those places.

export interface Dashboard {
  title: string;
  url: string;
  config: unknown;
  /** Kept in YAML, which only its owner can change. */
  fixed?: boolean;
}

export interface Usage {
  /** Human readable: the dashboard and view, or the tangram. */
  where: string;
  url: string;
  /** Cannot be changed from the Studio. */
  fixed?: boolean;
  /** The old name it uses, if it does. */
  as?: string;
  /** The Home Assistant theme of the view it is on (`theme:` on the view), if it has one. */
  theme?: string;
}

/** A card, badge or section of ours on a dashboard. */
export interface Root extends Usage {
  config: Node;
}

/** Any card, badge or section strategy of ours on a dashboard: each is a root. */
const isOurs = (type: unknown): boolean =>
  typeof type === "string" && (type === "custom:tangram" || type.startsWith("custom:tangram-"));

export function rootsOf(dashboards: readonly Dashboard[]): Root[] {
  const roots: Root[] = [];
  const visit = (value: unknown, place: Usage, inOurs = false): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, place, inOurs);
    } else if (isNode(value)) {
      const ours = inOurs || isOurs(value.type);
      if (isOurs(value.type)) roots.push({ ...place, config: value });
      // An action of any other card may open a tangram, which stands for a card of ours there.
      const opens = value.tangram_popup;
      if (!inOurs && isNode(opens) && opens.tangram !== undefined)
        roots.push({ ...place, config: { type: "custom:tangram-card", ...opens } });
      // Cards of ours hold no dashboard cards, except as Home Assistant cards in a slot, whose
      // cards of ours are roots of their own.
      for (const child of Object.values(value)) visit(child, place, ours);
    }
  };
  for (const { title, url, config, fixed } of dashboards) {
    if (!isNode(config)) continue;
    const views = Array.isArray(config.views) ? config.views : [];
    views.forEach((view: unknown, index) => {
      if (!isNode(view)) return;
      const name = view.title ?? view.path ?? `view ${index + 1}`;
      visit(view, {
        where: `${title} › ${String(name as string)}`,
        url: `${url}/${String((view.path as string | undefined) ?? index)}`,
        ...(fixed && { fixed }),
        ...(typeof view.theme === "string" && view.theme && { theme: view.theme }),
      });
    });
  }
  return roots;
}

/** What a root holds, without the cards of ours inside it, which are roots of their own. */
export const ownOf = (config: Node): Node =>
  Object.fromEntries(Object.entries(config).map(([key, value]) => [key, withoutOurs(value)]));
const withoutOurs = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.filter((v) => !(isNode(v) && isOurs(v.type))).map(withoutOurs)
    : isNode(value)
      ? isOurs(value.type)
        ? {}
        : ownOf(value)
      : value;

const renderOf = (tangrams: Tangrams, id: string): unknown => {
  const { definition } = tangrams[id]!;
  return isNode(definition) ? definition.render : undefined;
};

const usesName = (tangrams: Tangrams, other: string, name: string): boolean => {
  const { definition } = tangrams[other]!;
  return (
    namesOfTangram(other, tangrams).has(name) || (isNode(definition) && definition.extends === name)
  );
};

/** Every name that is in use, old ones included. */
export const namesIn = (tangrams: Tangrams): string[] => [
  ...Object.keys(tangrams),
  ...Object.keys(tangrams[ALIASES] ?? {}),
];

/** Every name to choose a tangram by: not `std_light` where `light` stands for it. */
export const choicesIn = (tangrams: Tangrams): string[] =>
  namesIn(tangrams).filter((name) => {
    const id = idOf(name, tangrams);
    return id !== undefined && !isOriginal(id, tangrams) && !isRetired(id, tangrams);
  });

/** The tangrams that extend this one, by any of its names; a standard one nobody changed is none. */
export function extendersOf(id: string, tangrams: Tangrams): string[] {
  const names = namesOf(id, tangrams);
  return Object.entries(tangrams)
    .filter(
      ([, { definition, origin }]) =>
        origin !== "standard" && isNode(definition) && names.includes(String(definition.extends)),
    )
    .map(([other]) => other);
}

/** The names a tangram is known by: its id, and old ones that still work. */
export const namesOf = (id: string, tangrams: Tangrams): string[] => [
  id,
  ...Object.entries(tangrams[ALIASES] ?? {})
    .filter(([, target]) => target === id)
    .map(([old]) => old),
];

/** The places that name this tangram, one for each time and name; one that extends it is one. */
export function usagesOf(id: string, roots: readonly Root[], tangrams: Tangrams): Usage[] {
  return namesOf(id, tangrams).flatMap((name) => {
    const as = name === id ? {} : { as: name };
    return [
      ...roots
        .filter(({ config }) => mentions(ownOf(config), tangrams).has(name))
        .map(({ where, url, fixed }) => ({ where, url, ...(fixed && { fixed }), ...as })),
      ...Object.keys(tangrams)
        .filter((other) => other !== id && usesName(tangrams, other, name))
        .map((other) => ({
          where: `Tangram ${other}`,
          url: `/tangram-studio/${other}`,
          ...(tangrams[other]!.writable === false && { fixed: true }),
          ...as,
        })),
    ];
  });
}

/** The names of a tangram, and of every tangram that uses it, itself or through others. */
function holdersOf(id: string, tangrams: Tangrams): Set<string> {
  const names = new Set<string>();
  const add = (tangram: string): void => {
    for (const name of namesOf(tangram, tangrams)) {
      if (names.has(name)) continue;
      names.add(name);
      for (const other of Object.keys(tangrams)) {
        if (namesOfTangram(other, tangrams).has(name)) add(other);
      }
    }
  };
  add(id);
  return names;
}

/**
 * How many cards on dashboards a change to this tangram changes: those that name it, and those that
 * name another that holds or extends it.
 */
export function cardsWith(id: string, roots: readonly Root[], tangrams: Tangrams): number {
  const names = new Set<string>();
  const add = (tangram: string): void => {
    if (names.has(tangram)) return;
    for (const holder of holdersOf(tangram, tangrams)) {
      if (names.has(holder)) continue;
      names.add(holder);
      for (const other of extendersOf(holder, tangrams)) add(other);
    }
  };
  add(id);
  return roots.filter(({ config }) =>
    [...mentions(ownOf(config), tangrams)].some((name) => names.has(name)),
  ).length;
}

/**
 * The Home Assistant theme of the views a tangram is on, itself or inside other tangrams, when all
 * of them have the same one; otherwise none, and the Studio shows its own page's theme.
 */
export function viewThemeOf(
  id: string,
  roots: readonly Root[],
  tangrams: Tangrams,
): string | undefined {
  const names = holdersOf(id, tangrams);
  const themes = new Set(
    roots
      .filter(({ config }) =>
        [...mentions(ownOf(config), tangrams)].some((name) => names.has(name)),
      )
      .map(({ theme }) => theme),
  );
  const [only] = themes;
  return themes.size === 1 ? only : undefined;
}

/** One place a tangram is used, with what that place gives it. */
export interface Instance extends Usage {
  params: Node;
  slots: Node;
  /** Not named there itself, but offered by a parameter or given to one. */
  through?: true;
}

/** Every instance of a tangram, by any of its names, with the values each gives. */
export function instancesOf(id: string, roots: readonly Root[], tangrams: Tangrams): Instance[] {
  const names = new Set(namesOf(id, tangrams));
  const within = (value: unknown, place: Usage, out: Instance[], key?: string): Instance[] => {
    if (Array.isArray(value)) value.forEach((v) => within(v, place, out));
    else if (isNode(value)) {
      const tangram = value.tangram;
      if (typeof tangram === "string" && names.has(tangram) && isUse(value, key)) {
        out.push({
          ...place,
          ...(tangram === id ? {} : { as: tangram }),
          params: isNode(value.params) ? value.params : {},
          slots: isNode(value.slots) ? value.slots : {},
        });
      }
      Object.entries(value).forEach(([name, v]) => within(v, place, out, name));
    }
    return out;
  };
  /** The uses in one place; one it only gives or offers to a parameter is one for each name. */
  const at = (value: unknown, named: ReadonlySet<string>, place: Usage): Instance[] => {
    const direct = within(value, place, []);
    const seen = new Set(direct.map(({ as }) => as ?? id));
    const through = [...names]
      .filter((name) => named.has(name) && !seen.has(name))
      .map((name) => ({
        ...place,
        ...(name === id ? {} : { as: name }),
        params: {},
        slots: {},
        through: true as const,
      }));
    return [...direct, ...through];
  };
  return [
    ...roots.flatMap(({ where, url, fixed, config }) => {
      const own = ownOf(config);
      return at(own, mentions(own, tangrams), { where, url, ...(fixed && { fixed }) });
    }),
    ...Object.keys(tangrams)
      .filter((other) => other !== id)
      .flatMap((other) =>
        at(renderOf(tangrams, other), namesOfTangram(other, tangrams), {
          where: `Tangram ${other}`,
          url: `/tangram-studio/${other}`,
          ...(tangrams[other]!.writable === false && { fixed: true }),
        }),
      ),
  ];
}

const HA_KEYS = ["grid_options", "layout_options", "view_layout", "visibility", "card_mod"];

/** A card or section of a dashboard as the resolver takes it. */
function plainRoot(config: Node): Node {
  const plain = Object.fromEntries(Object.entries(config).filter(([k]) => !HA_KEYS.includes(k)));
  if (typeof plain.tangram === "string") return plain;
  const type = String(plain.type).replace("custom:tangram-", "").replaceAll("-", "_");
  return { ...plain, type };
}

function resolveRoot(config: Node, tangrams: Tangrams): Resolved {
  const plain = plainRoot(config);
  return typeof plain.tangram === "string"
    ? resolveInstance(plain, tangrams)
    : resolveComponent(plain, tangrams);
}

/** The places that work with `before` and no longer do with `after`, where `edited` changed. */
export function breaks(
  roots: readonly Root[],
  before: Tangrams,
  after: Tangrams,
  entities: readonly string[],
  edited?: string,
): (Usage & { error: string })[] {
  const broken: (Usage & { error: string })[] = [];
  const check = (place: Usage, resolve: (tangrams: Tangrams) => Resolved): void => {
    const now = resolve(after);
    if (!now.ok && resolve(before).ok) broken.push({ ...place, error: now.errors.join("; ") });
  };
  for (const { where, url, config } of roots) {
    check({ where, url }, (tangrams) => resolveRoot(config, tangrams));
  }
  // Tangrams that stand on no dashboard yet, tried with sample values.
  for (const id of Object.keys(before)) {
    // One that extends the edited tangram has changed with it, and is tried too.
    if (edited === undefined ? before[id] === after[id] : id !== edited) {
      const parsed = definitionSchema.safeParse(before[id]!.definition);
      if (!parsed.success || namesOfTangram(id, before).size === 0) continue;
      const instance = sampleInstance(parsed.data, id, {}, entities);
      check({ where: `Tangram ${id}`, url: `/tangram-studio/${id}` }, (tangrams) =>
        resolveInstance(instance, tangrams),
      );
    }
  }
  return broken;
}

const plainOnly = (values: Node): Node =>
  Object.fromEntries(Object.entries(values).filter(([, value]) => !hasReference(value)));

/**
 * What a tangram's first use gives it: on a dashboard itself, else inside another tangram that is
 * on one, with what its parameters and loops hold there. A tangram on no dashboard at all may still
 * be used in others, by values that mean nothing outside them: a use without any comes first, and
 * else those values are left out.
 */
export function firstUse(
  id: string,
  roots: readonly Root[] | undefined,
  tangrams: Tangrams,
): { params: Node; slots: Node } | undefined {
  if (!roots) return undefined;
  const instances = instancesOf(id, roots, tangrams);
  const named = instances.filter(({ through }) => !through);
  const direct = named.find(({ url }) => !url.startsWith("/tangram-studio/"));
  if (!direct && instances.length) {
    const holders = holdersOf(id, tangrams);
    for (const { config } of roots) {
      if (![...mentions(ownOf(config), tangrams)].some((name) => holders.has(name))) continue;
      const given = givenIn(id, plainRoot(config), tangrams);
      if (given) return given;
    }
  }
  const place =
    direct ??
    named.find(({ params, slots }) => !hasReference(params) && !hasReference(slots)) ??
    named[0];
  return place && { params: plainOnly(place.params), slots: plainOnly(place.slots) };
}
