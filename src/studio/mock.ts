// Entity states made up for the Studio preview. They live only in the browser: the preview is
// handed a `hass` whose `states` include them, and actions on them are recorded and played on the
// made-up state instead of reaching Home Assistant.
import { areaOf } from "../ha/entity-filter";
import { domainOf, type Hass, type HassEntity } from "../ha/types";
import { forServer } from "../ha/conditions";
import { isServer } from "../schema/conditions";
import { isMark } from "../schema/found";
import { alarmModeOf } from "../schema/alarm";
import { isMoving } from "../ha/types";

/** What differs from the real entity. `missing` means the entity is not there at all. */
export interface Mock {
  state?: string;
  attributes?: Record<string, unknown>;
  missing?: boolean;
  /** When it last changed: a time, or how long ago (`90s`, `15m`, `2h`, `3d`). Now if left out. */
  last_changed?: string;
  /** The area it is in, and the floor that area is on. One is enough for a house of its own. */
  area?: string;
  floor?: string;
}
export type Mocks = Record<string, Mock>;

export interface MockAction {
  /** The entity it acts on; empty when it acts on none. */
  entity: string;
  /** What would have happened, in words. */
  text: string;
  /** The state afterwards, when the action changes it. */
  after?: Mock;
  /** It stops what was on its way. */
  stops?: boolean;
  /** It turns the entity to its other state, whichever that is. */
  toggles?: boolean;
  /** A step on the way of an action that was told already. */
  step?: boolean;
}

export const PRESETS = ["unavailable", "unknown", "missing", "long_name", "long_value"] as const;
export type Preset = (typeof PRESETS)[number];
export const PRESET_LABELS: Record<Preset | "real" | "custom", string> = {
  real: "Real",
  unavailable: "Unavailable",
  unknown: "Unknown",
  missing: "Missing",
  long_name: "Long name",
  long_value: "Long value",
  custom: "Made up",
};

const OWN: Record<string, readonly string[]> = {
  alarm_control_panel: ["disarmed", "armed_home", "armed_away", "triggered"],
  binary_sensor: ["on", "off"],
  cover: ["open", "closed"],
  device_tracker: ["home", "not_home"],
  lawn_mower: ["mowing", "docked"],
  lock: ["locked", "unlocked"],
  media_player: ["playing", "paused", "off"],
  person: ["home", "not_home"],
  sun: ["above_horizon", "below_horizon"],
  timer: ["active", "idle"],
  update: ["on", "off"],
  vacuum: ["cleaning", "docked"],
  valve: ["open", "closed"],
};
for (const domain of [
  "automation",
  "fan",
  "humidifier",
  "input_boolean",
  "light",
  "siren",
  "switch",
])
  OWN[domain] = ["on", "off"];

/** The states an entity itself can be in, each as it is shown: a light that is on is at 70%. */
export function ownStates(id: string, real: HassEntity | undefined): [string, Mock][] {
  const domain = id.split(".")[0]!;
  const modes = real?.attributes[domain === "climate" ? "hvac_modes" : "options"];
  const states =
    OWN[domain] ??
    (["climate", "select", "input_select"].includes(domain) && Array.isArray(modes)
      ? (modes as unknown[]).filter((mode) => typeof mode === "string").slice(0, 8)
      : []);
  return states.map((state) => [state, { state, ...withMeasure(domain, state, real) }]);
}
/** What goes with a state: how bright, how open. */
function withMeasure(domain: string, state: string, real: HassEntity | undefined): Mock {
  const colors = real?.attributes.supported_color_modes;
  const dims = !Array.isArray(colors) || colors.some((mode) => mode !== "onoff");
  const attributes =
    domain === "light" && state === "on" && dims
      ? { brightness: 179 }
      : (domain === "cover" || domain === "valve") &&
          (!real || real.attributes.current_position !== undefined)
        ? { current_position: state === "open" ? 100 : 0 }
        : undefined;
  return attributes ? { attributes } : {};
}

