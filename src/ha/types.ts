// The parts of Home Assistant's frontend objects this library uses.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed: string;
  last_updated: string;
}

export interface HassConnection {
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: Record<string, unknown>,
    options?: { resubscribe?: boolean },
  ): Promise<() => Promise<void> | void>;
  /** "ready" after every reconnect (home-assistant-js-websocket). */
  addEventListener?(event: "ready", listener: () => void): void;
  removeEventListener?(event: "ready", listener: () => void): void;
  sendMessagePromise<T>(message: Record<string, unknown>): Promise<T>;
}

/** What the frontend knows of an entity from the registry; one without a unique id has none. */
export interface HassRegistryEntry {
  area_id?: string | null;
  device_id?: string | null;
  labels?: string[];
  hidden?: boolean;
  /** `diagnostic` or `config`: about the device, not what it is there for. */
  entity_category?: string | null;
}

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  connection: HassConnection;
  /** In the Studio's preview: a day or so of values for an entity made up there, oldest first. */
  madeUpHistory?: (entity: string) => number[] | undefined;
  /** In the Studio's preview: whether an entity's state, and since when it has it, is made up. */
  madeUp?: (entity: string) => boolean;
  entities?: Record<string, HassRegistryEntry | undefined>;
  devices?: Record<
    string,
    | {
        area_id?: string | null;
        labels?: string[];
        name?: string | null;
        name_by_user?: string | null;
      }
    | undefined
  >;
  areas?: Record<
    string,
    | {
        name?: string;
        icon?: string | null;
        floor_id?: string | null;
        labels?: string[];
        /** The sensor chosen for its temperature, in the area's own settings. */
        temperature_entity_id?: string | null;
      }
    | undefined
  >;
  floors?: Record<string, { name?: string; icon?: string | null } | undefined>;
  /** `time_zone` is "server" or "local": whose clock times are read on. */
  locale?: { language: string; time_format?: string; time_zone?: string; number_format?: string };
  config?: { unit_system?: { temperature?: string }; time_zone?: string };
  user?: { id: string; is_admin?: boolean };
  callService(
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: Record<string, unknown>,
  ): Promise<unknown>;
  formatEntityState(entity: HassEntity, state?: string): string;
  formatEntityAttributeValue(entity: HassEntity, attribute: string, value?: unknown): string;
  /** Home Assistant's own words; an empty string for a key it does not have. */
  localize?: (key: string, values?: Record<string, unknown>) => string;
  /** Home Assistant's themes, and whether the page is dark now. */
  themes?: { darkMode?: boolean; themes?: Record<string, Record<string, unknown>> };
}

export const domainOf = (entityId: string): string => entityId.split(".")[0]!;

export type Availability = "ok" | "missing" | "unavailable" | "unknown" | "none";

/** `none` means there is no entity to speak of; `missing` means the configured one isn't there. */
// Their state is the time they were last used, so `unknown` only means never used yet.
const USED_AT = new Set(["button", "input_button", "scene", "event"]);

export function availability(hass: Hass, entityId: string | undefined): Availability {
  if (!entityId) return "none";
  const state = hass.states[entityId]?.state;
  if (state === undefined) return "missing";
  if (state === "unknown" && USED_AT.has(domainOf(entityId))) return "ok";
  return state === "unavailable" || state === "unknown" ? state : "ok";
}

const INACTIVE = new Set([
  "off",
  "closed",
  "idle",
  "standby",
  "paused",
  "not_home",
  "locked",
  "disarmed",
  "docked",
]);
const STATELESS = new Set(["button", "input_button", "scene", "sensor", "number", "input_number"]);

/**
 * The domains Home Assistant colours by their state (its STATE_COLORED_DOMAIN, 2026.12); any other
 * is drawn in its one icon colour.
 */
const COLORED = new Set([
  "alarm_control_panel",
  "alert",
  "automation",
  "binary_sensor",
  "calendar",
  "camera",
  "climate",
  "cover",
  "device_tracker",
  "fan",
  "group",
  "humidifier",
  "input_boolean",
  "lawn_mower",
  "light",
  "lock",
  "media_player",
  "person",
  "plant",
  "remote",
  "schedule",
  "script",
  "siren",
  "sun",
  "switch",
  "timer",
  "update",
  "vacuum",
  "valve",
  "water_heater",
  "weather",
]);

/** Dark enough for white text on it. */
export const PLAIN_FILL = "#2673cc";
/**
 * What has no colour of its own while it is on, in place of Home Assistant's amber, which is left
 * to lights; dark mode's blue comes from the page's root (`applyGlobalTheme`).
 */
