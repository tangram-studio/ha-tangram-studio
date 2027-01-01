/**
 * What the library's are for, in the order shown; a test keeps every one in it once. `special`: cards
 * to choose for how they look, which are not suggested for an entity by themselves.
 */
export const SHELVES: readonly {
  title: string;
  special?: boolean;
  icon: string;
  ids: readonly string[];
}[] = [
  {
    title: "Large and moving",
    icon: "mdi:creation-outline",
    special: true,
    ids: ["sky", "big_room", "big_icon", "big_climate", "garage", "pool", "power_flow"],
  },
  {
    title: "Home and rooms",
    icon: "mdi:home-outline",
    ids: [
      "status_strip",
      "needs_attention",
      "active",
      "rooms",
      "room_card",
      "room",
      "people",
      "person",
    ],
  },
  {
    title: "Lights and switches",
    icon: "mdi:lightbulb-outline",
    ids: ["light", "lights", "color_light", "switch", "sockets", "power", "child_lock"],
  },
  {
    title: "Climate and water",
    icon: "mdi:thermostat",
    ids: ["climate", "thermostats", "humidifier", "fan", "water_heater", "valve"],
  },
  {
    title: "Weather and readings",
    icon: "mdi:weather-partly-cloudy",
    ids: ["weather", "sensor", "sensor_graph", "batteries", "reading"],
  },
  {
    title: "Doors, blinds and security",
    icon: "mdi:shield-home-outline",
    ids: ["cover", "lock", "alarm", "camera"],
  },
  {
    title: "Media",
    icon: "mdi:play-circle-outline",
    ids: ["now_playing", "media", "media_artwork"],
  },
  {
    title: "Appliances and devices",
    icon: "mdi:washing-machine",
    ids: ["appliance", "vacuum", "lawn_mower", "devices", "update"],
  },
  {
    title: "Controls and headings",
    icon: "mdi:gesture-tap-button",
    ids: ["scenes", "run", "timer", "number", "select", "picker", "heading", "badges"],
  },
];