export const LONG_NAME = "A name that is much longer than any card has room for, to see it wrap";
const LONG_TEXT = "A state that goes on for much longer than the space it is given";
const LONG_NUMBER = "1234567.891";

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
export const isEntityId = (value: unknown): value is string =>
  typeof value === "string" && ENTITY_ID.test(value);

/**
 * A preset. It goes over what the entity shows now (`current`, such as a variant's made-up state), so
 * an entity that is only made up keeps its state and attributes under a long name or a long value,
 * and its lists of modes while it is unavailable.
 */
export function preset(kind: Preset, real: HassEntity | undefined, current?: Mock): Mock {
  const base = plain(current);
  switch (kind) {
    case "unavailable":
    case "unknown": {
      const attributes = keptWhenUnavailable(base?.attributes ?? {});
      return { state: kind, ...(Object.keys(attributes).length ? { attributes } : {}) };
    }
    case "missing":
      return { missing: true };
    case "long_name":
      return after(base, { attributes: { friendly_name: LONG_NAME } });
    case "long_value": {
      const now = base?.state ?? real?.state;
      const numeric = now !== undefined && now !== "" && Number.isFinite(Number(now));
      return after(base, { state: numeric ? LONG_NUMBER : LONG_TEXT });
    }
  }
}

/** A mock without a long name or a long value laid over it; undefined when nothing else is left. */
export function plain(mock: Mock | undefined): Mock | undefined {
  if (!mock || mock.missing) return undefined;
  const { friendly_name, ...attributes } = mock.attributes ?? {};
  const state = mock.state === LONG_TEXT || mock.state === LONG_NUMBER ? undefined : mock.state;
  const kept = {
    ...(state !== undefined && state !== "unavailable" && state !== "unknown" ? { state } : {}),
    ...(friendly_name !== undefined && friendly_name !== LONG_NAME
      ? { attributes: { friendly_name, ...attributes } }
      : Object.keys(attributes).length
        ? { attributes }
        : {}),
    ...(mock.last_changed !== undefined ? { last_changed: mock.last_changed } : {}),
  };
  return Object.keys(kept).length ? kept : undefined;
}

/** What a mock shows, for the states panel: a long name or value counts over other made-up data. */
export function shownPreset(
  mock: Mock | undefined,
  real: HassEntity | undefined,
): Preset | "real" | "custom" {
  const kind = presetOf(mock, real);
  if (kind !== "custom") return kind;
  if (mock?.attributes?.friendly_name === LONG_NAME) return "long_name";
  if (mock?.state === "unavailable" || mock?.state === "unknown") return mock.state;
  if (mock?.state === LONG_TEXT || mock?.state === LONG_NUMBER) return "long_value";
  return kind;
}

