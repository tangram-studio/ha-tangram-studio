import type { AreasSource, EntityFilter, FloorsSource, LiveSource } from "../schema/components";
import { asState } from "../schema/filter";
import { domainOf, type Hass, type HassEntity } from "./types";

/** Whether a value is a number in the range; no number, such as "unavailable", is in none. */
function within(value: unknown, above?: number, below?: number): boolean {
  if (above === undefined && below === undefined) return true;
  const number =
    typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
  return (
    Number.isFinite(number) &&
    (above === undefined || number > above) &&
    (below === undefined || number < below)
  );
}

const patterns = new Map<string, RegExp>();
/** Whether a name has a text in it; with `*`, which stands for any text, whether it is all of it. */
function named(name: string, wanted: string): boolean {
  let pattern = patterns.get(wanted);
  if (!pattern) {
    const parts = wanted.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
    pattern = new RegExp(parts.length > 1 ? `^${parts.join(".*")}$` : parts[0]!, "isu");
    patterns.set(wanted, pattern);
  }
  return pattern.test(name);
}

/** The area an entity is in: its own, or else its device's. */
export function areaOf(hass: Pick<Hass, "entities" | "devices">, id: string): string | undefined {
  const entry = hass.entities?.[id];
  const device = entry?.device_id ? hass.devices?.[entry.device_id] : undefined;
  return entry?.area_id ?? device?.area_id ?? undefined;
}

/**
 * Whether an entity, as it is now, fits every key of the filter. An entity without an area of its
 * own is in its device's, as in Home Assistant; a device's labels count as its entities'. Entities
 * hidden in Home Assistant never fit. An attribute that holds a list fits when one of its items does.
 */
export function fits(hass: Hass, entity: HassEntity | undefined, filter: EntityFilter): boolean {
  if (!entity || [filter.exclude].flat().includes(entity.entity_id)) return false;
  const entry = hass.entities?.[entity.entity_id];
  if (entry?.hidden) return false;
  const device = entry?.device_id ? hass.devices?.[entry.device_id] : undefined;
  const area = areaOf(hass, entity.entity_id);
  const labels = [...(entry?.labels ?? []), ...(device?.labels ?? [])];
  const oneOf = (wanted: unknown, ...has: unknown[]): boolean =>
    wanted === undefined ||
    [wanted]
      .flat()
      .some((value) => has.some((own) => own != null && String(own) === String(value)));
  const inState = (wanted: EntityFilter["state"]): boolean | undefined =>
    wanted === undefined ? undefined : [wanted].flat().map(asState).includes(entity.state);
  return (
    oneOf(filter.domain, domainOf(entity.entity_id)) &&
    inState(filter.state) !== false &&
    within(entity.state, filter.above, filter.below) &&
    Object.entries(filter.attributes ?? {}).every(([name, wanted]) => {
      const value = entity.attributes[name];
      return typeof wanted === "object" && !Array.isArray(wanted)
        ? within(value, wanted.above, wanted.below)
        : oneOf(wanted, ...[value].flat());
    }) &&
    oneOf(filter.device_class, entity.attributes.device_class) &&
    oneOf(filter.area, area) &&
    oneOf(filter.floor, area === undefined ? undefined : hass.areas?.[area]?.floor_id) &&
    oneOf(filter.label, ...labels) &&
    (filter.name === undefined || [filter.name].flat().some((one) => named(nameOf(entity), one))) &&
    !inState(filter.exclude_state) &&
    !(filter.exclude_area !== undefined && oneOf(filter.exclude_area, area)) &&
    !(filter.exclude_label !== undefined && oneOf(filter.exclude_label, ...labels)) &&
    !(
      filter.exclude_category !== undefined &&
      oneOf(filter.exclude_category, entry?.entity_category)
    )
  );
}

const nameOf = (entity: HassEntity): string =>
  String(entity.attributes.friendly_name ?? entity.entity_id);

/** The entities that fit, sorted; those that sort alike, by name. */
export function entitiesThatFit(
  hass: Hass,
  filter: EntityFilter,
  sort: "name" | "state" | "last_changed" = "name",
): HassEntity[] {
  const text = new Intl.Collator(hass.locale?.language, { numeric: true, sensitivity: "base" });
  const byName = (a: HassEntity, b: HassEntity) =>
    text.compare(nameOf(a), nameOf(b)) || (a.entity_id < b.entity_id ? -1 : 1);
  // Numbers by their value and before text, so -5 comes before 3 and "unavailable" is last.
  const byState = (a: HassEntity, b: HassEntity) => {
    const [x, y] = [a, b].map(({ state }) => (state.trim() === "" ? NaN : Number(state))) as [
      number,
      number,
    ];
    if (Number.isNaN(x) !== Number.isNaN(y)) return Number.isNaN(x) ? 1 : -1;
    return Number.isNaN(x) ? text.compare(a.state, b.state) : x - y;
  };
  const byChange = (a: HassEntity, b: HassEntity) =>
    Date.parse(b.last_changed) - Date.parse(a.last_changed);
  const first = { name: byName, state: byState, last_changed: byChange }[sort];
  return fitting(hass, filter).sort((a, b) => first(a, b) || byName(a, b));
}

/** The first of each device's, so that a device with many entities is there once. */
function onePerDevice(hass: Hass, entities: HassEntity[]): HassEntity[] {
  const seen = new Set<string>();
  return entities.filter(({ entity_id }) => {
    const device = hass.entities?.[entity_id]?.device_id ?? entity_id;
    return !seen.has(device) && seen.add(device);
  });
}

