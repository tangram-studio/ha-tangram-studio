/** What the library's are for, in the order shown; a test keeps every one in it once. */
export const SHELVES: readonly { title: string; ids: readonly string[] }[] = [
  {
    title: "Home and rooms",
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
    ids: ["light", "lights", "color_light", "switch"],
  },
  {
    title: "Climate and water",
    ids: ["climate", "thermostats", "humidifier", "fan", "water_heater", "valve"],
  },
  { title: "Weather and readings", ids: ["weather", "sensor", "sensor_graph", "batteries"] },
  { title: "Doors, blinds and security", ids: ["cover", "lock", "alarm", "camera"] },
  { title: "Media", ids: ["now_playing", "media", "media_artwork"] },
  {
    title: "Appliances and devices",
    ids: ["appliance", "vacuum", "lawn_mower", "device_group", "update"],
  },
  {
    title: "Controls and headings",
    ids: ["scenes", "run", "timer", "number", "select", "heading", "badges"],
  },
];