/** Which preset a mock is, or `custom`. */
export function presetOf(
  mock: Mock | undefined,
  real: HassEntity | undefined,
): Preset | "real" | "custom" {
  if (mock === undefined) return "real";
  // Where it is says nothing of its state; `same` leaves out what is undefined.
  const shown = { ...mock, area: undefined, floor: undefined };
  for (const kind of PRESETS) if (same(preset(kind, real), shown)) return kind;
  return "custom";
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const AGO = /^(\d+)\s*(s|m|h|d)$/;
const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/**
 * A made-up state that is a time to come, `in 24m`, for a sensor that holds one; any other as it is.
 * Half a minute later than asked, so that it reads as asked for that long.
 */
function stateOf(state: string, attributes: Record<string, unknown>, now: string): string {
  const ahead = attributes.device_class === "timestamp" && /^in (.+)$/.exec(state.trim());
  const past = ahead && AGO.test(ahead[1]!) && timeOf(ahead[1]!, now);
  return past ? new Date(2 * Date.parse(now) - Date.parse(past) + 30_000).toISOString() : state;
}

/** A timer's end is an attribute, which can be a time to come as well. */
const withEnd = (attributes: Record<string, unknown>, now: string): Record<string, unknown> =>
  typeof attributes.finishes_at === "string"
    ? {
        ...attributes,
        finishes_at: stateOf(attributes.finishes_at, { device_class: "timestamp" }, now),
      }
    : attributes;

/** A time given as how long ago (`15m`) or as a date, as an ISO string; undefined if neither. */
export function timeOf(value: string, now = new Date().toISOString()): string | undefined {
  const ago = AGO.exec(value.trim());
  if (ago) {
    const ms = Number(ago[1]) * UNIT_MS[ago[2] as keyof typeof UNIT_MS];
    return new Date(Date.parse(now) - ms).toISOString();
  }
  // A number alone is no time: the browser would read 10 as a month.
  if (/^\d+$/.test(value.trim())) return undefined;
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : new Date(at).toISOString();
}

/**
 * What Home Assistant still writes for an entity that is unavailable: the attributes every entity
 * has and its domain's capabilities. The rest (a temperature, a version, a forecast) is dropped.
 */
const KEPT_UNAVAILABLE = new Set([
  "friendly_name",
  "icon",
  "entity_picture",
  "supported_features",
  "device_class",
  "unit_of_measurement",
  "assumed_state",
  "attribution",
  "restored",
  "editable",
  "supported_color_modes",
  "min_color_temp_kelvin",
  "max_color_temp_kelvin",
  "min_mireds",
  "max_mireds",
  "effect_list",
  "hvac_modes",
  "min_temp",
  "max_temp",
  "target_temp_step",
  "fan_modes",
  "fan_speed_list",
  "preset_modes",
  "swing_modes",
  "swing_horizontal_modes",
  "min_humidity",
  "max_humidity",
  "available_modes",
  "source_list",
  "sound_mode_list",
  "options",
  "min",
  "max",
  "step",
  "mode",
  "state_class",
  "operation_list",
  "available_tones",
]);
const keptWhenUnavailable = (attributes: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(attributes).filter(([key]) => KEPT_UNAVAILABLE.has(key)));

/** The states with the mocks laid over them; the real map is not changed. */
export function mockedStates(
  states: Hass["states"],
  mocks: Mocks,
  now = new Date().toISOString(),
): Hass["states"] {
  if (Object.keys(mocks).length === 0) return states;
  const out = { ...states };
  for (const [id, mock] of Object.entries(mocks)) {
    if (mock.missing) {
      delete out[id];
      continue;
    }
    const base: HassEntity = states[id] ?? {
      entity_id: id,
      state: "unknown",
      attributes: {},
      last_changed: now,
      last_updated: now,
    };
    const changed = mock.state !== undefined && mock.state !== base.state;
    const since = mock.last_changed !== undefined ? timeOf(mock.last_changed, now) : undefined;
    const attributes = {
      ...(mock.state === "unavailable" ? keptWhenUnavailable(base.attributes) : base.attributes),
      ...mock.attributes,
    };
    out[id] = {
      ...base,
      state: stateOf(mock.state ?? base.state, attributes, now),
      attributes: withEnd(attributes, now),
      ...(changed ? { last_changed: now, last_updated: now } : {}),
      ...(since ? { last_changed: since, last_updated: since } : {}),
    };
  }
  return out;
}

/** Where a made-up entity is, which stays when its state is made up anew. */
export const placeOf = ({ area, floor }: Mock = {}): Mock => ({
  ...(area !== undefined && { area }),
  ...(floor !== undefined && { floor }),
});

/**
 * Whether the mocks are a house of their own: one of them is in an area. Then nothing of the real
 * house is there, so that what looks over a whole house shows the same in every one.
 */
export const isHouse = (mocks: Mocks): boolean =>
  Object.values(mocks).some((mock) => mock.area !== undefined);

/** Icons of areas that are made up, by a word of their id. */
const AREA_ICONS: [RegExp, string][] = [
  [/kitchen/, "mdi:silverware-fork-knife"],
  [/living/, "mdi:sofa"],
  [/bed/, "mdi:bed"],
  [/bath/, "mdi:shower"],
  [/hall/, "mdi:coat-rack"],
  [/study|office/, "mdi:desk"],
  [/garden/, "mdi:flower"],
];
/** An id in words: `living_room` is "Living room". */
const named = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1).replaceAll("_", " ");

