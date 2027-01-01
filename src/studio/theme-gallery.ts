import type { Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import type { Mocks } from "./mock";
import { example } from "../ha/log";

/** What the example of a problem names; there is none, on purpose. */
const NO_THEME = "no_such_theme";
example(NO_THEME);

/**
 * What the Themes page draws a theme on: parts in the states that show every theme variable, made
 * up here so that they look the same on every Home Assistant. dev/theme-gallery.mjs checks that each
 * variable changes what one of them paints; some only once a menu, the volume panel or the pop-up is
 * opened, the Press button hovered, or the keyboard moved to a part, as each `note` says.
 */
export interface GallerySample {
  title: string;
  part: Node;
  /** What to do there to see the rest of its variables. */
  note?: string;
}

const COLOR_LIGHT = {
  supported_color_modes: ["rgb"],
  color_mode: "rgb",
};
const PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E" +
  "%3ClinearGradient id='g'%3E%3Cstop offset='0' stop-color='%23e9724c'/%3E" +
  "%3Cstop offset='1' stop-color='%23255f85'/%3E%3C/linearGradient%3E" +
  "%3Crect width='16' height='9' fill='url(%23g)'/%3E%3C/svg%3E";
const PLAYING = {
  friendly_name: "Living room",
  volume_level: 0.4,
  is_volume_muted: false,
  media_title: "Clair de lune",
  media_artist: "Debussy",
  media_duration: 300,
  media_position: 95,
  entity_picture: PICTURE,
  supported_features: 21437,
};

/** No card around what stands on a section, so no fill and no corners to cut into it. */
const SECTION = { background: "transparent", border_width: 0, border_radius: 0 };

/** The made-up entities, by id. */
export const GALLERY_STATES: Mocks = {
  "weather.preview_outside": {
    state: "sunny",
    attributes: {
      friendly_name: "Outside",
      temperature: 24,
      temperature_unit: "°C",
      forecast: ["sunny", "partlycloudy", "rainy", "cloudy", "sunny"].map((condition, day) => ({
        datetime: `2027-06-0${day + 1}T12:00:00+00:00`,
        condition,
        temperature: [24, 22, 18, 19, 23][day],
        templow: [14, 13, 12, 11, 13][day],
      })),
    },
  },
  "light.preview_lamp": {
    state: "on",
    attributes: {
      friendly_name: "Lamp",
      brightness: 180,
      rgb_color: [255, 170, 60],
      ...COLOR_LIGHT,
    },
  },
  "light.preview_strip": {
    state: "on",
    attributes: {
      friendly_name: "Strip",
      brightness: 220,
      rgb_color: [80, 140, 255],
      hs_color: [220, 69],
      ...COLOR_LIGHT,
    },
  },
  "light.preview_porch": {
    state: "on",
    attributes: {
      friendly_name: "Porch",
      brightness: 130,
      supported_color_modes: ["brightness"],
      color_mode: "brightness",
    },
  },
  "switch.preview_kettle": { state: "on", attributes: { friendly_name: "Kettle" } },
  "switch.preview_heater": { state: "off", attributes: { friendly_name: "Heater" } },
  // In a colour of its own, where a light has its bulb's and a switch has none.
  "alarm_control_panel.preview_alarm": {
    state: "armed_home",
    attributes: { friendly_name: "Alarm" },
  },
  "fan.preview_fan": { state: "on", attributes: { friendly_name: "Fan", percentage: 60 } },
  "switch.preview_router": { state: "unavailable", attributes: { friendly_name: "Router" } },
  "cover.preview_blind": {
    state: "open",
    attributes: { friendly_name: "Blind", current_position: 60, supported_features: 15 },
  },
  "sensor.preview_temperature": {
    state: "21.5",
    attributes: {
      friendly_name: "Temperature",
      unit_of_measurement: "°C",
      device_class: "temperature",
    },
  },
  "input_select.preview_mode": {
    state: "Evening",
    attributes: { friendly_name: "Mode", options: ["Morning", "Day", "Evening", "Night"] },
  },
  "input_number.preview_target": {
    state: "21",
    attributes: { friendly_name: "Target", min: 15, max: 30, step: 0.5, mode: "box" },
  },
  "input_text.preview_note": {
    state: "Milk",
    attributes: { friendly_name: "Note", mode: "text", min: 0, max: 100 },
  },
  "button.preview_doorbell": { state: "unknown", attributes: { friendly_name: "Doorbell" } },
  "media_player.preview_speaker": { state: "playing", attributes: PLAYING },
  "media_player.preview_radio": {
    state: "playing",
    attributes: { ...PLAYING, friendly_name: "Radio", entity_picture: undefined },
  },
};

export const GALLERY: GallerySample[] = [
  {
    title: "A light, on, tinted, with a slider and sub-buttons",
    part: {
      type: "button",
      entity: "light.preview_lamp",
      tint: true,
      icon_badge: { text: "2" },
      slider: { show_value: "always" },
      sub_buttons: [
        { entity: "light.preview_strip", tint: true },
        { entity: "switch.preview_heater" },
      ],
    },
  },
  {
    title: "Sub-buttons in a row of their own",
    note: "Press Evening to open its menu",
    part: {
      type: "button",
      entity: "switch.preview_kettle",
      bottom: [
        { entity: "sensor.preview_temperature", title: "state" },
        { type: "divider" },
        { entity: "input_select.preview_mode", menu: {} },
      ],
    },
  },
  {
    title: "A blind, with a slider",
    note: "Move to it with Tab to see the ring of the keyboard",
    part: { type: "button", entity: "cover.preview_blind", slider: { show_value: "always" } },
  },
  {
    title: "A see-through card",
    part: {
      type: "button",
      entity: "switch.preview_kettle",
      style: { background: "color-mix(in srgb, var(--card-background-color) 40%, transparent)" },
    },
  },
  {
    title: "Sliders on their own: a light's colour, and a value",
    part: {
      type: "stack",
      parts: [
        { type: "slider", entity: "light.preview_strip", control: "hue" },
        { type: "slider", entity: "cover.preview_blind", show_value: "always" },
      ],
    },
  },
  {
    title: "Any entity that is on, tinted, a light in its own colour, and one that only dims",
    part: {
      type: "stack",
      parts: [
        {
          type: "button",
          entity: "switch.preview_kettle",
          tint: true,
          subtitle: { text: "Boiling" },
        },
        { type: "button", entity: "light.preview_strip", tint: true },
        { type: "button", entity: "light.preview_porch", tint: true, slider: {} },
      ],
    },
  },
  {
    title: "Off, and on with a plain icon",
    part: {
      type: "stack",
      direction: "horizontal",
      parts: [
        { type: "button", entity: "switch.preview_heater" },
        { type: "button", entity: "fan.preview_fan", state_color: false },
      ],
    },
  },
  {
    title: "Unavailable, and a problem",
    part: {
      type: "stack",
      direction: "horizontal",
      parts: [
        { type: "button", entity: "switch.preview_router" },
        { type: "button", name: "Problem", icon: "mdi:alert", theme: NO_THEME },
      ],
    },
  },
  {
    title: "A menu and a stepper",
    note: "Press the arrow to open the menu",
    part: {
      type: "stack",
      parts: [
        { type: "button", entity: "input_select.preview_mode", menu: {} },
        { type: "button", entity: "input_number.preview_target", stepper: {} },
        { type: "button", entity: "input_number.preview_target", slider: {} },
      ],
    },
  },
  {
    title: "A media player over its artwork",
    note: "Press the speaker to open the volume panel",
    part: {
      type: "button",
      entity: "media_player.preview_speaker",
      artwork: true,
      commands: { buttons: ["power", "previous", "next", "volume", "play_pause"] },
    },
  },
  {
    title: "A heading button",
    part: { type: "button", name: "Living room", icon: "mdi:sofa", heading_level: 2 },
  },
  {
    title: "A card's heading, a list and a divider",
    note: "Point at Press to see its corners",
    part: {
      type: "stack",
      parts: [
        { type: "heading", title: { text: "Kitchen" }, heading_style: "card" },
        {
          type: "list",
          bullet: true,
          rows: [
            { entity: "sensor.preview_temperature", subtitle: { text: "Living room" } },
            { entity: "button.preview_doorbell" },
            { entity: "input_text.preview_note" },
          ],
        },
        { type: "divider" },
        { type: "button", entity: "switch.preview_kettle" },
      ],
    },
  },
  {
    title: "Headings, as a title and as a subtitle",
    // Headings as they stand on a section, not on a card: a card's corners would cut into them.
    part: {
      type: "stack",
      style: SECTION,
      parts: [
        { type: "heading", title: { text: "Downstairs" }, heading_style: "title" },
        { type: "heading", title: { text: "Lights" }, heading_style: "subtitle" },
      ],
    },
  },
  {
    title: "A line after the text, and sub-buttons that move below when the text has no room",
    part: {
      type: "stack",
      style: SECTION,
      parts: [
        { type: "heading", title: { text: "Upstairs" }, line: true },
        {
          type: "button",
          entity: "light.preview_lamp",
          sub_buttons: [
            { entity: "sensor.preview_temperature", title: "state" },
            { entity: "switch.preview_heater", title: "name" },
            { entity: "switch.preview_kettle", title: "state" },
            { entity: "switch.preview_router", title: "name" },
          ],
        },
      ],
    },
  },
  {
    title: "Badges",
    part: {
      type: "badges",
      badges: [
        { entity: "light.preview_lamp", tint: true },
        { entity: "sensor.preview_temperature" },
      ],
    },
  },
  {
    title: "A picture with a media player",
    part: {
      type: "picture",
      entity: "media_player.preview_speaker",
      aspect_ratio: "16:9",
      progress: true,
      elements: [
        {
          type: "button",
          place: "band",
          entity: "media_player.preview_speaker",
          show_icon: false,
          title: [{ attribute: "media_title" }],
          subtitle: [{ attribute: "media_artist" }],
          commands: { buttons: ["previous", "next", "play_pause"] },
          style: { background: "transparent", border_width: 0 },
        },
      ],
    },
  },
  {
    title: "A media player without artwork",
    part: { type: "picture", entity: "media_player.preview_radio", aspect_ratio: "3:1" },
  },
  {
    title: "A nav bar",
    part: {
      type: "nav_bar",
      badges: [
        { icon: "mdi:home", title: { text: "Home" }, tap_action: { action: "none" } },
        { icon: "mdi:sofa", title: { text: "Living" }, tap_action: { action: "none" } },
      ],
    },
  },
  {
    title: "What moves: a glow around a card, and a fan that turns",
    part: {
      type: "button",
      entity: "fan.preview_fan",
      subtitle: { text: "How fast and how strongly" },
      when: [
        {
          if: { condition: "state", entity: "fan.preview_fan", state: "on" },
          set: { animation: "glow", icon_animation: "spin" },
        },
      ],
    },
  },
  {
    title: "Tabs",
    part: {
      type: "tabs",
      tabs: [
        {
          name: "Lamp",
          icon: "mdi:lamp",
          cards: [{ type: "button", entity: "light.preview_lamp" }],
        },
        // As tall as the first, so switching tabs moves nothing.
        {
          name: "Kettle",
          icon: "mdi:kettle",
          cards: [{ type: "button", entity: "switch.preview_kettle" }],
        },
      ],
    },
  },
  {
    title: "A pop-up",
    note: "Press Open to open it",
    part: {
      type: "popup",
      hash: "theme-preview",
      cards: [{ type: "button", entity: "light.preview_lamp" }],
    },
  },
];

const idOf = (index: number): string => `theme_gallery_${index}`;

/** Kinds of entity a press turns on and off, as the standard tangrams do. */
const TOGGLES = ["light", "switch", "fan"];

/**
 * A part as the standard tangrams set it up: a press on a light, switch or fan toggles it,
 * so every part in the gallery answers a press in its made-up state.
 */
function asStandard(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(asStandard);
  if (!value || typeof value !== "object") return value;
  const part = Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, v]) => [key, asStandard(v)]),
  );
  // Only parts that take a press; a menu on one, or a sub-button's slider, already takes it.
  const { type, entity, tap_action, menu, slider, condition } = part;
  const presses =
    (type === undefined && condition === undefined) ||
    type === "button" ||
    type === "sub_button" ||
    type === "badge";
  const toggles = typeof entity === "string" && TOGGLES.includes(entity.split(".")[0]!);
  return presses &&
    toggles &&
    tap_action === undefined &&
    menu === undefined &&
    (slider === undefined || type === "button")
    ? { ...part, tap_action: { action: "toggle" } }
    : part;
}

/**
 * What each theme's tile is drawn on: a light, and an entity with a colour of its own, which some
 * themes fill the card with and others replace; on it, a sub-button that is off.
 */
const SAMPLES: Node[] = [
  { type: "button", entity: "light.preview_lamp", tint: true, slider: {} },
  {
    type: "button",
    entity: "alarm_control_panel.preview_alarm",
    tint: true,
    sub_buttons: [{ entity: "switch.preview_heater" }],
  },
];

/** The gallery's parts as tangrams of their own, laid beside the registry's, and an instance of each. */
export function galleryTangrams(tangrams: Tangrams): {
  tangrams: Tangrams;
  instances: Node[];
  samples: Node[];
} {
  const own: Tangrams = Object.fromEntries(
    [...GALLERY.map(({ part }) => part), ...SAMPLES].map((part, index) => [
      idOf(index),
      {
        file: "theme-gallery",
        definition: { tangram: idOf(index), render: asStandard(part) },
      },
    ]),
  );
  return {
    tangrams: { ...tangrams, ...own },
    instances: GALLERY.map((_, index) => ({ tangram: idOf(index) })),
    samples: SAMPLES.map((_, index) => ({ tangram: idOf(GALLERY.length + index) })),
  };
}
