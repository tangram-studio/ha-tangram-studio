// Puts a light, a cover and a fan of Home Assistant's demo in the kitchen, one of the areas a new
// Home Assistant starts with, for the pictures of what an area holds. Once done it changes nothing.

/** `page` is signed in to the dev Home Assistant. */
export async function fillKitchen(page) {
  await page.waitForFunction(
    () => {
      const hass = document.querySelector("home-assistant")?.hass;
      return hass?.states?.["light.kitchen_lights"] && hass.entities && hass.devices && hass.areas;
    },
    undefined,
    { timeout: 60000 },
  );
  await page.evaluate(async () => {
    const { hass } = document.querySelector("home-assistant");
    const area_id = "kitchen";
    if (!hass.areas[area_id]) throw new Error("The dev Home Assistant has no kitchen");
    for (const id of ["light.kitchen_lights", "cover.kitchen_window", "fan.ceiling_fan"]) {
      const entry = hass.entities[id];
      const device = hass.devices[entry?.device_id];
      if (!entry || entry.area_id === area_id || device?.area_id === area_id) continue;
      await hass.callWS(
        device
          ? { type: "config/device_registry/update", device_id: device.id, area_id }
          : { type: "config/entity_registry/update", entity_id: id, area_id },
      );
    }
  });
}
