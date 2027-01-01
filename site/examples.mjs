// How the site presents the tangrams on its Examples pages: their titles and groups, which are left
// out, and the variations shown under some. The tangrams themselves are the standard ones
// (custom_components/tangram_studio/shipped/tangrams/) and the test ones (dev/config/tangram/).

/**
 * The groups of the list and the sidebar, the Studio's own (`SHELVES` in src/tangram/shelves.ts), each with its pages: a tangram, its page's title and when
 * someone would want it. `with` are others like it, on the same page.
 */
export const GROUPS = {
  "Large and moving": {
    sky: {
      title: "The weather as a picture",
      use: "the top of a dashboard should be worth looking at, and still say how warm it is.",
    },
    big_room: {
      title: "A room with a large icon",
      use: "you want a home page of rooms that you know from across the kitchen.",
    },
    big_icon: {
      title: "Anything with a large icon",
      use: "one lamp, fan or coffee machine deserves more than a row, and may move while it is on.",
    },
    big_climate: {
      title: "The temperature in large figures",
      use: "you want to read the temperature from the sofa, and see whether it heats.",
    },
    garage: {
      title: "A garage door that opens",
      use: "one look should tell you whether the garage is open, and whether it moves.",
    },
    pool: {
      title: "A pool over moving waves",
      use: "you have a pool, a tank or a well, with a pump that should run, or should not.",
    },
    power_flow: {
      title: "Where your power goes",
      use: "you have solar panels, and want to see what they feed: the home, the battery or the grid.",
    },
  },
  "Home and rooms": {
    status_strip: {
      title: "The house in a line",
      use: "the top of a dashboard should say how many lights are on, what is open and who is home.",
    },
    needs_attention: {
      title: "What needs attention",
      use: "you want to hear of low batteries, open windows and lost devices, and of nothing else.",
    },
    active: {
      title: "What is on now",
      use: "you leave the house, and want to see what is still on.",
    },
    rooms: {
      title: "Every room",
      use: "a dashboard should show the whole home by itself, and follow when a room is added.",
    },
    room_card: {
      title: "A room in one card",
      use: "you want a room's temperature and what is on there, with the rest one tap away.",
    },
    laundry: {
      title: "A washing machine that moves",
      use: "you want to see from across the room that something runs, or is done.",
    },
    cards_inside: {
      title: "Other cards inside a button and a list",
      use: "a card you already use should be part of a button, or stand between rows.",
    },
    hazard: {
      title: "A garage door with hazard stripes",
      use: "you want something no option draws, in a few lines of CSS.",
    },
    room: {
      title: "A whole room, by kind",
      use: "a room should fill itself: its lights first, then the heating, then the rest.",
    },
    tabs: {
      title: "Room in tabs",
      use: "a room has more than fits, and you want it in one place.",
    },
    people: { title: "Everyone", use: "you want to see who is home, and since when." },
    person: { title: "Person", use: "you want one person's card, with buttons of your own." },
  },
  "Lights and switches": {
    sockets: {
      title: "Sockets with a child lock",
      use: "a plug or a strip has a child lock, and an outlet should not go off by accident.",
    },
    light: {
      title: "Light",
      use: "you want a card for a light: tap to switch it, swipe to dim it.",
    },
    lights: {
      title: "Lights side by side",
      use: "a few lights belong together, or a room has many, and a card for each takes too much room.",
    },
    color_light: {
      title: "Light with colour sliders",
      use: "you often change a light's colour or warmth, and want that on the card itself.",
    },
    switch: { title: "Switch", use: "something is only on or off, such as a plug or a pump." },
    guarded_switch: {
      title: "A switch not pressed by accident",
      use: "a stray tap would do harm: a freezer, a server, a pump. Pick how it is guarded.",
      with: {
        toggle: "Only a small button switches it",
        toggle_ask: "It asks first",
        toggle_double: "It needs a double tap",
        guarded_toggle: "A child lock turns it off",
      },
    },
    socket: {
      title: "Power strips",
      use: "sockets come in pairs or strips, and a child lock should cover them.",
      with: { socket_gangs: "A strip of any length", socket_room: "All the strips of a room" },
    },
  },
  "Climate and water": {
    climate: { title: "Thermostat", use: "you set a room's temperature from the dashboard." },
    thermostats: {
      title: "All the heating",
      use: "you want every thermostat in one place, and to see how many are heating.",
    },
    humidifier: { title: "Humidifier", use: "you set how humid a room should be." },
    fan: { title: "Fan", use: "you want the fan's speed on the card, not only on and off." },
    water_heater: { title: "Water heater", use: "you want the boiler's temperature and mode." },
    valve: { title: "Valve", use: "you turn water or gas on and off." },
  },
  "Weather and readings": {
    weather: { title: "Weather", use: "you want the weather now, and the days or hours ahead." },
    sensor: { title: "Sensor", use: "you want one reading, and when it last changed." },
    sensor_graph: {
      title: "Sensor with its history",
      use: "whether a reading rises or falls matters as much as its value.",
    },
    readout: {
      title: "Reading that warns when low",
      use: "a value should be seen when it is too low, such as a battery or a water level.",
    },
    status: {
      title: "Service status",
      use: "you want to know at a glance whether something is running, and since when.",
    },
    batteries: {
      title: "Batteries, the lowest first",
      use: "you want to know which battery to change next.",
    },
  },
  "Doors, blinds and security": {
    cover: {
      title: "Cover",
      use: "you open blinds, shutters or a garage door, all the way or part.",
    },
    curtain: {
      title: "Curtain that can be disabled",
      use: "an automation moves the curtain, and sometimes you want it left alone.",
    },
    lock: {
      title: "Lock",
      use: "you lock and unlock a door, and a stray tap should not open it.",
    },
    alarm: { title: "Alarm panel", use: "you arm and disarm the house from a dashboard." },
    camera: { title: "Camera", use: "you want to see who is there without opening the camera." },
  },
  Media: {
    now_playing: {
      title: "What is playing now",
      use: "the player should be there while something plays, and gone when nothing does.",
    },
    media: {
      title: "Media player",
      use: "you play, skip and change the volume from the dashboard.",
    },
    media_artwork: {
      title: "Media player over its artwork",
      use: "what is playing should be easy to see from across the room.",
    },
  },
  "Appliances and devices": {
    appliance: {
      title: "Washing machine that says when it is done",
      use: "a machine reports what it is doing, and you want to know when it has finished.",
      with: { machine: "Coloured by its program, which a tap opens" },
    },
    vacuum: { title: "Vacuum", use: "you start, stop and send the vacuum home." },
    lawn_mower: { title: "Lawn mower", use: "you start, pause and send the mower home." },
    devices: {
      title: "Group of devices",
      use: "devices of several kinds belong together, such as everything in the media corner.",
    },
    update: { title: "Update", use: "you want to know of an update, and install it." },
  },
  "Controls and headings": {
    scenes: {
      title: "Scenes side by side",
      use: "a few scenes or scripts should be one press away, in little room.",
    },
    run: { title: "Scene, script or button", use: "one press should do something." },
    timer: { title: "Timer", use: "you start a timer from the dashboard, and see when it ends." },
    number: { title: "Number", use: "you set a value, such as a delay or a target." },
    select: { title: "Select", use: "you pick one of a few choices, such as a house mode." },
    heading: { title: "Heading", use: "cards that belong together need a title over them." },
    badges: { title: "Row of badges", use: "a few states should be in sight without taking room." },
    nav_bar: {
      title: "Nav bar",
      use: "you go between a few views often, on a phone most of all.",
    },
    by_width: {
      title: "A card that changes with its width",
      use: "the same card is used in a wide place and in a narrow one.",
    },
  },
  Parts: {
    power: {
      title: "A power button that can be locked",
      use: "a card of yours switches something that a child, or a sleeve, should not.",
    },
    child_lock: {
      title: "A child lock's button",
      use: "a card of yours has `power` buttons that share a lock.",
    },
    picker: {
      title: "A choice inside a card",
      use: "a washing machine, a heater or a scene has a list to choose from, and its card has room.",
    },
    reading: {
      title: "A value inside a card",
      use: "a card of yours should also say a temperature, a battery or the power it draws.",
    },
  },
};

