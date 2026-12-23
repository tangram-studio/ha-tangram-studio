// How the site presents the tangrams on its Examples pages: their titles and groups, which are left
// out, and the variations shown under some. The tangrams themselves are the standard ones
// (custom_components/tangram_studio/shipped/tangrams/) and the test ones (dev/config/tangram/).

/** The groups of the list and the sidebar, each with its tangrams and their pages' titles. */
export const GROUPS = {
  Lights: {
    std_light: "Light",
    std_color_light: "Light with colour sliders",
    tile_light: "Home Assistant's tile as a tangram",
  },
  "Switches and sockets": {
    std_switch: "Switch",
    std_fan: "Fan",
    guarded_switch: "Double-tap switch",
    guarded_toggle: "Switch button with a child lock",
    socket: "Double socket with a child lock",
    socket_gangs: "Power strip with a child lock",
  },
  "Climate and weather": {
    std_climate: "Thermostat",
    std_humidifier: "Humidifier",
    std_water_heater: "Water heater",
    std_weather: "Weather",
  },
  "Doors, covers and security": {
    std_cover: "Cover",
    curtain: "Curtain that can be disabled",
    std_valve: "Valve",
    std_lock: "Lock",
    std_alarm: "Alarm panel",
  },
  Media: {
    std_media: "Media player",
    std_media_artwork: "Media player over its artwork",
  },
  "Sensors and helpers": {
    std_sensor: "Sensor",
    readout: "Reading that warns when low",
    status: "Service status",
    std_person: "Person",
    std_number: "Number",
    std_select: "Select",
    std_run: "Scene, script or button",
    std_update: "Update",
  },
  Appliances: {
    std_vacuum: "Vacuum",
    appliance: "Washing machine",
  },
  "Rooms and layout": {
    std_heading: "Heading",
    std_area: "Area",
    std_room: "Room",
    std_device_group: "Group of devices",
    room_popup: "Room in a pop-up",
    tabs: "Room in tabs",
  },
};

/** Test tangrams without a page: near copies of others, or made for one check. */
export const UNLISTED = new Set([
  "badge_bar",
  "column",
  "fancy_light",
  "flexible_light",
  "light",
  "nav_bar",
  "radiator",
  "room",
  "room_light",
  "square_light",
  "stops",
]);

/** The cards the Theming page draws in each shipped theme: a standard tangram and its variant. */
export const THEMED = [
  ["std_light", "White"],
  ["std_cover", "Half open"],
  ["std_lock", "Locked"],
  ["std_climate", "Heating"],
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

/** What else a tangram's card can be, each drawn live from its YAML. */
export const VARIATIONS = {
  std_light: [
    {
      title: "With a button of its own",
      about: "The `more` slot takes sub-buttons. This one opens the light's details.",
      states: LAMP,
      yaml: `type: custom:tangram-card
tangram: std_light
params: { entity: light.lamp }
slots:
  more:
    - { type: sub_button, icon: mdi:palette, tap_action: { action: more-info } }`,
    },
    {
      title: "Another look, on this card only",
      about:
        "A `style` changes one place that uses the tangram. For a look that many cards share, make a [theme](/ha-tangram-studio/theming/).",
      states: LAMP,
      yaml: `type: custom:tangram-card
tangram: std_light
params: { entity: light.lamp }
style: { border_radius: 0 }`,
    },
    {
      title: "Brightness beside the state",
      about:
        "What the tangram has no parameter for is a change to the tangram: duplicate it in the Studio, or write the [button](/ha-tangram-studio/components/button/) yourself.",
      states: LAMP,
      yaml: `type: custom:tangram-button
entity: light.lamp
subtitle: [state, { attribute: brightness }]
tint: true
slider: {}
tap_action: { action: toggle }`,
    },
  ],
  std_climate: [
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