/** The entities that fit, in no order. */
const fitting = (hass: Hass, filter: EntityFilter): HassEntity[] =>
  Object.values(hass.states).filter((entity): entity is HassEntity => fits(hass, entity, filter));

export const howManyFit = (hass: Hass, filter: EntityFilter): number =>
  fitting(hass, filter).length;

/**
 * An area's temperature: its own sensor's, chosen in its settings in Home Assistant; else that of
 * its thermostats; else the average of its sensors, without those about a device itself.
 */
export function areaTemperature(hass: Hass, area: string): string | undefined {
  const chosen = hass.areas?.[area]?.temperature_entity_id;
  const own = chosen ? hass.states[chosen] : undefined;
  if (own && own.state.trim() !== "" && Number.isFinite(Number(own.state)))
    return hass.formatEntityState(own);
  const thermostats = { area, domain: "climate" };
  const sensors = fitting(hass, {
    area,
    domain: "sensor",
    device_class: "temperature",
    exclude_category: ["config", "diagnostic"],
  });
  return combined(hass, thermostats, "average", "current_temperature") ?? combinedOf(hass, sensors);
}

/**
 * One number of all that fit, as Home Assistant writes the first one's: its unit, its precision.
 * Without a number, or with another unit than the first's, an entity is left out; undefined for none.
 */
export const combined = (
  hass: Hass,
  filter: EntityFilter,
  to?: Combined,
  attribute?: string,
): string | undefined => combinedOf(hass, fitting(hass, filter), to, attribute);

type Combined = "average" | "lowest" | "highest" | "sum";
function combinedOf(
  hass: Hass,
  entities: HassEntity[],
  to: Combined = "average",
  attribute?: string,
): string | undefined {
  const read = (entity: HassEntity): unknown =>
    attribute === undefined ? entity.state : entity.attributes[attribute];
  const unit = (entity: HassEntity) => entity.attributes.unit_of_measurement;
  const numbers = entities
    .map((entity) => ({ entity, text: String(read(entity) ?? "").trim() }))
    .filter(({ text }) => text !== "" && Number.isFinite(Number(text)));
  const [first] = numbers;
  if (!first) return undefined;
  const same =
    attribute === undefined
      ? numbers.filter(({ entity }) => unit(entity) === unit(first.entity))
      : numbers;
  const values = same.map(({ text }) => Number(text));
  const sum = values.reduce((all, value) => all + value, 0);
  const value = {
    average: sum / values.length,
    lowest: Math.min(...values),
    highest: Math.max(...values),
    sum,
  }[to];
  const places = same.map(({ text }) => /\.(\d+)$/.exec(text)?.[1]?.length ?? 0);
  // An average of whole numbers is seldom whole; more places than what it is made of say nothing.
  const kept = Math.min(3, Math.max(to === "average" ? 1 : 0, ...places));
  const said = Number(value.toFixed(kept));
  return attribute === undefined
    ? hass.formatEntityState(first.entity, String(said))
    : hass.formatEntityAttributeValue(first.entity, attribute, said);
}

const oneOf = (wanted: string | string[] | undefined, has: readonly unknown[]): boolean =>
  wanted === undefined || [wanted].flat().some((one) => has.includes(one));

/** Sorted by name, or in the order they have in Home Assistant. */
function inOrder(
  hass: Hass,
  ids: string[],
  from: Record<string, { name?: string } | undefined>,
  sort: string | undefined,
): string[] {
  if (sort !== "name") return ids;
  const text = new Intl.Collator(hass.locale?.language, { numeric: true, sensitivity: "base" });
  return ids.sort((a, b) => text.compare(from[a]?.name ?? a, from[b]?.name ?? b));
}

/** The ids of the areas that fit, as they are now. */
export function areasThatFit(hass: Hass, source: AreasSource, sort?: string): string[] {
  const areas = hass.areas ?? {};
  const held =
    source.with && new Set(fitting(hass, source.with).map((one) => areaOf(hass, one.entity_id)));
  const ids = Object.keys(areas).filter(
    (id) =>
      !(source.exclude !== undefined && oneOf(source.exclude, [id])) &&
      (source.floor === false
        ? !areas[id]?.floor_id
        : oneOf(source.floor, [areas[id]?.floor_id])) &&
      oneOf(source.label, areas[id]?.labels ?? []) &&
      (!held || held.has(id)),
  );
  return inOrder(hass, ids, areas, sort);
}

/** The ids of the floors that fit, as they are now. */
export function floorsThatFit(hass: Hass, source: FloorsSource, sort?: string): string[] {
  const floors = hass.floors ?? {};
  const held =
    source.with &&
    new Set(
      fitting(hass, source.with).map(
        (one) => hass.areas?.[areaOf(hass, one.entity_id) ?? ""]?.floor_id,
      ),
    );
  const ids = Object.keys(floors).filter(
    (id) =>
      !(source.exclude !== undefined && oneOf(source.exclude, [id])) && (!held || held.has(id)),
  );
  return inOrder(hass, ids, floors, sort);
}

/** What a live repeat goes through now, as the ids of what it finds; none for an attribute's list. */
export const idsFound = (hass: Hass, source: LiveSource): string[] =>
  allFound(hass, source).slice(0, source.max);

/** The same with those that `max` leaves out. */
export function allFound(hass: Hass, { filter, areas, floors, sort, per }: LiveSource): string[] {
  const entities = filter ? entitiesThatFit(hass, filter, sort) : [];
  return filter
    ? (per === "device" ? onePerDevice(hass, entities) : entities).map((one) => one.entity_id)
    : areas
      ? areasThatFit(hass, areas, sort)
      : floors
        ? floorsThatFit(hass, floors, sort)
        : [];
}