/** The Home Assistant that is shown: with the mocks laid over it, or the house they make. */
export function mockedHome(hass: Hass, mocks: Mocks, now = new Date().toISOString()): Hass {
  const madeUp = (id: string) => mocks[id] !== undefined;
  if (!isHouse(mocks)) return { ...hass, states: mockedStates(hass.states, mocks, now), madeUp };
  const areas: NonNullable<Hass["areas"]> = {};
  const floors: NonNullable<Hass["floors"]> = {};
  const entities: NonNullable<Hass["entities"]> = {};
  for (const [id, { area, floor }] of Object.entries(mocks)) {
    entities[id] = { area_id: area ?? null };
    if (area === undefined) continue;
    const icon = AREA_ICONS.find(([word]) => word.test(area))?.[1] ?? "mdi:texture-box";
    areas[area] = { name: named(area), icon, ...areas[area], ...(floor && { floor_id: floor }) };
    if (floor !== undefined) floors[floor] = { name: named(floor) };
  }
  return {
    ...hass,
    madeUp,
    states: mockedStates({}, mocks, now),
    entities,
    devices: {},
    areas,
    floors,
  };
}

type Home = Pick<Hass, "states" | "entities" | "devices">;

/** The entities a service call is aimed at: those it names, and its domain's in an area it names. */
export function targetsOf(
  data: Record<string, unknown> | undefined,
  domain?: string,
  home?: Home,
): string[] {
  if (!data) return [];
  const target = (data.target ?? {}) as Record<string, unknown>;
  const all = (key: string) =>
    [data[key], target[key]].flatMap((value) => (Array.isArray(value) ? value : [value]));
  const areas = all("area_id").filter((area) => typeof area === "string");
  const inAreas =
    home && areas.length
      ? Object.keys(home.states).filter(
          (id) =>
            (domain === "homeassistant" || domainOf(id) === domain) &&
            areas.includes(areaOf(home, id)!),
        )
      : [];
  return [...new Set([...all("entity_id").filter(isEntityId), ...inAreas])];
}

/** A made-up line round the entity's value: Home Assistant has no history of what it never had. */
const LINE = [0.62, 0.7, 0.78, 0.8, 0.74, 0.6, 0.44, 0.3, 0.22, 0.2, 0.28, 0.4, 0.5];
export function madeUpHistory(state: string | undefined): number[] | undefined {
  if (state === undefined) return undefined;
  const value = state.trim() && Number.isFinite(Number(state)) ? Number(state) : 50;
  const swing = Math.abs(value) / 2 || 1;
  return LINE.map((at) => value + (0.5 - at) * swing);
}

/**
 * A `hass` that shows the mocks and keeps calls on mocked entities from Home Assistant. In a demo,
 * every entity counts as mocked, and no call reaches Home Assistant at all.
 */
export function mockedHass(
  hass: Hass,
  mocks: Mocks,
  record: (action: MockAction) => void,
  demo = false,
): Hass {
  if (!demo && Object.keys(mocks).length === 0) return hass;
  const home = mockedHome(hass, mocks);
  const { states } = home;
  // Nothing of a made-up house is in the real one, whatever an area there is called.
  const contained = demo || isHouse(mocks);
  return {
    ...home,
    // An entity Home Assistant has keeps its own history, whatever its state is here.
    madeUpHistory: (id) => (hass.states[id] ? undefined : madeUpHistory(states[id]?.state)),
    callService: (domain, service, data, target) => {
      // Home Assistant's own parts may give the target apart from the data.
      const targets = targetsOf(target ? { ...data, target } : data, domain, home);
      const mocked = contained ? targets : targets.filter((id) => Object.hasOwn(mocks, id));
      if (mocked.length === 0) {
        if (!contained)
          return target
            ? hass.callService(domain, service, data, target)
            : hass.callService(domain, service, data);
        record({ entity: "", text: `would run ${describe(domain, service, data ?? {})}` });
      }
      for (const entity of mocked) record(played(entity, states[entity], domain, service, data));
      return Promise.resolve(undefined);
    },
  };
}