const PLAIN_COLOR = `var(--tangram-plain-active-color, var(--tgs-plain-active-color, ${PLAIN_FILL}))`;
/** The domains to which Home Assistant gives that amber by name (2026.12), lights apart. */
const PLAIN = new Set(["binary_sensor", "switch"]);

/**
 * Off, unavailable or missing: what Bubble Card fades. Entities without an on and off (sensors,
 * buttons, scenes, numbers) are never off while they have a state.
 */
export function isOff(entity: HassEntity | undefined): boolean {
  if (!entity) return true;
  if (entity.state === "unknown" && USED_AT.has(domainOf(entity.entity_id))) return false;
  if (entity.state === "unavailable" || entity.state === "unknown") return true;
  return !STATELESS.has(domainOf(entity.entity_id)) && INACTIVE.has(entity.state);
}

/**
 * What a card about an entity goes by for its colour. A thermostat whose integration does not say
 * what it is doing (`hvac_action`) is on, but may well be waiting: as one that waits, it has none.
 */
export function asItWorks(entity: HassEntity | undefined): HassEntity | undefined {
  if (!entity || domainOf(entity.entity_id) !== "climate" || !isActive(entity)) return entity;
  if (typeof entity.attributes.hvac_action === "string") return entity;
  return { ...entity, attributes: { ...entity.attributes, hvac_action: "idle" } };
}

/** Whether an entity is on and at work: a thermostat that waits is on, but heats and cools nothing. */
export function isAtWork(entity: HassEntity | undefined): boolean {
  const action = asItWorks(entity)?.attributes.hvac_action;
  const waits = !!entity && domainOf(entity.entity_id) === "climate" && typeof action === "string";
  return isActive(entity) && !(waits && (HVAC_ACTION_COLOR[action] ?? "off") === "off");
}

const TINTED = new Set([
  "light",
  "switch",
  "input_boolean",
  "fan",
  "humidifier",
  "siren",
  "climate",
  "water_heater",
  "valve",
  "vacuum",
  "lawn_mower",
  "timer",
]);

/** Whether a card for the entity is coloured while it is on, unless `tint` says: by its domain. */
export const isTinted = (entity: string | undefined): boolean =>
  entity !== undefined && TINTED.has(domainOf(entity));

/** Neither on nor off: an entity with a state but no on and off (a sensor, a number, a button). */
export function isStateless(entity: HassEntity | undefined): boolean {
  if (!entity || entity.state === "unavailable") return false;
  return STATELESS.has(domainOf(entity.entity_id)) && !isOff(entity);
}

export function isActive(entity: HassEntity | undefined): boolean {
  if (!entity || entity.state === "unavailable" || entity.state === "unknown") return false;
  return !STATELESS.has(domainOf(entity.entity_id)) && !INACTIVE.has(entity.state);
}

// What a climate entity is doing, as the mode whose colour shows it; Home Assistant's frontend
// colours climate this way (2026.11). Idle reads as off: a heater that waits is not heating.
const HVAC_ACTION_COLOR: Record<string, string> = {
  cooling: "cool",
  defrosting: "heat",
  drying: "dry",
  fan: "fan_only",
  heating: "heat",
  idle: "off",
  off: "off",
  preheating: "heat",
};
const INACTIVE_COLOR = "var(--state-inactive-color, var(--disabled-color))";

export const isLocked = (entity: HassEntity | undefined): boolean =>
  !!entity && domainOf(entity.entity_id) === "lock" && entity.state === "locked";

/**
 * The icon of an entity that is off, before a theme's `--tangram-icon-off-*`: the text colour, faded.
 * A locked lock is as it should be, not switched off, so it keeps Home Assistant's green.
 */
export function offIcon(entity: HassEntity | undefined): { color: string; opacity: string } {
  return isLocked(entity)
    ? { color: stateColor(entity), opacity: "1" }
    : { color: "var(--primary-text-color)", opacity: "0.6" };
}

/** A light's colour when every channel is this close to white is drawn as [225,225,210] instead. */
const NEAR_WHITE = 40;

const scaled = (color: string, factor: string): string =>
  `rgb(from ${color} ${["r", "g", "b"].map((c) => `round(calc(${c} * ${factor}))`).join(" ")})`;

/**
 * A light's own colour, shaded as Bubble Card shades it: the icon is the colour times
 * `--tangram-light-icon-factor`, and a slider's fill is the icon's colour times
 * `--tangram-light-fill-factor`, each rounded. The defaults for dark mode come from the page's
 * root (`applyGlobalTheme`). A factor of 1 for both draws the colour as it is.
 */
