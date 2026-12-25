// What the documentation site's live examples (live.ts) work out without a page: Home Assistant's
// icons and texts from the snapshot, whether a variant can be drawn without Home Assistant, and what
// to draw for a variant.
import { holds } from "../ha/conditions";
import { entitiesThatFit } from "../ha/entity-filter";
import type { Hass, HassEntity } from "../ha/types";
import { isNode, overlay, type Node } from "../schema/check";
import { defaultActivation, type EntityFilter, type When } from "../schema/components";
import type { Condition } from "../schema/conditions";
import { definitionSchema } from "../schema/tangram";
import { sampleInstance } from "../studio/draft";
import { commandButtons } from "../components/command-buttons";
import { sliderModel } from "../components/slider-model";
import { withDefaults } from "../ha/actions";
import { controlsOf } from "../schema/controls";
import { firstMenu, MENUS } from "../schema/menus";
import { mocksOf, played, type Mocks } from "../studio/mock";
import type { Tangrams } from "../tangram/resolve";
import { clonedCard, clonedFeatures } from "./clones-model";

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
  /** The areas the examples' entities are in, for the clone of Home Assistant's area controls. */
  areas?: Record<string, { name: string; icon: string | null; entities: string[] }>;
  /** `control|state` (`light|on`, `cover-window|closed`): the id of its icon's path. */
  controls?: Record<string, string>;
  /** `control|on` and `control|off`: Home Assistant's words for what a press does. */
  controlLabels?: Record<string, string>;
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

/**
 * The path of the icon Home Assistant shows for an entity in its state; for a state the snapshot
 * does not have, the entity's own icon in another state, so that it never goes blank.
 */
