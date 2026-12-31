import {
  WEEKDAYS,
  isServer,
  type AnyCondition,
  type Condition,
  type ServerCondition,
} from "../schema/conditions";
import { asState } from "../schema/filter";
import { howManyFit } from "./entity-filter";
import { availability, type Hass } from "./types";

export interface ConditionContext {
  hass: Hass;
  entity?: string | undefined;
  /** The rendered template, or undefined while it is not known yet. */
  template(template: string): unknown;
  screen(query: string): boolean;
  /** The width of the card the part is in, in pixels, or undefined while it is not measured. */
  width?(): number | undefined;
  /** Now; given in tests. */
  now?: Date;
  /**
   * What Home Assistant says of a condition in its automation format (`forServer` of it), or
   * undefined while it has not said.
   */
  server?(condition: ServerCondition): boolean | undefined;
}

/**
 * A condition as it is sent to Home Assistant: `entity` (the visibility format's word) becomes
 * `entity_id`, and a state condition without either is about the part's own entity.
 */
export function forServer(condition: ServerCondition, entity: string | undefined): ServerCondition {
  const { entity: own, ...rest } = condition;
  if (rest.condition === "state" && rest.attribute === undefined && rest.state !== undefined)
    rest.state = Array.isArray(rest.state) ? rest.state.map(asState) : asState(rest.state);
  if (rest.entity_id !== undefined) return rest;
  const id = own ?? (["state", "numeric_state"].includes(rest.condition) ? entity : undefined);
  return id === undefined ? rest : { ...rest, entity_id: id };
}

const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

function valueOf({ hass }: ConditionContext, entity: string, attribute?: string): unknown {
  const stateObj = hass.states[entity];
  return attribute === undefined ? stateObj?.state : stateObj?.attributes[attribute];
}

/** As in Home Assistant, a value that is an entity's id stands for that entity's state. */
function resolved(hass: Hass, value: string): string {
  return ENTITY_ID.test(value) ? (hass.states[value]?.state ?? value) : value;
}

function number(value: unknown): number {
  return typeof value === "string" && value.trim() === "" ? NaN : Number(value ?? NaN);
}

export const truthy = (value: unknown): boolean =>
  typeof value === "string"
    ? ["true", "on", "yes", "1"].includes(value.trim().toLowerCase())
    : value === true || (typeof value === "number" && value !== 0);

/** The clock and weekday where times are read: the server's or the browser's, as the user chose. */
function wallClock(hass: Hass, now: Date): { seconds: number; weekday: string } {
  const zone =
    hass.locale?.time_zone === "server" && hass.config?.time_zone
      ? hass.config.time_zone
      : undefined;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  return {
    seconds: Number(parts.hour) * 3600 + Number(parts.minute) * 60 + Number(parts.second),
    weekday: String(parts.weekday).slice(0, 3).toLowerCase(),
  };
}

const secondsOf = (time: string): number => {
  const [h = 0, m = 0, s = 0] = time.split(":").map(Number);
  return h * 3600 + m * 60 + s;
};

/** Home Assistant's time condition: both ends included, and a range may pass midnight. */
function inTime(condition: Extract<Condition, { condition: "time" }>, hass: Hass, now: Date) {
  const clock = wallClock(hass, now);
  const { after, before, weekdays } = condition;
  if (weekdays?.length && !weekdays.includes(clock.weekday as (typeof WEEKDAYS)[number])) {
    return false;
  }
  const from = after === undefined ? undefined : secondsOf(after);
  const to = before === undefined ? undefined : secondsOf(before);
  if (from !== undefined && to !== undefined) {
    return to < from
      ? clock.seconds >= from || clock.seconds <= to
      : clock.seconds >= from && clock.seconds <= to;
  }
  if (from !== undefined) return clock.seconds >= from;
  return to === undefined || clock.seconds <= to;
}

/** A zone as a person's state names it: `home`, or the zone's name. Passive zones name nothing. */
function zoneName(hass: Hass, zone: string): string | undefined {
  const stateObj = hass.states[zone];
  if (!stateObj || stateObj.attributes.passive) return undefined;
  if (zone === "zone.home") return "home";
  const name = stateObj.attributes.friendly_name;
  return typeof name === "string" ? name : undefined;
}