const describe = (domain: string, service: string, data: Record<string, unknown>): string => {
  const rest = Object.entries(data).filter(([key]) => key !== "entity_id" && key !== "target");
  const shown = rest
    .map(([key, value]) => `${key}: ${key === "code" ? "••••" : JSON.stringify(value)}`)
    .join(", ");
  return `${domain}.${service}${shown ? ` (${shown})` : ""}`;
};

const ON_OFF: Record<string, [string, string]> = {
  cover: ["open", "closed"],
  lock: ["locked", "unlocked"],
  valve: ["open", "closed"],
};

/** Where a service leaves an entity that does one thing or another. */
const LEFT_IN: Record<string, Record<string, string>> = {
  lawn_mower: { start_mowing: "mowing", pause: "paused", dock: "returning" },
  timer: { start: "active", pause: "paused", cancel: "idle", finish: "idle" },
  vacuum: { start: "cleaning", pause: "paused", stop: "idle", return_to_base: "returning" },
};

/** When a timer that starts now ends: after what it had left, or all of it. */
function endOf({ state, attributes }: HassEntity): string | undefined {
  const left = state === "paused" ? attributes.remaining : attributes.duration;
  const [seconds = 0, minutes = 0, hours = 0] = String(left ?? "")
    .split(":")
    .map(Number)
    .toReversed();
  const all = hours * 3600 + minutes * 60 + seconds;
  return all > 0 ? new Date(Date.now() + all * 1000).toISOString() : undefined;
}

/** What a cover or a valve that can be stopped says among its `supported_features`. */
const STOP = 8;

/** A service call on a mocked entity, and the state it would plausibly leave behind. */
export function played(
  entity: string,
  now: HassEntity | undefined,
  domain: string,
  service: string,
  data: Record<string, unknown> = {},
): MockAction {
  const text = describe(domain, service, data);
  const toggles = service === "toggle" && isMoving(now);
  // One that says it cannot stop turns round.
  const stopping = Number(now?.attributes.supported_features ?? STOP) & STOP;
  if (/^stop_(cover|valve)$/.test(service) || (toggles && stopping)) {
    if (!isMoving(now)) return { entity, text };
    const at = now!.attributes.current_position;
    return { entity, text, after: { state: at === 0 ? "closed" : "open" }, stops: true };
  }
  if (toggles)
    return { entity, text, after: { state: now!.state === "opening" ? "closed" : "open" } };
  const after = playedState(entity, now, service, data);
  const turned = service === "toggle" ? { toggles: true } : {};
  return after ? { entity, text, after, ...turned } : { entity, text };
}

