// The live cards in the main page's frames (src/components/Showcase.astro): made-up homes, drawn on
// the page. dev/live-snapshot.mjs reads the icons and states named here.

const light = (friendly_name, percent, rgb_color) => ({
  state: percent ? "on" : "off",
  attributes: {
    friendly_name,
    supported_color_modes: [rgb_color ? "hs" : "brightness"],
    ...(percent && {
      brightness: Math.round(percent * 2.55),
      color_mode: rgb_color ? "hs" : "brightness",
      ...(rgb_color && { rgb_color }),
    }),
  },
});
const climate = (friendly_name, current_temperature, temperature, hvac_action = "heating") => ({
  state: "heat",
  attributes: {
    friendly_name,
    current_temperature,
    temperature,
    hvac_action,
    hvac_modes: ["heat", "off"],
    min_temp: 7,
    max_temp: 30,
    target_temp_step: 0.5,
    supported_features: 385,
  },
});
const blind = (friendly_name, current_position) => ({
  state: current_position ? "open" : "closed",
  attributes: { friendly_name, device_class: "blind", current_position, supported_features: 15 },
});
const temperature = (state, friendly_name = "Temperature") => ({
  state,
  attributes: { friendly_name, unit_of_measurement: "°C", device_class: "temperature" },
});
/** A record's cover, drawn: two hills under a low sun. */
const COVER = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#2b2f77"/><stop offset=".55" stop-color="#c8557a"/><stop offset="1" stop-color="#ffb56b"/></linearGradient></defs><path fill="url(#a)" d="M0 0h320v180H0z"/><circle cx="214" cy="104" r="34" fill="#ffe3a8"/><path fill="#7a3a6b" d="M0 126c60-34 104-30 160-6s104 22 160-10v70H0z"/><path fill="#33224f" d="M0 150c70-26 128-16 186 0s92 8 134-6v36H0z"/></svg>',
)}`;
const playing = {
  state: "playing",
  attributes: {
    friendly_name: "Living room",
    media_title: "Evening hills",
    media_artist: "The Lanterns",
    volume_level: 0.4,
    entity_picture: COVER,
    supported_features: 152511,
    device_class: "speaker",
  },
};
const inArea = (area, floor, states) =>
  Object.fromEntries(
    Object.entries(states).map(([id, state]) => [id, { ...state, area, ...(floor && { floor }) }]),
  );

const AMBER = [255, 170, 90];
const ROSE = [255, 102, 153];
const BLUE = [80, 170, 255];

const use = (tangram, params = {}, columns = 12) => ({
  type: "tangram",
  tangram,
  params,
  grid_options: { columns },
});
/** On its own, so not in a grid. */
const alone = (tangram, params = {}) => ({ type: "tangram", tangram, params });
const section = (...cards) => ({ type: "section", cards });

const living = inArea("living_room", undefined, {
  "light.demo_a": light("Ceiling", 71),
  "light.demo_b": light("Reading", 43, AMBER),
  "climate.demo_a": climate("Radiator", 20.5, 21.5),
  "climate.demo_b": climate("Floor", 21, 21, "idle"),
  "cover.demo_a": blind("Garden", 60),
  "cover.demo_b": blind("Street", 100),
});
const bedroom = inArea("bedroom", undefined, {
  "light.demo_c": light("Bedside", 35, ROSE),
  "light.demo_d": light("Ceiling", 0),
  "climate.demo_c": climate("Radiator", 17.5, 18, "heating"),
  "climate.demo_d": climate("Towels", 22, 21, "idle"),
  "cover.demo_c": blind("Window", 0),
  "cover.demo_d": blind("Balcony", 40),
});
const house = Object.assign(
  {},
  ...[
    ["living_room", "ground_floor", "21.4", light("Ceiling", 71)],
    ["kitchen", "ground_floor", "20.1", light("Counter", 80)],
    ["hallway", "ground_floor", "18.9", light("Hall", 0)],
    ["office", "ground_floor", "21.0", light("Desk", 60, BLUE)],
    ["bedroom", "first_floor", "17.5", light("Bedside", 35, ROSE)],
    ["bathroom", "first_floor", "22.8", light("Mirror", 70)],
    ["kids_bedroom", "first_floor", "20.3", light("Stars", 20, AMBER)],
    ["guest_bedroom", "first_floor", "18.1", light("Ceiling", 0)],
  ].map(([area, floor, degrees, lamp]) =>
    inArea(area, floor, {
      [`light.demo_${area}`]: lamp,
      [`sensor.demo_${area}`]: temperature(degrees),
    }),
  ),
);

const LAMP = light("Lamp", 62, AMBER);
const lamp = {
  type: "button",
  entity: "light.lamp",
  slider: {},
  tap_action: { action: "toggle" },
  grid_options: { columns: 12 },
};
/** Two cards that show what a look changes: a slider, colours, corners, a round button. */
const pair = {
  component: section(lamp, use("climate", { entity: "climate.hall" })),
  states: { "light.lamp": LAMP, "climate.hall": climate("Hall", 19.5, 21) },
};
const ceiling = { ...lamp, entity: "light.demo_a" };
const reading = { ...lamp, entity: "light.demo_b" };
const bedside = { ...lamp, entity: "light.demo_c" };
const radiator = use("climate", { entity: "climate.demo_a" });
const grown = {
  ...Object.fromEntries(
    ["light.demo_a", "light.demo_b", "climate.demo_a"].map((id) => [id, living[id]]),
  ),
  "light.demo_c": bedroom["light.demo_c"],
};

const looks = ["Tile", "Soft", "Pill", "Glass", "Midnight", "Dusk"];

/** `wide`: left out where the screen is narrow. */
export const FRAMES = {
  room: [
    { component: alone("room", { area: "living_room" }), states: living },
    { component: alone("room", { area: "bedroom" }), states: bedroom, wide: true },
  ],
  rooms: [{ component: alone("rooms"), states: house }],
  glance: [
    { tangram: "weather", variant: "Daily" },
    { tangram: "people", variant: "Three" },
    { tangram: "needs_attention", variant: "A few things" },
    { tangram: "active", variant: "Some on", wide: true },
  ],
  devices: [
    {
      component: alone("media_artwork", { entity: "media_player.demo" }),
      states: { "media_player.demo": playing },
    },
    { tangram: "climate", variant: "Heating" },
    { tangram: "cover", variant: "Half open" },
    { tangram: "lights", variant: "Three" },
    { tangram: "vacuum", variant: "Cleaning", wide: true },
    { tangram: "lock", variant: "Locked", wide: true },
    { tangram: "sensor_graph", variant: "Temperature", wide: true },
    { tangram: "timer", variant: "Running", wide: true },
    { tangram: "color_light", variant: "Colour", wide: true },
    { tangram: "fan", variant: "Running", wide: true },
    { tangram: "alarm", variant: "Disarmed", wide: true },
  ],
  states: [
    "White",
    "Dimmed",
    "Colour",
    "On or off only",
    "Off",
    "Long name",
    "Unavailable",
    "Missing",
  ].map((variant, index) => ({
    label: variant,
    tangram: "light",
    variant,
    wide: [0, 3, 5, 7].includes(index),
  })),
  grow: [
    { label: "One button", component: section(ceiling), states: grown },
    {
      label: "In a section, with others",
      component: section(
        {
          type: "heading",
          title: { text: "Living room" },
          icon: "mdi:sofa",
          grid_options: { columns: 12 },
        },
        ceiling,
        reading,
        radiator,
      ),
      states: grown,
    },
    {
      label: "In a tab for each room",
      component: {
        type: "tabs",
        tabs: [
          { name: "Living", icon: "mdi:sofa", cards: [ceiling, reading, radiator] },
          { name: "Bedroom", icon: "mdi:bed", cards: [bedside] },
        ],
      },
      states: grown,
    },
  ],
  looks: looks.map((label) => ({ label, theme: label.toLowerCase(), addOns: "", ...pair })),
  value: [
    {
      component: section(
        lamp,
        use("climate", { entity: "climate.hall" }),
        { ...lamp, entity: "light.shelf", slider: undefined, grid_options: { columns: 6 } },
        { type: "button", entity: "cover.blind", slider: {}, grid_options: { columns: 6 } },
      ),
      states: {
        ...pair.states,
        "light.shelf": light("Shelf", 90),
        "cover.blind": blind("Blind", 60),
      },
    },
  ],
  addOns: [
    ["As it is", ""],
    ["Glow", "glow"],
    ["Small corners", "small_corners"],
    ["High contrast", "high_contrast"],
    ["Paper", "paper"],
    ["Glow and Small corners", "small_corners glow"],
  ].map(([label, addOns]) => ({ label, theme: "pill", addOns, ...pair })),
};
