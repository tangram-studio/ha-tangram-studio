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
  ): Promise<() => Promise<void> | void>;
  sendMessagePromise<T>(message: Record<string, unknown>): Promise<T>;
}

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  connection: HassConnection;
  locale?: { language: string; time_format?: string };
  config?: { unit_system?: { temperature?: string } };
  user?: { id: string; is_admin?: boolean };
  callService(domain: string, service: string, data: Record<string, unknown>): Promise<unknown>;
  formatEntityState(entity: HassEntity, state?: string): string;
  formatEntityAttributeValue(entity: HassEntity, attribute: string, value?: unknown): string;
}

export const domainOf = (entityId: string): string => entityId.split(".")[0]!;

export type Availability = "ok" | "missing" | "unavailable" | "unknown" | "none";

/** `none` means there is no entity to speak of; `missing` means the configured one isn't there. */
export function availability(hass: Hass, entityId: string | undefined): Availability {
  if (!entityId) return "none";
  const state = hass.states[entityId]?.state;
  if (state === undefined) return "missing";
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
const STATELESS = new Set([
  "button",
  "input_button",
  "scene",
  "script",
  "sensor",
  "number",
  "input_number",
]);

export function isActive(entity: HassEntity | undefined): boolean {
  if (!entity || entity.state === "unavailable" || entity.state === "unknown") return false;
  return !STATELESS.has(domainOf(entity.entity_id)) && !INACTIVE.has(entity.state);
}

/** The colour of an entity, following the theme; a light shows its own colour. */
export function stateColor(entity: HassEntity | undefined): string {
  if (!entity || !isActive(entity)) return "var(--state-inactive-color, var(--disabled-color))";
  const rgb = entity.attributes.rgb_color;
  if (Array.isArray(rgb) && rgb.length === 3) return `rgb(${rgb.map(Number).join(",")})`;
  const domain = domainOf(entity.entity_id).replaceAll("_", "-");
  const state = entity.state.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
  return `var(--state-${domain}-${state}-color, var(--state-${domain}-active-color, var(--state-active-color, var(--primary-color))))`;
}
