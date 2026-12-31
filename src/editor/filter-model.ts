import { domainOf, type Hass, type HassEntity } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { leavesOut } from "../schema/filter";
import { labelFor } from "./forms";

// How the lines of a part repeated over what Home Assistant has now (`$each` with a filter, or with an
// entity's attribute) read and write it, and how it is said in words.

/** The item found, where a tangram's parameter takes it. */
const isFound = (value: unknown, item: string): boolean => isNode(value) && value.$item === item;

/** The parameter that takes the entity found, which the repeat calls `item`. */
export const takerOf = (params: unknown, item: string): string | undefined =>
  isNode(params) ? Object.keys(params).find((name) => isFound(params[name], item)) : undefined;

/** A tangram's card with the entity found given to this parameter and no other. */
export function givenTo(card: Node, name: string | undefined, item: string): Node {
  const params = Object.entries(isNode(card.params) ? card.params : {}).filter(
    ([key, value]) => !isFound(value, item) && key !== name,
  );
  return put(card, "params", {
    ...(name !== undefined && { [name]: { $item: item } }),
    ...Object.fromEntries(params),
  });
}

/** The parameters that could: those that take an entity, the required ones first. */
export const takers = (
  params: Record<string, { type: string; required?: boolean | undefined }> | undefined,
): string[] =>
  Object.entries(params ?? {})
    .filter(([, { type }]) => type === "entity")
    .sort(([, a], [, b]) => Number(b.required ?? false) - Number(a.required ?? false))
    .map(([name]) => name);

// --- the lines of a filter --------------------------------------------------------------------------

/** What a filter asks, in the order it is offered and shown. */
export const ASKS = [
  "domain",
  "device_class",
  "area",
  "floor",
  "label",
  "state",
  "above",
  "below",
  "name",
  "attributes",
  "exclude",
  "exclude_state",
  "exclude_area",
  "exclude_label",
  "exclude_category",
] as const;
export type Ask = (typeof ASKS)[number];
export const ASK_LABELS: Record<Ask, { name: string; icon: string; about: string }> = {
  domain: { name: "Domain", icon: "mdi:shape-outline", about: "Lights, sensors, locks and so on." },
  device_class: {
    name: "Device class",
    icon: "mdi:tag-outline",
    about: "What kind of its domain it is, such as a door or a temperature.",
  },
  area: { name: "Area", icon: "mdi:sofa-outline", about: "Its own area, or its device's." },
  floor: { name: "Floor", icon: "mdi:floor-plan", about: "The floor its area is on." },
  label: { name: "Label", icon: "mdi:label-outline", about: "A label of it, or of its device." },
  state: { name: "State", icon: "mdi:toggle-switch-outline", about: "What its state is." },
  above: {
    name: "State above",
    icon: "mdi:greater-than",
    about: "Its state is a number above this.",
  },
  below: { name: "State below", icon: "mdi:less-than", about: "Its state is a number below this." },
  attributes: {
    name: "Attribute",
    icon: "mdi:code-braces",
    about: "What one of its attributes is, or a range for its number.",
  },
  name: {
    name: "Name",
    icon: "mdi:format-text",
    about: "A part of its name. With * for any text, all of it: *battery*.",
  },
  exclude: { name: "Never", icon: "mdi:cancel", about: "Entities left out although they fit." },
  exclude_state: {
    name: "Not in state",
    icon: "mdi:toggle-switch-off-outline",
    about: "Left out while in this state, such as unavailable.",
  },
  exclude_area: {
    name: "Not in area",
    icon: "mdi:sofa-outline",
    about: "Left out with their area.",
  },
  exclude_label: {
    name: "Not with label",
    icon: "mdi:label-off-outline",
    about: "Left out for a label of it, or of its device.",
  },
  exclude_category: {
    name: "Not a setting",
    icon: "mdi:cog-off-outline",
    about: "Left out as a device's settings, such as a child lock, or its diagnostics.",
  },
};

/** Whether a filter without this key still asks something: one that only leaves out is none. */
export const canDrop = (filter: Node, key: string): boolean =>
  leavesOut(key) || Object.keys(filter).some((one) => one !== key && !leavesOut(one));

/** How an attribute is asked about, one line for each. */
export type How = "is" | "above" | "below";
export const howsOf = (value: unknown): How[] =>
  isNode(value) ? (["above", "below"] as const).filter((key) => key in value) : ["is"];

/** An attribute asked about in another way, or with another value for one of them. */
export function withHow(value: unknown, how: How, to: How, next: unknown): unknown {
  if (to === "is") return next;
  const rest = isNode(value) ? value : {};
  return Object.fromEntries([
    ...Object.entries(rest).filter(([key]) => key !== how && key !== to),
    [to, typeof next === "number" ? next : Number(next) || 0],
  ]);
}

