import { describe, expect, it } from "vitest";
import { stateColor } from "./types";

const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const names = (css: string) => [...css.matchAll(/--[a-z0-9_-]+/g)].map((m) => m[0]);

describe("stateColor", () => {
  it("names Home Assistant's variables with underscores, device class first", () => {
    expect(names(stateColor(entity("alarm_control_panel.a", "armed_away")))).toEqual([
      "--tangram-active-color",
      "--state-alarm_control_panel-armed_away-color",
      "--state-alarm_control_panel-active-color",
      "--state-active-color",
      "--primary-color",
    ]);
    expect(names(stateColor(entity("binary_sensor.d", "on", { device_class: "door" })))[1]).toBe(
      "--state-binary_sensor-door-on-color",
    );
  });
  it("lets a theme give every entity that is on one colour, but not climate", () => {
    expect(names(stateColor(entity("switch.s", "on")))[0]).toBe("--tangram-active-color");
    expect(names(stateColor(entity("switch.s", "off")))).not.toContain("--tangram-active-color");
    expect(
      names(stateColor(entity("climate.c", "heat", { hvac_action: "heating" }))),
    ).not.toContain("--tangram-active-color");
  });
  it("gives an inactive state its own colour before the inactive one", () => {
    expect(names(stateColor(entity("lock.l", "locked")))).toEqual([
      "--state-lock-locked-color",
      "--state-lock-inactive-color",
      "--state-inactive-color",
      "--disabled-color",
    ]);
  });
  it("colours climate by what it is doing", () => {
    const climate = (action: string) =>
      names(stateColor(entity("climate.c", "heat_cool", { hvac_action: action })))[0];
    expect(climate("cooling")).toBe("--state-climate-cool-color");
    expect(climate("fan")).toBe("--state-climate-fan_only-color");
    expect(climate("idle")).toBe("--state-climate-off-color");
    expect(names(stateColor(entity("climate.c", "heat_cool")))[0]).toBe(
      "--state-climate-heat_cool-color",
    );
  });
  it("shows a light's own colour, and grey without a value", () => {
    const icon = stateColor(entity("light.l", "on", { rgb_color: [1, 2, 3] }));
    expect(icon).toMatch(
      /^rgb\(from rgb\(1,2,3\) round\(calc\(r \* var\(--tangram-light-icon-factor/,
    );
    const fill = stateColor(entity("light.l", "on", { rgb_color: [1, 2, 3] }), "fill");
    expect(fill).toContain("--tangram-light-fill-factor");
    expect(fill).toContain(icon);
    expect(stateColor(entity("light.l", "on", { rgb_color: [250, 240, 230] }))).toContain(
      "rgb(225,225,210)",
    );
    // Brightness only, no colour: as a white light, as Bubble Card.
    expect(stateColor(entity("light.l", "on", { brightness: 230 }))).toContain("rgb(225,225,210)");
    expect(stateColor(entity("light.l", "off"))).not.toContain("rgb(225,225,210)");
    expect(names(stateColor(entity("light.l", "unavailable")))[0]).toBe("--state-inactive-color");
  });
});
