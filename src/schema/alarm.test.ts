import { expect, it } from "vitest";
import { menuItems } from "../components/menu-model";
import type { Hass } from "../ha/types";
import { alarmModes, wantsCode } from "./alarm";
import { shownCommands } from "./commands";

const panel = (state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id: "alarm_control_panel.home",
  state,
  attributes: { supported_features: 7, ...attributes },
  last_changed: "",
  last_updated: "",
});
const names = (state: string, asked?: string[]) =>
  shownCommands(panel(state), asked).map(({ name }) => name);

it("offers the modes the panel supports, and disarming always", () => {
  expect(alarmModes({ supported_features: 3 })).toEqual(["armed_home", "armed_away", "disarmed"]);
  expect(alarmModes({})).toEqual(["disarmed"]);
});

it("shows the ways to arm a disarmed panel, and only how to disarm any other", () => {
  expect(names("disarmed")).toEqual(["arm_home", "arm_away", "arm_night"]);
  expect(names("disarmed", ["disarm", "arm_vacation", "arm_away"])).toEqual(["arm_away"]);
  for (const state of ["armed_away", "arming", "pending", "triggered"])
    expect(names(state)).toEqual(["disarm"]);
});

it("asks for a code by Home Assistant's rule", () => {
  const code = { code_format: "number" };
  expect(wantsCode({}, "alarm_disarm")).toBe(false);
  expect(wantsCode(code, "alarm_disarm")).toBe(true);
  expect(wantsCode({ ...code, code_arm_required: false }, "alarm_arm_away")).toBe(false);
  expect(wantsCode({ ...code, code_arm_required: true }, "alarm_arm_away")).toBe(true);
  expect(wantsCode({ code_format: null, code_arm_required: true }, "alarm_arm_away")).toBe(false);
  expect(wantsCode({ ...code, code_arm_required: true }, "alarm_trigger")).toBe(false);
});

it("makes a menu of the modes, each with its own service", () => {
  const hass = {
    states: { "alarm_control_panel.home": panel("armed_home") },
    formatEntityState: (_: unknown, state: string) => state,
  } as unknown as Hass;
  const items = menuItems(hass, "alarm_control_panel.home", {});
  expect(items.map(({ value, selected }) => [value, selected])).toEqual([
    ["armed_home", true],
    ["armed_away", false],
    ["armed_night", false],
    ["disarmed", false],
  ]);
  expect(items[3]!.call).toEqual({
    domain: "alarm_control_panel",
    service: "alarm_disarm",
    data: { entity_id: "alarm_control_panel.home" },
  });
});