function playedState(
  entity: string,
  now: HassEntity | undefined,
  service: string,
  data: Record<string, unknown>,
): Mock | undefined {
  if (!now || now.state === "unavailable") return undefined;
  const kind = entity.split(".")[0]!;
  const [on, off] = ON_OFF[kind] ?? ["on", "off"];
  const attributes: Record<string, unknown> = {};
  const value = (key: string): unknown => data[key];
  // Straight to the mode, without the delay a real panel may take.
  const mode = kind === "alarm_control_panel" ? alarmModeOf(service) : undefined;
  if (mode) return { state: mode };
  const left = LEFT_IN[kind]?.[service];
  if (left) {
    const finishes_at = left === "active" ? endOf(now) : undefined;
    return { state: left, ...(finishes_at && { attributes: { finishes_at } }) };
  }
  // One that never says how far it is open does not begin to.
  const at = (current_position: number, state: string): Mock =>
    now.attributes.current_position === undefined
      ? { state }
      : { state, attributes: { current_position } };
  switch (service) {
    case "toggle":
      return { state: now.state === on ? off : on };
    case "turn_on":
      for (const key of ["brightness", "color_temp_kelvin", "hs_color", "percentage", "effect"])
        if (value(key) !== undefined) attributes[key] = value(key);
      if (value("brightness_pct") !== undefined)
        attributes.brightness = Math.round((Number(value("brightness_pct")) / 100) * 255);
      return { state: "on", ...(Object.keys(attributes).length ? { attributes } : {}) };
    case "turn_off":
      return { state: "off" };
    case "open_cover":
    case "open_valve":
      return at(100, "open");
    case "close_cover":
    case "close_valve":
      return at(0, "closed");
    case "set_cover_position":
    case "set_valve_position": {
      const position = Number(value("position"));
      return {
        state: position > 0 ? "open" : "closed",
        attributes: { current_position: position },
      };
    }
    case "set_cover_tilt_position":
      return { attributes: { current_tilt_position: Number(value("tilt_position")) } };
    case "lock":
      return { state: "locked" };
    case "unlock":
      return { state: "unlocked" };
    case "select_option":
      return { state: String(value("option")) };
    case "set_value":
      return { state: String(value("value")) };
    case "set_percentage":
      return { attributes: { percentage: Number(value("percentage")) } };
    case "volume_set":
      return { attributes: { volume_level: Number(value("volume_level")) } };
    case "set_hvac_mode":
      return { state: String(value("hvac_mode")) };
    // A water heater's state is its operation mode.
    case "set_operation_mode":
      if (kind === "water_heater" && value("operation_mode") !== undefined) {
        const mode = String(value("operation_mode"));
        return { state: mode, attributes: { operation_mode: mode } };
      }
      break;
    case "set_temperature":
      for (const key of ["temperature", "target_temp_low", "target_temp_high"])
        if (value(key) !== undefined) attributes[key] = Number(value(key));
      return { attributes };
    case "set_humidity":
      return { attributes: { humidity: Number(value("humidity")) } };
  }
  if (service.startsWith("set_") && service.endsWith("_mode")) {
    const field = service.slice(4);
    if (value(field) !== undefined) return { attributes: { [field]: value(field) } };
  }
  return undefined;
}

/** A mock with a played action laid over it. */
export function after(mock: Mock | undefined, change: Mock): Mock {
  const attributes = { ...mock?.attributes, ...change.attributes };
  const state = change.state ?? mock?.state;
  return {
    ...(state !== undefined ? { state } : {}),
    ...(Object.keys(attributes).length ? { attributes } : {}),
    ...placeOf(mock),
  };
}

/** Entity ids a resolved configuration names, in order, once each. */
export function entitiesIn(config: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      for (const [key, inner] of Object.entries(value)) {
        if ((key === "entity" || key === "entity_id") && isEntityId(inner)) {
          // Stands for whichever entity fits a filter.
          if (!isMark(inner)) found.add(inner);
        } else if (key === "entity_id" && Array.isArray(inner))
          inner.filter(isEntityId).forEach((id) => found.add(id));
        else walk(inner);
      }
    }
  };
  walk(config);
  return [...found];
}

/**
 * What a gesture on an entity would do, one for each mocked entity it acts on; none when it acts on
 * nothing made up, and goes on.
 */