export function lightShade(rgb: number[], part: "icon" | "fill" = "icon"): string {
  const base = rgb.every((c) => c >= 255 - NEAR_WHITE) ? [225, 225, 210] : rgb;
  const icon = scaled(
    `rgb(${base.join(",")})`,
    "var(--tangram-light-icon-factor, var(--tgs-light-icon-factor, 0.8))",
  );
  return part === "icon"
    ? icon
    : scaled(icon, "var(--tangram-light-fill-factor, var(--tgs-light-fill-factor, 1.16))");
}

const slug = (text: string): string => text.toLowerCase().replaceAll(/[^a-z0-9]+/g, "_");

/**
 * A light's own colour, unless a theme (`--tangram-light-color`, and `--tangram-sub-light-color`
 * through a sub-button's `--tgs-light-color`) or a part's `use_light_color` gives another.
 */
const lightColor = (own: string): string =>
  `var(--tgs-light-color, var(--tangram-light-color, ${own}))`;

/**
 * What an on light is drawn in with `use_light_color: false`, and one that reports no colour unless a
 * theme gives it one (`--tangram-plain-light-color`): any entity's colour while on.
 */
export const PLAIN_LIGHT_COLOR =
  "var(--tangram-active-color, var(--state-light-on-color, var(--state-light-active-color, " +
  "var(--state-active-color, var(--primary-color)))))";

/** The variables a part's `use_light_color` sets on it, for itself and the parts inside it. */
export function lightVariables(lightColorOption: unknown): Record<string, string> {
  if (typeof lightColorOption !== "boolean") return {};
  const value = lightColorOption ? "initial" : PLAIN_LIGHT_COLOR;
  return {
    "--tangram-light-color": value,
    "--tangram-sub-light-color": value,
    "--tgs-light-color": value,
  };
}

/**
 * The colour Home Assistant gives an entity in its state, as a chain of its own theme variables:
 * by device class, by state, then active or inactive for the domain and for everything. Names keep
 * underscores (`--state-alarm_control_panel-armed_away-color`), as Home Assistant's do. A light shows
 * its own colour, and a kind Home Assistant does not colour (a sensor, a select) its icon colour.
 * `own` leaves out the theme's one colour for everything that is on, as a forecast's weather needs.
 */
export function stateColor(
  entity: HassEntity | undefined,
  part: "icon" | "fill" | "own" = "icon",
): string {
  if (!entity || entity.state === "unavailable" || entity.state === "unknown")
    return INACTIVE_COLOR;
  let active = isActive(entity);
  const rgb = entity.attributes.rgb_color;
  if (active && Array.isArray(rgb) && rgb.length === 3) {
    return lightColor(lightShade(rgb.map(Number), part === "fill" ? "fill" : "icon"));
  }
  const domain = domainOf(entity.entity_id);
  // A light with no colour (brightness only).
  if (active && domain === "light") {
    const plain = `var(--tangram-plain-light-color, ${PLAIN_LIGHT_COLOR})`;
    return lightColor(part === "fill" ? `var(--tangram-plain-light-fill-color, ${plain})` : plain);
  }
  if (!COLORED.has(domain)) {
    const own = "var(--state-icon-color, var(--primary-color))";
    // A number's slider is filled in the theme's one colour, as Bubble Card's; its icon is not.
    if (part === "fill" && (domain === "number" || domain === "input_number"))
      return `var(--tangram-number-slider-color, var(--tangram-active-color, ${PLAIN_COLOR}))`;
    return active || part === "fill" ? `var(--tangram-active-color, ${own})` : own;
  }
  let state = slug(entity.state);
  const action = entity.attributes.hvac_action;
  if (domain === "climate" && typeof action === "string") {
    state = HVAC_ACTION_COLOR[action] ?? "off";
    active = state !== "off";
  }
  const deviceClass = entity.attributes.device_class;
  const kind = active ? "active" : "inactive";
  // One colour for everything that is on, as a theme may give; climate keeps the colour of what it
  // is doing.
  const themed = active && domain !== "climate" && part !== "own";
  const chain = [
    ...(themed ? ["var(--tangram-active-color"] : []),
    ...(typeof deviceClass === "string"
      ? [`var(--state-${domain}-${slug(deviceClass)}-${state}-color`]
      : []),
    `var(--state-${domain}-${state}-color`,
    ...(themed && PLAIN.has(domain) ? [] : [`var(--state-${domain}-${kind}-color`]),
    ...(themed ? [] : [`var(--state-${kind}-color`]),
  ];
  const last = themed ? PLAIN_COLOR : active ? "var(--primary-color)" : "var(--disabled-color)";
  return chain.reduceRight((inner, opening) => `${opening}, ${inner})`, last);
}

/** Whether a cover or a valve is on its way. */
export const isMoving = (entity: HassEntity | undefined): boolean =>
  entity?.state === "opening" || entity?.state === "closing";
