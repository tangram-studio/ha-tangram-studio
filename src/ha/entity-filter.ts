import type { EntityFilter } from "../schema/components";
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
  const area = entry?.area_id ?? device?.area_id ?? undefined;
  const oneOf = (wanted: unknown, ...has: unknown[]): boolean =>
    wanted === undefined ||
    [wanted]
      .flat()
      .some((value) => has.some((own) => own != null && String(own) === String(value)));
  return (
    oneOf(filter.domain, domainOf(entity.entity_id)) &&
    oneOf(filter.state, entity.state) &&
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
    oneOf(filter.label, ...(entry?.labels ?? []), ...(device?.labels ?? []))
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
  return Object.values(hass.states)
    .filter((entity): entity is HassEntity => fits(hass, entity, filter))
    .sort((a, b) => first(a, b) || byName(a, b));
}