export function interceptedActions(
  config: Record<string, unknown>,
  gesture: string,
  mocks: Mocks,
  home: Home,
  isDemo = false,
): MockAction[] {
  const action = (config[`${gesture}_action`] ?? defaultAction(config, gesture)) as
    Record<string, unknown> | undefined;
  const entity = typeof config.entity === "string" ? config.entity : undefined;
  const kind = action?.action;
  const demo = isDemo || isHouse(mocks);
  const isMocked = (id: string): boolean => demo || Object.hasOwn(mocks, id);
  if (kind === "toggle" || kind === "more-info") {
    if (!entity || !isMocked(entity)) return [];
    if (kind === "more-info") return [{ entity, text: "would open its more-info dialog" }];
    return [played(entity, home.states[entity], "homeassistant", "toggle")];
  }
  if (kind === "perform-action" || kind === "call-service") {
    const name = String(action?.perform_action ?? action?.service ?? "");
    const [domain = "", service = ""] = name.split(".");
    const data = { ...(action?.data as object), ...(action?.service_data as object) } as Record<
      string,
      unknown
    >;
    const target = action?.target as Record<string, unknown> | undefined;
    const ids = targetsOf({ ...data, ...(target ? { target } : {}) }, domain, home);
    const mocked = ids.filter(isMocked);
    if (mocked.length)
      return mocked.map((id) => played(id, home.states[id], domain, service, data));
    return demo ? [{ entity: "", text: `would run ${describe(domain, service, data)}` }] : [];
  }
  if (!demo) return [];
  // In a demo nothing leaves the preview: not a page, a link, Assist or an event for another card.
  // A pop-up in the preview opens there (its `#` path), so that one goes on.
  const would = (text: string): MockAction[] => [{ entity: "", text: `would ${text}` }];
  if (kind === "navigate") {
    const path = String(action?.navigation_path ?? "");
    return path.startsWith("#") ? [] : would(`go to ${path}`);
  }
  if (kind === "url") return would(`open ${String(action?.url_path ?? "")}`);
  if (kind === "assist") return would("open Assist");
  if (kind === "fire-dom-event") return would("fire an event for other cards");
  return [];
}

// Home Assistant's own defaults when a card leaves an action out.
const defaultAction = (config: Record<string, unknown>, gesture: string) =>
  gesture === "tap" && config.entity ? { action: "more-info" } : undefined;

/** A variant's `states`, where a preset may be given by name, as mocks. */
export function mocksOf(states: Record<string, unknown> | undefined, real: Hass["states"]): Mocks {
  const out: Mocks = {};
  for (const [id, value] of Object.entries(states ?? {})) {
    if (typeof value === "string" && (PRESETS as readonly string[]).includes(value))
      out[id] = preset(value as Preset, real[id]);
    else if (value && typeof value === "object") out[id] = value as Mock;
  }
  return out;
}

/** Mocks as a variant keeps them: a preset by its name. */
export function statesOf(mocks: Mocks, real: Hass["states"]): Record<string, Mock | Preset> {
  const out: Record<string, Mock | Preset> = {};
  for (const [id, mock] of Object.entries(mocks)) {
    const kind = presetOf(mock, real[id]);
    out[id] = kind === "custom" || kind === "real" || mock.area !== undefined ? mock : kind;
  }
  return out;
}

/**
 * The made-up entities that templates and conditions in Home Assistant's format read in a
 * configuration, which Home Assistant works out with the real states: a template naming one, or
 * one that reads `entity` in a part whose own entity is made up; a condition naming one, or one
 * about the part's own entity when that is made up.
 */
export function templatesOnMocks(config: unknown, mocks: Mocks): string[] {
  const ids = Object.keys(mocks);
  if (!ids.length) return [];
  const found = new Set<string>();
  const visit = (value: unknown, own: string | undefined): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, own);
      return;
    }
    if (!value || typeof value !== "object") return;
    const node = value as Record<string, unknown>;
    if (isServer(node)) {
      const named = forServer(node, own).entity_id;
      for (const id of [named].flat())
        if (typeof id === "string" && Object.hasOwn(mocks, id)) found.add(id);
    }
    const entity = typeof node.entity === "string" && !isServer(node) ? node.entity : own;
    for (const [key, child] of Object.entries(node)) {
      if ((key === "template" || key === "value_template") && typeof child === "string") {
        for (const id of ids) if (child.includes(id)) found.add(id);
        if (entity && Object.hasOwn(mocks, entity) && /\bentity\b/.test(child)) found.add(entity);
      } else visit(child, entity);
    }
  };
  visit(config, undefined);
  return [...found].sort();
}
