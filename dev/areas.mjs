// Puts lights, covers and more of Home Assistant's demo in the kitchen and the living room, two of
// the areas a new Home Assistant starts with, for the pictures of what an area holds. Once done it
// changes nothing.

const AREAS = {
  kitchen: ["light.kitchen_lights", "cover.kitchen_window", "fan.ceiling_fan"],
  living_room: [
    "light.ceiling_lights",
    "light.living_room_rgbww_lights",
    "climate.heatpump",
    "cover.living_room_window",
    "switch.decorative_lights",
    "fan.living_room_fan",
  ],
};

/** `page` is signed in to the dev Home Assistant. */
export async function fillAreas(page) {
  await page.waitForFunction(
    (ids) => {
      const hass = document.querySelector("home-assistant")?.hass;
      return ids.every((id) => hass?.states?.[id]) && hass.entities && hass.devices && hass.areas;
    },
    Object.values(AREAS).flat(),
    { timeout: 60000 },
  );
  await page.evaluate(async (areas) => {
    const { hass } = document.querySelector("home-assistant");
    for (const [area_id, ids] of Object.entries(areas)) {
      if (!hass.areas[area_id]) throw new Error(`The dev Home Assistant has no area ${area_id}`);
      for (const id of ids) {
        const entry = hass.entities[id];
        const device = hass.devices[entry?.device_id];
        if (!entry || entry.area_id === area_id || device?.area_id === area_id) continue;
        await hass.callWS(
          device
            ? { type: "config/device_registry/update", device_id: device.id, area_id }
            : { type: "config/entity_registry/update", entity_id: id, area_id },
        );
      }
    }
  }, AREAS);
}