/** Examples made with another project's cards: their pictures, and where each is told. */
export const OTHERS = [
  {
    title: "Mushroom cards, one room at a time",
    picture: "together/mushroom.png",
    alt: "A bedroom made of Mushroom cards: a title, two lights with sliders and a thermostat",
    link: "compare/mushroom/#using-them-together",
  },
  {
    title: "A Bubble Card with inputs",
    picture: "together/bubble-card.png",
    alt: "A living room as one Bubble Card with a sub-button for each lamp",
    link: "compare/bubble-card/#using-them-together",
  },
  {
    title: "A button-card with inputs",
    picture: "together/button-card.png",
    alt: "Three appliances, each with a ring round its icon that fills with the power it takes",
    link: "compare/button-card/#using-them-together",
  },
];

/**
 * Test tangrams without a page: near copies of others, made for one check, or shown in a guide
 * (`<!-- example: tile_light -->` in docs/).
 */
export const UNLISTED = new Set([
  "all_switches",
  "badge_bar",
  "column",
  "fancy_light",
  "flexible_light",
  "swipe_light",
  "no_lines",
  "radiator",
  "whole_room",
  "room_light",
  "notice",
  "section_title",
  "square_light",
  "stops",
  "tile_light",
]);

/** The cards the Theming page draws in each shipped theme: a standard tangram and its variant. */
export const THEMED = [
  ["light", "White"],
  ["cover", "Half open"],
  ["lock", "Locked"],
  ["climate", "Heating"],
];