/** Home Assistant's location condition, about the person of the user viewing the dashboard. */
function inLocation(condition: Extract<Condition, { condition: "location" }>, hass: Hass) {
  const id = hass.user?.id;
  const person = id
    ? Object.values(hass.states).find(
        (s) => s?.entity_id.startsWith("person.") === true && s.attributes.user_id === id,
      )
    : undefined;
  if (!person) return false;
  if (condition.locations?.includes(person.state)) return true;
  if (condition.away === true && person.state === "not_home") return true;
  if (!condition.target) return false;
  const zones = [condition.target.entity_id ?? []].flat().filter((zone) => zone in hass.states);
  const inZones = person.attributes.in_zones;
  if (!Array.isArray(inZones) || inZones.length === 0) {
    return person.state !== "not_home" && zones.some((z) => zoneName(hass, z) === person.state);
  }
  if (condition.match_mode === "active_zone") {
    const active = inZones.find((z) => zoneName(hass, String(z)) === person.state);
    return active !== undefined && zones.includes(String(active));
  }
  return inZones.some((z) => zones.includes(String(z)));
}

export function holds(any: AnyCondition, context: ConditionContext): boolean {
  if (isServer(any)) return context.server?.(forServer(any, context.entity)) === true;
  const condition = any as Condition;
  const { hass } = context;
  switch (condition.condition) {
    case "and":
      return condition.conditions.every((c) => holds(c, context));
    case "or":
      return (
        condition.conditions.length === 0 || condition.conditions.some((c) => holds(c, context))
      );
    case "not":
      return !condition.conditions.some((c) => holds(c, context));
    case "user":
      return hass.user !== undefined && condition.users.includes(hass.user.id);
    case "screen":
      return context.screen(condition.media_query);
    case "width": {
      const width = context.width?.();
      if (width === undefined) return false;
      const { above, below } = condition;
      return (above === undefined || width > above) && (below === undefined || width < below);
    }
    case "template":
      return truthy(context.template(condition.template));
    case "count": {
      const { filter, above, below } = condition;
      const count = howManyFit(hass, filter);
      if (above === undefined && below === undefined) return count > 0;
      return (above === undefined || count > above) && (below === undefined || count < below);
    }
    case "time":
      return inTime(condition, hass, context.now ?? new Date());
    case "location":
      return inLocation(condition, hass);
    case "available": {
      const entity = condition.entity ?? context.entity;
      return entity !== undefined && availability(hass, entity) === "ok";
    }
    case "state": {
      const entity = condition.entity ?? context.entity;
      if (!entity) return false;
      const raw = valueOf(context, entity, condition.attribute);
      const value = raw == null ? (condition.attribute ? "" : "unavailable") : String(raw);
      const said = condition.attribute === undefined ? asState : String;
      const isOneOf = (list: string | number | boolean | (string | number | boolean)[]) =>
        [list].flat().some((item) => value === resolved(hass, said(item)));
      if (condition.state !== undefined && !isOneOf(condition.state)) return false;
      return condition.state_not === undefined || !isOneOf(condition.state_not);
    }
    case "numeric_state": {
      const entity = condition.entity ?? context.entity;
      if (!entity) return false;
      const value = number(valueOf(context, entity, condition.attribute));
      if (!Number.isFinite(value)) return false;
      const bound = (limit: number | string) =>
        number(typeof limit === "string" ? resolved(hass, limit) : limit);
      const { above, below } = condition;
      return (
        (above === undefined || value > bound(above)) &&
        (below === undefined || value < bound(below))
      );
    }
  }
}

/** Every template, screen query, width and condition for Home Assistant that conditions need. */
export function needs(conditions: AnyCondition[]): {
  templates: string[];
  screens: string[];
  /** The width conditions, whose answers change as the card is resized. */
  widths: { above?: number | undefined; below?: number | undefined }[];
  /** A time condition: how often to look again, in milliseconds, or 0 for never. */
  clock: number;
  /** Conditions Home Assistant checks, as written (before `forServer`). */
  servers: ServerCondition[];
} {
  const found = {
    templates: [] as string[],
    screens: [] as string[],
    widths: [] as { above?: number | undefined; below?: number | undefined }[],
    clock: 0,
    servers: [] as ServerCondition[],
  };
  const visit = (any: AnyCondition): void => {
    if (isServer(any)) {
      found.servers.push(any);
      return;
    }
    const condition = any as Condition;
    if ("conditions" in condition) condition.conditions.forEach(visit);
    else if (condition.condition === "template") found.templates.push(condition.template);
    else if (condition.condition === "screen") found.screens.push(condition.media_query);
    else if (condition.condition === "width") found.widths.push(condition);
    else if (condition.condition === "time") {
      const exact = [condition.after, condition.before].some((t) => t?.split(":").length === 3);
      const every = exact ? 1000 : 60_000;
      found.clock = found.clock ? Math.min(found.clock, every) : every;
    }
  };
  conditions.forEach(visit);
  return found;
}
