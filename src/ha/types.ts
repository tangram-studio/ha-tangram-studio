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
  sendMessagePromise<T>(message: Record<string, unknown>): Promise<T>;
}

/** What the frontend knows of an entity from the registry; one without a unique id has none. */
export interface HassRegistryEntry {
  area_id?: string | null;
  device_id?: string | null;
  labels?: string[];
  hidden?: boolean;
}

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  connection: HassConnection;
  entities?: Record<string, HassRegistryEntry | undefined>;
  devices?: Record<string, { area_id?: string | null; labels?: string[] } | undefined>;
  areas?: Record<
    string,
    { name?: string; icon?: string | null; floor_id?: string | null } | undefined
  >;
  /** `time_zone` is "server" or "local": whose clock times are read on. */
  locale?: { language: string; time_format?: string; time_zone?: string };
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
 * Off, unavailable or missing: what Bubble Card fades. Entities without an on and off (sensors,
 * buttons, scenes, numbers) are never off while they have a state.
 */
export function isOff(entity: HassEntity | undefined): boolean {
  if (!entity) return true;
  if (entity.state === "unknown" && USED_AT.has(domainOf(entity.entity_id))) return false;
  if (entity.state === "unavailable" || entity.state === "unknown") return true;
  return !STATELESS.has(domainOf(entity.entity_id)) && INACTIVE.has(entity.state);
}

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
 * through a sub-button's `--tgs-light-color`) or a part's `light_color` gives another.
 */
const lightColor = (own: string): string =>
  `var(--tgs-light-color, var(--tangram-light-color, ${own}))`;

/** What an on light is drawn in with `light_color: false`: any entity's colour while on. */
export const PLAIN_LIGHT_COLOR =
  "var(--tangram-active-color, var(--state-light-on-color, var(--state-light-active-color, " +
  "var(--state-active-color, var(--primary-color)))))";

/** The variables a part's `light_color` sets on it, for itself and the parts inside it. */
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
 * its own colour.
 */
export function stateColor(entity: HassEntity | undefined, part: "icon" | "fill" = "icon"): string {
  if (!entity || entity.state === "unavailable" || entity.state === "unknown")
    return INACTIVE_COLOR;
  let active = isActive(entity);
  const rgb = entity.attributes.rgb_color;
  if (active && Array.isArray(rgb) && rgb.length === 3) {
    return lightColor(lightShade(rgb.map(Number), part));
  }
  const domain = domainOf(entity.entity_id);
  // A light with no colour (brightness only) is drawn as a white one, as Bubble Card draws it.
  if (active && domain === "light") return lightColor(lightShade([255, 255, 255], part));
  let state = slug(entity.state);
  const action = entity.attributes.hvac_action;
  if (domain === "climate" && typeof action === "string") {
    state = HVAC_ACTION_COLOR[action] ?? "off";
    active = state !== "off";
  }
  const deviceClass = entity.attributes.device_class;
  const kind = active ? "active" : "inactive";
  const chain = [
    ...(typeof deviceClass === "string"
      ? [`--state-${domain}-${slug(deviceClass)}-${state}-color`]
      : []),
    `--state-${domain}-${state}-color`,
    `--state-${domain}-${kind}-color`,
    `--state-${kind}-color`,
  ];
  const last = active ? "var(--primary-color)" : "var(--disabled-color)";
  const own = chain.reduceRight((inner, name) => `var(${name}, ${inner})`, last);
  // A theme may give every entity that is on one colour, as Bubble Card's accent; climate keeps
  // the colour of what it is doing.
  return active && domain !== "climate" ? `var(--tangram-active-color, ${own})` : own;
}