const LAMP = {
  "light.lamp": {
    state: "on",
    attributes: {
      friendly_name: "Lamp",
      brightness: 150,
      color_mode: "color_temp",
      color_temp_kelvin: 3000,
      rgb_color: [255, 180, 107],
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6500,
      supported_color_modes: ["color_temp"],
    },
  },
};

const HALL = {
  state: "heat",
  attributes: {
    friendly_name: "Hall",
    hvac_modes: ["off", "heat"],
    hvac_action: "heating",
    current_temperature: 19.5,
    temperature: 21,
    min_temp: 7,
    max_temp: 30,
    target_temp_step: 0.5,
    supported_features: 1,
  },
};

/** What else a tangram's card can be, each drawn live from its YAML. */
export const VARIATIONS = {
  by_width: [
    {
      title: "Two beside each other",
      about: "The same card twice, each half as wide: nothing is set on either.",
      states: {
        "climate.hall": HALL,
        "climate.bedroom": {
          ...HALL,
          attributes: { ...HALL.attributes, friendly_name: "Bedroom" },
        },
      },
      yaml: `type: custom:tangram-group
cards:
  - { type: tangram, tangram: by_width, params: { climate: climate.hall }, grid_options: { columns: 6 } }
  - { type: tangram, tangram: by_width, params: { climate: climate.bedroom }, grid_options: { columns: 6 } }`,
    },
  ],
  light: [
    {
      title: "With a button of its own",
      about: "The `more` slot takes sub-buttons. This one opens the light's details.",
      states: LAMP,
      yaml: `type: custom:tangram-card
tangram: light
params: { entity: light.lamp }
slots:
  more:
    - { type: sub_button, icon: mdi:palette, tap_action: { action: more-info } }`,
    },
    {
      title: "Another look, on this card only",
      about:
        "A `style` changes one place that uses the tangram. For a look that many cards share, make a [theme](/ha-tangram-studio/themes/).",
      states: LAMP,
      yaml: `type: custom:tangram-card
tangram: light
params: { entity: light.lamp }
style: { border_radius: 0 }`,
    },
    {
      title: "Brightness beside the state",
      about:
        "What the tangram has no input for is a change to the tangram: [make it in the Studio](/ha-tangram-studio/studio/#changing-one-from-the-library), for every light or for a copy, or write the [button](/ha-tangram-studio/components/button/) yourself.",
      states: LAMP,
      yaml: `type: custom:tangram-button
entity: light.lamp
subtitle: [state, { attribute: brightness }]
tint: true
slider: {}
tap_action: { action: toggle }`,
    },
  ],
  climate: [
    {
      title: "Plus and minus beside the name",
      about:
        "One line instead of two, for a radiator with a single target. It is a [button](/ha-tangram-studio/components/button/) with the stepper where it is by default.",
      states: {
        "climate.radiator": {
          state: "heat",
          attributes: {
            friendly_name: "Radiator",
            hvac_modes: ["off", "heat", "auto"],
            hvac_action: "heating",
            current_temperature: 19.5,
            temperature: 21,
            min_temp: 7,
            max_temp: 30,
            target_temp_step: 0.5,
            supported_features: 1,
          },
        },
      },
      yaml: `type: custom:tangram-button
entity: climate.radiator
subtitle: { attribute: current_temperature }
stepper: { step: 0.5 }
sub_buttons:
  - entity: climate.radiator
    icon: mdi:thermostat
    tint: true
    menu: { list: hvac_modes, show_arrow: false }`,
    },
  ],
};
