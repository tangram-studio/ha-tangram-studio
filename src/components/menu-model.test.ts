import { expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { menuItems } from "./menu-model";

const hass = (id: string, state: string, attributes: object) =>
  ({
    states: { [id]: { entity_id: id, state, attributes } },
    formatEntityState: (_: unknown, value: string) => `s:${value}`,
    formatEntityAttributeValue: (_: unknown, __: string, value: string) => `a:${value}`,
  }) as unknown as Hass;

it("offers a select's options and sets the chosen one", () => {
  const items = menuItems(hass("input_select.x", "B", { options: ["A", "B"] }), "input_select.x", {
    labels: { A: "First" },
  });
  expect(items.map(({ label, selected }) => [label, selected])).toEqual([
    ["First", false],
    ["s:B", true],
  ]);
  expect(items[0]!.call).toEqual({
    domain: "input_select",
    service: "select_option",
    data: { entity_id: "input_select.x", option: "A" },
  });
});

it("takes the first list the entity has, unless told which", () => {
  const climate = hass("climate.x", "heat", {
    hvac_modes: ["off", "heat"],
    preset_modes: ["none", "eco"],
    preset_mode: "eco",
  });
  expect(menuItems(climate, "climate.x", {})[1]).toMatchObject({
    value: "heat",
    selected: true,
    icon: "mdi:fire",
  });
  expect(menuItems(climate, "climate.x", { list: "preset_modes" })[1]).toMatchObject({
    label: "a:eco",
    selected: true,
    call: { service: "set_preset_mode", data: { preset_mode: "eco" } },
  });
  const fan = hass("fan.x", "on", { preset_modes: ["auto"], preset_mode: null });
  expect(menuItems(fan, "fan.x", {}).map((i) => i.value)).toEqual(["auto"]);
});

it("keeps to the chosen options, in their order, and offers none that don't exist", () => {
  const select = hass("select.x", "a", { options: ["a", "b", "c"] });
  expect(menuItems(select, "select.x", { options: ["c", "z", "a"] }).map((i) => i.value)).toEqual([
    "c",
    "a",
  ]);
});

it("offers nothing for an entity that is missing or unavailable", () => {
  expect(menuItems(hass("select.x", "unavailable", { options: ["a"] }), "select.x", {})).toEqual(
    [],
  );
  expect(menuItems(hass("select.x", "a", {}), "select.y", {})).toEqual([]);
});

it("offers entries of one's own", () => {
  expect(
    menuItems(hass("a.b", "", {}), undefined, {
      items: [{ name: "Go", action: { action: "navigate" } }],
    }),
  ).toMatchObject([{ label: "Go", action: { action: "navigate" } }]);
});

it("offers a remote's activities and starts the chosen one", () => {
  const remote = hass("remote.x", "on", {
    activity_list: ["Watch TV", "Music"],
    current_activity: "Music",
    supported_features: 4,
  });
  expect(menuItems(remote, "remote.x", {})).toMatchObject([
    { value: "Watch TV", selected: false },
    {
      value: "Music",
      label: "a:Music",
      selected: true,
      call: {
        domain: "remote",
        service: "turn_on",
        data: { entity_id: "remote.x", activity: "Music" },
      },
    },
  ]);
});
