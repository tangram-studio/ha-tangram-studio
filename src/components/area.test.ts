import { expect, test } from "vitest";
import type { Hass } from "../ha/types";
import type { ButtonConfig } from "../schema/components";
import { checkComponent } from "../schema/check";
import { headingOfArea, withArea } from "./area";

const hass = {
  areas: { kitchen: { name: "Kitchen", icon: "mdi:stove" }, hall: { name: "Hall", icon: null } },
} as unknown as Hass;
const button = (rest: Partial<ButtonConfig>): ButtonConfig => ({ type: "button", ...rest });

test("a button takes its area's name and icon, unless it gives its own", () => {
  expect(withArea(hass, button({ area: "kitchen" }))).toMatchObject({
    name: "Kitchen",
    icon: "mdi:stove",
  });
  expect(withArea(hass, button({ area: "hall", name: "Entrance" }))).toMatchObject({
    name: "Entrance",
    icon: "mdi:texture-box",
  });
  const plain = button({ entity: "light.a" });
  expect(withArea(hass, plain)).toBe(plain);
});

test("an area that is not there says so", () => {
  expect(withArea(hass, button({ area: "attic" }))).toMatchObject({
    name: "attic",
    subtitle: { text: "Area not found" },
  });
});

test("card features are about an entity or an area, a template's too", () => {
  const features = [{ type: "area-controls" }];
  expect(checkComponent({ type: "button", features })).toEqual([
    "features: features need an entity or an area",
  ]);
  expect(checkComponent({ type: "button", area: "kitchen", features })).toEqual([]);
  const area = { template: "{{ area_id('light.a') }}" };
  expect(checkComponent({ type: "button", area, features })).toEqual([]);
});

test("a heading takes them too, but no icon where the area has none", () => {
  expect(headingOfArea(hass, { area: "kitchen" })).toMatchObject({
    name: "Kitchen",
    icon: "mdi:stove",
  });
  expect(headingOfArea(hass, { area: "hall" })).toEqual({ area: "hall", name: "Hall" });
  expect(headingOfArea(hass, { area: "kitchen", name: "Galley" }).name).toBe("Galley");
});