const either = (words: readonly string[]): string =>
  words.length > 1 ? `${words.slice(0, -1).join(", ")} or ${words.at(-1)}` : (words[0] ?? "");

/** What it repeats over, in a few words: "each light that is on in Kitchen". */
export function repeatWords(
  source: Node,
  hass?: Hass,
  words: (value: unknown) => string = String,
): string {
  const { filter, areas, floors } = source;
  if (isNode(areas) || isNode(floors)) {
    const { floor, ...rest } = (areas ?? floors) as Node;
    const name = (one: unknown) =>
      typeof one === "string" ? (hass?.floors?.[one]?.name ?? one) : words(one);
    return [
      areas ? "each area" : "each floor",
      floor === undefined
        ? ""
        : floor === false
          ? "on no floor"
          : isNode(floor)
            ? "on the floor given"
            : `on ${either([floor].flat().map(name))}`,
      Object.keys(rest).some((key) => key !== "exclude") ? "that fits" : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  if (filter === undefined) return `each item of ${words(source.attribute || "an attribute")}`;
  if (!isNode(filter)) return "each entity that fits";
  const { domain, device_class: cls, state, area, floor, ...rest } = filter;
  // What an input or an item gives is not known here.
  const known = (value: unknown): boolean =>
    [value].flat().every((one) => typeof one === "string" || typeof one === "number");
  const say = (value: unknown, name: (one: string) => string): string =>
    either([value].flat().map((one) => name(String(one))));
  const plain = (one: string): string => one.replaceAll("_", " ");
  const kind = [
    cls !== undefined && known(cls) ? say(cls, plain) : "",
    // A sensor of a class is said without its domain's longer name: "motion sensor".
    domain === undefined || !known(domain)
      ? "entity"
      : cls !== undefined && known(cls) && domain === "binary_sensor"
        ? "sensor"
        : say(domain, plain),
    [domain, cls].every((one) => one === undefined || known(one)) ? "" : "of the kind given",
  ];
  const place = (value: unknown, on: string, from: Hass["areas"] | Hass["floors"], what: string) =>
    value === undefined
      ? ""
      : known(value)
        ? `${on} ${say(value, (one) => from?.[one]?.name ?? one)}`
        : `${on} the ${what} given`;
  const others = Object.keys(rest).some((key) => !leavesOut(key));
  return [
    "each",
    ...kind,
    state === undefined ? "" : known(state) ? `that is ${say(state, plain)}` : "in the state given",
    place(area, "in", hass?.areas, "area"),
    place(floor, "on", hass?.floors, "floor"),
    others ? (state === undefined ? "that fits" : "and fits") : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** A node with a key set, or without it when there is nothing in it. */
export function put(node: Node, key: string, value: unknown): Node {
  const nothing =
    value == null ||
    value === "" ||
    (Array.isArray(value) && !value.length) ||
    (isNode(value) && !Object.keys(value).length);
  if (!nothing) return { ...node, [key]: value };
  return Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));
}

/** One value or several, as the list a form field takes, and back: one is written without a list. */
export const several = (value: unknown): string[] =>
  value === undefined ? [] : [value].flat().map(String);
export const fewest = (value: unknown): unknown =>
  Array.isArray(value) && value.length < 2 ? value[0] : value;

/** The values worth offering for a key of the filter: those the entities of its domains have now. */
export function offered(
  hass: Hass,
  domains: string[],
  read: (entity: HassEntity) => unknown,
): string[] {
  const found = new Set<string>();
  for (const entity of Object.values(hass.states)) {
    if (!entity || (domains.length && !domains.includes(domainOf(entity.entity_id)))) continue;
    for (const value of [read(entity)].flat()) {
      if (value == null || typeof value === "object" || value === "") continue;
      // Numbers are for above and below.
      if (typeof value === "number" || Number.isFinite(Number(value))) continue;
      const text = String(value);
      if (text.length <= 40 && !/^\d{4}-\d\d-\d\d/.test(text)) found.add(text);
    }
  }
  return [...found].sort().slice(0, 100);
}

/** What Home Assistant calls a domain. */
export const domainName = (hass: Hass, domain: string): string =>
  hass.localize?.(`component.${domain}.title`) || labelFor(domain);

/** The domains there are entities of, to choose from. */
export const domainChoices = (hass: Hass): { value: string; label: string }[] =>
  [...new Set(Object.keys(hass.states).map(domainOf))]
    .sort()
    .map((value) => ({ value, label: domainName(hass, value) }));

/** The attributes the entities of these domains have. */
export function attributesOf(hass: Hass, domains: string[]): string[] {
  const found = new Set<string>();
  for (const entity of Object.values(hass.states)) {
    if (!entity || (domains.length && !domains.includes(domainOf(entity.entity_id)))) continue;
    for (const name of Object.keys(entity.attributes)) found.add(name);
  }
  return [...found].sort();
}
