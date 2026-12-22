// Simple clones of Home Assistant's tile card and two of its card features, for the documentation
// site only (clones.ts draws them): what they work out without a page. They follow what Home
// Assistant's own do (frontend 2026.12) as far as the site's examples use them; anything else is
// still drawn by Home Assistant once (model.ts, needsHomeAssistant).
import type { HassEntity } from "../ha/types";

/** The card features the site draws itself. */
export const CLONED_FEATURES = new Set(["light-brightness", "area-controls"]);

/** The options of a tile card the site's clone follows; a tile with any other is not cloned. */
const TILE_OPTIONS = new Set(["type", "entity", "name", "icon", "features", "features_position"]);

/** Whether the site can draw these card features itself. */
export const clonedFeatures = (features: unknown[]): boolean =>
  features.every(
    (feature) =>
      typeof feature === "object" &&
      feature !== null &&
      Object.keys(feature).every((key) => key === "type") &&
      CLONED_FEATURES.has(String((feature as { type?: unknown }).type)),
  );

/** Whether the site can draw this card of Home Assistant's (an `ha_card`'s `card`) itself. */
export function clonedCard(card: unknown): boolean {
  if (typeof card !== "object" || card === null) return false;
  const tile = card as Record<string, unknown>;
  if (tile.type !== "tile" || typeof tile.entity !== "string") return false;
  if (!Object.keys(tile).every((key) => TILE_OPTIONS.has(key))) return false;
  if (tile.features_position !== undefined && tile.features_position !== "bottom") return false;
  return (
    tile.features === undefined || (Array.isArray(tile.features) && clonedFeatures(tile.features))
  );
}

/** Home Assistant's area controls, in its order; at most four are shown. */
export const AREA_CONTROLS = [
  "light",
  "fan",
  "cover-shutter",
  "cover-blind",
  "cover-curtain",
  "cover-shade",
  "cover-awning",
  "cover-garage",
  "cover-gate",
  "cover-door",
  "cover-window",
  "cover-damper",
  "switch",
] as const;
export type AreaControl = (typeof AREA_CONTROLS)[number];

/** The control an entity belongs to, if any. */
export function controlOf(entity: HassEntity): AreaControl | undefined {
  const domain = entity.entity_id.split(".")[0];
  if (domain === "light" || domain === "fan" || domain === "switch") return domain;
  if (domain !== "cover") return undefined;
  const kind = `cover-${String(entity.attributes.device_class ?? "")}`;
  return (AREA_CONTROLS as readonly string[]).includes(kind) ? (kind as AreaControl) : undefined;
}

const isCover = (control: AreaControl) => control.startsWith("cover-");

export interface Control {
  control: AreaControl;
  entities: HassEntity[];
  /** Any of them on, or open. */
  active: boolean;
  /** `on`/`off`, or `open`/`closed` for covers: the icon's state. */
  state: string;
}

/** The area's controls as Home Assistant shows them: each kind it holds, in order, four at most. */
export function areaControls(entities: HassEntity[]): Control[] {
  const shown: Control[] = [];
  for (const control of AREA_CONTROLS) {
    const held = entities.filter((entity) => controlOf(entity) === control);
    if (!held.length) continue;
    const cover = isCover(control);
    const active = held.some((entity) =>
      cover ? !["closed", "unavailable", "unknown"].includes(entity.state) : entity.state === "on",
    );
    shown.push({
      control,
      entities: held,
      active,
      state: cover ? (active ? "open" : "closed") : active ? "on" : "off",
    });
  }
  return shown.slice(0, 4);
}

/** What pressing a control calls: all of them off (closed) if any is on (open), otherwise on. */
export function controlCall(shown: Control): {
  domain: string;
  service: string;
  data: { entity_id: string[] };
} {
  const cover = isCover(shown.control);
  const domain = cover ? "cover" : shown.control;
  const service = cover
    ? shown.active
      ? "close_cover"
      : "open_cover"
    : shown.active
      ? "turn_off"
      : "turn_on";
  return { domain, service, data: { entity_id: shown.entities.map((entity) => entity.entity_id) } };
}

/** A light's brightness in per cent, 0 when off, as Home Assistant's brightness feature shows it. */
export function brightnessOf(entity: HassEntity | undefined): number {
  if (!entity || entity.state !== "on") return 0;
  const brightness = Number(entity.attributes.brightness);
  return Number.isFinite(brightness) ? Math.max(1, Math.round((brightness / 255) * 100)) : 100;
}

/** The tile's line under the name: an on light's brightness, otherwise its state as shown. */
export function tileState(entity: HassEntity, formatted: string): string {
  if (entity.entity_id.startsWith("light.") && entity.state === "on") {
    const brightness = Number(entity.attributes.brightness);
    if (Number.isFinite(brightness)) return `${brightnessOf(entity)}%`;
  }
  return formatted;
}

/**
 * The tile's colour, as a CSS value: an on light's own colour, its domain's active colour when on,
 * otherwise the inactive one.
 */
export function tileColor(entity: HassEntity | undefined): string {
  if (!entity || ["unavailable", "unknown"].includes(entity.state))
    return "var(--state-unavailable-color, var(--disabled-color))";
  const domain = entity.entity_id.split(".")[0]!;
  const on = domain === "cover" ? entity.state !== "closed" : entity.state === "on";
  if (!on) return "var(--state-inactive-color)";
  const rgb = entity.attributes.rgb_color;
  if (domain === "light" && Array.isArray(rgb) && rgb.length === 3)
    return `rgb(${rgb.map(Number).join(", ")})`;
  return `var(--state-${domain}-active-color, var(--state-active-color))`;
}