export function stateIconPath(ha: Snapshot, entity: HassEntity): string | undefined {
  const prefix = `${entity.entity_id}|`;
  const id =
    ownOrKin(ha.icons, entity.entity_id, entity.state) ??
    ha.icons[`${prefix}on`] ??
    Object.entries(ha.icons).find(([key]) => key.startsWith(prefix))?.[1];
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

/**
 * Whether drawing it needs Home Assistant itself: its cards and card features other than the ones
 * the site clones (clones-model.ts), a camera's live stream, or templates. A picture of
 * another entity is drawn from the entity's own picture, as Home Assistant's card shows it.
 */
export function needsHomeAssistant(config: unknown): boolean {
  if (typeof config === "string") return /\{\{|\{%/.test(config);
  if (Array.isArray(config)) return config.some(needsHomeAssistant);
  if (!isNode(config)) return false;
  if (config.type === "ha_card" && !clonedCard(config.card)) return true;
  if (config.type === "picture" && config.camera_view === "live") return true;
  if (Array.isArray(config.features) && !clonedFeatures(config.features)) return true;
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

/** What a press turns on and off, or opens and closes. */
const SWITCHED = ["light", "switch", "fan", "input_boolean", "cover", "valve", "lock"];

/**
 * The entities that come and go in it: those that a filter by state (`rows_from`, `badges_from`,
 * `cards_from`) shows in one of their two states and not in the other. One that has gone cannot be
 * pressed back, so the page has a switch for each.
 */
export function comeAndGo(config: unknown, hass: Hass): HassEntity[] {
  const found = new Map<string, HassEntity>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (!isNode(value)) return;
    for (const [key, inner] of Object.entries(value)) {
      const filter = key.endsWith("_from") && isNode(inner) ? inner.filter : undefined;
      if (isNode(filter) && filter.state !== undefined)
        for (const entity of entitiesThatFit(hass, {
          ...filter,
          state: undefined,
        } as EntityFilter)) {
          const { entity_id: id, state } = entity;
          if (!SWITCHED.includes(domainOf(id))) continue;
          const other = String(played(id, entity, "homeassistant", "toggle").after?.state);
          const wanted = [filter.state].flat();
          if (wanted.includes(state) !== wanted.includes(other)) found.set(id, entity);
        }
      walk(inner);
    }
  };
  walk(config);
  return [...found.values()];
}

// --- what the visitor can do with it ----------------------------------------------------------

const CONTROL_NAMES: Record<string, string> = {
  color_temp: "colour temperature",
  target_temp_low: "lowest temperature",
  target_temp_high: "highest temperature",
};
const controlName = (control: string) => CONTROL_NAMES[control] ?? control.replaceAll("_", " ");

/** What a toggle does, by domain. */
const TOGGLED: Record<string, string> = {
  lock: "lock or unlock",
  cover: "open or close",
  valve: "open or close",
  scene: "turn it on",
  script: "run or stop it",
  button: "press it",
  input_button: "press it",
};

/** A menu's list by the field it sets, in plain words. */
const MENU_NAMES: Record<string, string> = {
  hvac_mode: "mode",
  operation_mode: "mode",
  arm_mode: "mode",
  preset_mode: "preset",
  option: "option",
};

/** What an action does, in a few words; undefined for none. */
function actionWords(action: unknown, entity: string | undefined): string | undefined {
  if (!isNode(action) || typeof action.action !== "string") return undefined;
  switch (action.action) {
    case "none":
      return undefined;
    case "toggle":
      return (entity && TOGGLED[domainOf(entity)]) ?? "switch on or off";
    case "more-info":
      return "details";
    case "navigate":
      return "go to another view";
    case "url":
      return "open a link";
    case "popup":
      return "open a popup";
    case "assist":
      return "Assist";
    case "perform-action":
    case "call-service": {
      const service = action.perform_action ?? action.service;
      return typeof service === "string"
        ? (service.split(".")[1] ?? service).replaceAll("_", " ")
        : "an action";
    }
    default:
      return action.action.replaceAll(/[_-]/g, " ");
  }
}

/** The menu's list: the one asked for, or the entity's first. */
function menuWords(menu: Node, entity: HassEntity | undefined): string {
  if (Array.isArray(menu.items)) return "choose from a menu";
  const asked = typeof menu.list === "string" ? menu.list : undefined;
  const list = asked ?? (entity && firstMenu(domainOf(entity.entity_id), entity.attributes));
  const field = list ? MENUS[list]?.field : undefined;
  return field
    ? `choose the ${MENU_NAMES[field] ?? field.replaceAll("_", " ")}`
    : "choose from a menu";
}

const enabled = (part: unknown): part is Node => isNode(part) && part.enabled !== false;

/** The gestures, in the order the line gives them: a part's own, or (with `of`) its parts'. */
const GESTURES = {
  tap: (of?: string) => (of ? `Tap ${of}` : "Tap"),
  double: (of?: string) => (of ? `Double-tap ${of}` : "Double-tap"),
  hold: (of?: string) => (of ? `Hold ${of}` : "Hold"),
  press: (of?: string) => (of ? `Press or drag ${of}` : "Press or drag"),
  holdDrag: (of?: string) => (of ? `Hold ${of}, then drag` : "Hold, then drag"),
  swipe: (of?: string) => (of ? `Swipe ${of} sideways` : "Swipe sideways"),
  swipeUp: (of?: string) => (of ? `Swipe ${of} up or down` : "Swipe up or down"),
  icon: (of?: string) => (of ? `Tap the icon of ${of}` : "Tap the icon"),
  stepper: (of?: string) => (of ? `Plus and minus on ${of}` : "Plus and minus"),
} as const;
type Gesture = keyof typeof GESTURES;
type Said = Map<Gesture, Set<string>>;

const say = (said: Said, gesture: Gesture, what: string | undefined) => {
  if (what === undefined) return;
  const set = said.get(gesture) ?? new Set<string>();
  set.add(what);
  said.set(gesture, set);
};

/** What does nothing to an entity that is not there: only opening something still does. */
const GONE = new Set(["details", "go to another view", "open a link", "open a popup", "Assist"]);

/** The gestures of one pressable part. */
function gesturesOf(part: Node, states: Record<string, HassEntity | undefined>, said: Said): void {
  const entity = typeof part.entity === "string" ? part.entity : undefined;
  const state = entity ? states[entity] : undefined;
  const gone = entity !== undefined && (!state || state.state === "unavailable");
  const words = (action: unknown) => {
    const what = actionWords(action, entity);
    return gone && what !== undefined && !GONE.has(what) ? undefined : what;
  };
  // One the entity cannot be set by, such as a light that only turns on and off, takes no press.
  const slides = (options: Node) =>
    state && sliderModel(state, options as Parameters<typeof sliderModel>[1])?.write;
  const slider = !gone && enabled(part.slider) && slides(part.slider) ? part.slider : undefined;
  const activation = slider ? String(slider.activation ?? defaultActivation(part.type)) : undefined;
  const menu = !gone && enabled(part.menu) ? part.menu : undefined;
  const filled = withDefaults({ ...part, entity } as Parameters<typeof withDefaults>[0]);
  // A tap slider takes every press; a hold slider takes the hold.
  if (activation !== "tap") {
    say(
      said,
      "tap",
      part.tap_action
        ? words(part.tap_action)
        : menu
          ? menuWords(menu, state)
          : words(filled.tap_action),
    );
    say(said, "double", words(part.double_tap_action));
    // Only a hold that is set: the default, details, would be on nearly every card.
    if (activation !== "hold") say(said, "hold", words(part.hold_action));
  }
  if (slider && entity) {
    const control = String(slider.control ?? controlsOf(domainOf(entity))[0] ?? "value");
    const vertical = slider.direction === "up" || slider.direction === "down";
    const gesture: Gesture =
      activation === "tap"
        ? "press"
        : activation === "hold"
          ? "holdDrag"
          : vertical
            ? "swipeUp"
            : "swipe";
    say(said, gesture, controlName(control));
    if (slider.stops && slider.free !== false && !words(part.double_tap_action))
      say(said, "double", "any value");
  }
  say(said, "icon", words(part.icon_tap_action));
  if (!gone && enabled(part.stepper) && entity)
    say(
      said,
      "stepper",
      controlName(String(part.stepper.control ?? controlsOf(domainOf(entity))[0] ?? "value")),
    );
}

const PRESSABLE = new Set(["button", "sub_button", "row", "badge", "icon"]);
/** What the card features the site clones do (clones.ts). */
function featuresSaid(features: unknown, gone: boolean, said: Said): void {
  if (!Array.isArray(features)) return;
  for (const feature of features) {
    const type = isNode(feature) ? feature.type : undefined;
    if (type === "light-brightness" && !gone) say(said, "press", "brightness");
    if (type === "area-controls") say(said, "tap", "all the area's lights, fans or covers at once");
  }
}

const PARTS: Record<string, string> = {
  feature: "its controls",
  tile: "the tiles",
  sub_button: "its small buttons",
  row: "the rows",
  badge: "the badges",
  button: "the buttons",
  icon: "the icons",
  slider: "the sliders",
  stepper: "the steppers",
};

/**
 * How to use a drawn tangram, worked out from its resolved configuration as its states have it now
 * (its `when` rules applied): what pressing the card does, then what its parts do, gesture by
 * gesture. For example "Tap: switch on or off · Swipe sideways: brightness · Tap the icon: details".
 */
export function howTo(config: unknown, states: Record<string, HassEntity | undefined>): string {
  const hass = { states } as unknown as Hass;
  const own: Said = new Map();
  const inside: Said = new Map();
  let disabled = false;
  /** The kinds of part that do something, to name them by. */
  const kinds = new Set<string>();
  const visit = (raw: unknown, root: boolean): void => {
    if (Array.isArray(raw)) {
      for (const each of raw) visit(each, false);
      return;
    }
    if (!isNode(raw)) return;
    const entity = typeof raw.entity === "string" ? raw.entity : undefined;
    const context = { hass, entity, template: () => undefined, screen: () => false };
    const holding = (conditions: unknown) =>
      (Array.isArray(conditions) ? conditions : conditions === undefined ? [] : [conditions]).every(
        (condition) => holds(condition as Condition, context),
      );
    if (!holding(raw.visibility)) return;
    let node: Node = raw;
    if (Array.isArray(raw.when))
      for (const branch of raw.when as When[])
        if (holding(branch.if)) node = overlay(node, branch.set as Node);
    if (node.hidden === true) return;
    // Home Assistant's tile, as the site's clone of it takes presses (clones.ts).
    if (node.type === "ha_card" && isNode(node.card) && clonedCard(node.card)) {
      const tile = node.card;
      const said = root ? own : inside;
      const state = states[String(tile.entity)];
      const gone = !state || state.state === "unavailable";
      say(said, "tap", "details");
      if (!gone) say(said, "icon", "switch on or off");
      featuresSaid(tile.features, gone, said);
      if (!root) kinds.add("tile");
      return;
    }
    if (Array.isArray(node.features)) {
      const state = entity ? states[entity] : undefined;
      const count = () => [...inside.values()].reduce((n, set) => n + set.size, 0);
      const before = count();
      const gone = entity !== undefined && (!state || state.state === "unavailable");
      featuresSaid(node.features, gone, inside);
      if (count() > before) kinds.add("feature");
    }
    // A slider or stepper on its own is pressed as the one inside a button is.
    if ((node.type === "slider" || node.type === "stepper") && node.disabled !== true) {
      const part = { entity, [node.type]: node, tap_action: { action: "none" } };
      gesturesOf(part, states, root ? own : inside);
      if (!root) kinds.add(String(node.type));
      return;
    }
    const pressable = typeof node.type === "string" && PRESSABLE.has(node.type);
    if (pressable && node.disabled === true) {
      if (root) disabled = true;
      return;
    }
    if (pressable) {
      const before = [...inside.values()].reduce((n, set) => n + set.size, 0);
      gesturesOf(node, states, root ? own : inside);
      if (!root && [...inside.values()].reduce((n, set) => n + set.size, 0) > before)
        kinds.add(String(node.type));
      const state = entity ? states[entity] : undefined;
      if (
        isNode(node.commands) &&
        node.commands.enabled !== false &&
        state?.state !== "unavailable"
      )
        for (const button of commandButtons(node as Parameters<typeof commandButtons>[0], state)) {
          say(inside, "tap", String(button.name).toLowerCase());
          kinds.add("sub_button");
        }
    }
    for (const [key, value] of Object.entries(node))
      if (!["tap_action", "hold_action", "double_tap_action", "when", "visibility"].includes(key))
        visit(value, false);
  };
  visit(config, true);
  if (disabled) return "Disabled, as it says: it takes no presses.";
  // A card whose own entity is not there, with nothing left to press.
  const entity = isNode(config) && typeof config.entity === "string" ? config.entity : undefined;
  const state = entity ? states[entity] : undefined;
  if (entity && !own.size && !inside.size && (!state || state.state === "unavailable"))
    return `${state ? "Unavailable" : "Not there"}: pressing changes nothing.`;
  // The parts by what they are: a card's small buttons, a list's rows; "its parts" when mixed.
  const of = kinds.size === 1 ? (PARTS[[...kinds][0]!] ?? "its parts") : "its parts";
  const line = (said: Said, parts?: string) =>
    (Object.keys(GESTURES) as Gesture[])
      .filter((gesture) => said.has(gesture))
      .map((gesture) => `${GESTURES[gesture](parts)}: ${[...said.get(gesture)!].join(", ")}`);
  return [...line(own), ...line(inside, of)].join(" · ");
}

/** A Home Assistant's address as someone types it, without what is after the host; or undefined. */
export function homeOf(typed: string): string | undefined {
  const text = typed.trim();
  if (!text) return undefined;
  try {
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `http://${text}`);
    return ["http:", "https:"].includes(url.protocol) ? url.origin : undefined;
  } catch {
    return undefined;
  }
}
