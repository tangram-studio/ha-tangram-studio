// What the documentation site's live examples (live.ts) work out without a page: Home Assistant's
// icons and texts from the snapshot, whether a variant can be drawn without Home Assistant, and what
// to draw for a variant.
import type { HassEntity } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { sampleInstance } from "../studio/draft";
import { mocksOf, type Mocks } from "../studio/mock";
import type { Tangrams } from "../tangram/resolve";

/** What dev/live-snapshot.mjs reads from Home Assistant. */
export interface Snapshot {
  config: { unit_system?: { temperature?: string }; time_zone?: string };
  /** The default theme's variables in light mode. */
  light: Record<string, string>;
  /** The styles of <ha-card>, <ha-icon>, <ha-state-icon> and <ha-svg-icon>. */
  styles: Record<string, string>;
  entities: Record<string, HassEntity>;
  /** SVG paths by id, each kept once. */
  paths: Record<string, string>;
  /** `mdi:…`: the id of its path. */
  named: Record<string, string>;
  /** `entity|state`: the id of the path of the icon Home Assistant shows. */
  icons: Record<string, string>;
  /** `entity|state`: the state as Home Assistant shows it. */
  texts: Record<string, string>;
  /** `domain|attribute`: how a number is shown, `{}` standing for it. */
  numbers: Record<string, string>;
  /** `domain|attribute|value`: how a word is shown. */
  words: Record<string, string>;
}

const domainOf = (id: string) => id.split(".")[0]!;

/** The value for this entity's key, or for another entity of its domain in the same state. */
function ownOrKin(table: Record<string, string>, entity: string, state: string) {
  const own = table[`${entity}|${state}`];
  if (own !== undefined) return own;
  const domain = `${domainOf(entity)}.`;
  const kin = Object.keys(table).find((key) => key.startsWith(domain) && key.endsWith(`|${state}`));
  return kin === undefined ? undefined : table[kin];
}

/** The path of the icon Home Assistant shows for an entity in its state. */
export function stateIconPath(ha: Snapshot, entity: HassEntity): string | undefined {
  const id = ownOrKin(ha.icons, entity.entity_id, entity.state);
  return id === undefined ? undefined : ha.paths[id];
}

/** The path of a named icon (`mdi:…`). */
export function namedIconPath(ha: Snapshot, icon: string | undefined): string | undefined {
  const id = icon ? ha.named[icon] : undefined;
  return id === undefined ? undefined : ha.paths[id];
}

const numbers = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const readable = (word: string) => {
  const words = word.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** `hass.formatEntityState` and `hass.formatEntityAttributeValue`, as far as the snapshot knows. */
export function formatters(ha: Snapshot) {
  return {
    formatState(entity: HassEntity, state = entity.state): string {
      const unit = entity.attributes.unit_of_measurement;
      const known = ha.texts[`${entity.entity_id}|${state}`];
      if (known !== undefined) return known;
      if (state.trim() !== "" && !Number.isNaN(Number(state)))
        return `${numbers.format(Number(state))}${typeof unit === "string" ? ` ${unit}` : ""}`;
      return ownOrKin(ha.texts, entity.entity_id, state) ?? readable(state);
    },
    formatAttribute(entity: HassEntity, attribute: string, value?: unknown): string {
      const shown = value ?? entity.attributes[attribute];
      const domain = domainOf(entity.entity_id);
      // Home Assistant shows a light's brightness (0 to 255) as a percentage.
      if (attribute === "brightness" && typeof shown === "number")
        return `${Math.round((shown / 255) * 100)}%`;
      if (typeof shown === "number")
        return (ha.numbers[`${domain}|${attribute}`] ?? "{}").replace("{}", numbers.format(shown));
      if (typeof shown === "string")
        return ha.words[`${domain}|${attribute}|${shown}`] ?? readable(shown);
      return Array.isArray(shown) ? shown.join(", ") : String(shown ?? "");
    },
  };
}

/** Whether drawing it needs Home Assistant itself: its card features, its cards, or templates. */
export function needsHomeAssistant(config: unknown): boolean {
  if (typeof config === "string") return /\{\{|\{%/.test(config);
  if (Array.isArray(config)) return config.some(needsHomeAssistant);
  if (!isNode(config)) return false;
  if (config.type === "ha_card") return true;
  if (Array.isArray(config.features) && config.features.length) return true;
  return Object.values(config).some(needsHomeAssistant);
}

export interface Shown {
  instance: Node;
  mocks: Mocks;
}

/**
 * A variant to draw (without one, the tangram as the Studio first shows it), with every entity made
 * up, so that whatever is pressed plays on the page.
 */
export function shownFor(
  tangrams: Tangrams,
  id: string,
  variant: string | null,
  states: Record<string, HassEntity>,
): Shown | undefined {
  const definition = tangrams[id]?.definition;
  if (!isNode(definition)) return undefined;
  const variants = isNode(definition.variants) ? definition.variants : {};
  const chosen = variant === null ? {} : variants[variant];
  if (!isNode(chosen)) return undefined;
  const mocks: Mocks = {
    ...Object.fromEntries(Object.keys(states).map((entity) => [entity, {}])),
    ...mocksOf(isNode(chosen.states) ? chosen.states : undefined, states),
  };
  const parsed = definitionSchema.safeParse(definition);
  const made = Object.keys(mocks).filter((entity) => !mocks[entity]!.missing);
  const instance = sampleInstance(
    parsed.success ? parsed.data : {},
    id,
    isNode(chosen.params) ? chosen.params : {},
    made,
  );
  if (isNode(chosen.slots)) instance.slots = { ...(instance.slots as Node), ...chosen.slots };
  return { instance, mocks };
}
