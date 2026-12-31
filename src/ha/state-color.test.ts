import { describe, expect, it } from "vitest";
import {
  PLAIN_LIGHT_COLOR,
  asItWorks,
  isAtWork,
  isTinted,
  lightVariables,
  offIcon,
  stateColor,
} from "./types";

const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const names = (css: string) => [...css.matchAll(/--[a-z0-9_-]+/g)].map((m) => m[0]);

it("colours the cards of what is on or at work, not of what only says something", () => {
  const tinted = (id: string) => isTinted(`${id}.a`);
  expect(["light", "climate", "vacuum", "timer", "valve"].every(tinted)).toBe(true);
  expect(["sensor", "binary_sensor", "media_player", "cover"].some(tinted)).toBe(false);
});

describe("stateColor", () => {
  it("names Home Assistant's variables with underscores, device class first", () => {
    expect(names(stateColor(entity("alarm_control_panel.a", "armed_away")))).toEqual([
      "--tangram-active-color",
      "--state-alarm_control_panel-armed_away-color",
      "--state-alarm_control_panel-active-color",
      "--tangram-plain-active-color",
      "--tgs-plain-active-color",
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
  it("leaves Home Assistant's amber to lights", () => {
    const plain = "--tangram-plain-active-color";
    const chain = (id: string, state = "on", more = {}) =>
      names(stateColor(entity(id, state, more)));
    // In place of the amber these have as a domain, after a state's or a device class's own colour.
    expect(chain("switch.s").slice(1, 3)).toEqual(["--state-switch-on-color", plain]);
    expect(chain("switch.s")).not.toContain("--state-switch-active-color");
    const smoke = chain("binary_sensor.b", "on", { device_class: "smoke" });
    expect(smoke.indexOf("--state-binary_sensor-smoke-on-color")).toBeLessThan(
      smoke.indexOf(plain),
    );
    // A domain with a colour of its own keeps it.
    const fan = chain("fan.f");
    expect(fan.indexOf("--state-fan-active-color")).toBeLessThan(fan.indexOf(plain));
    expect(chain("input_boolean.i")).toContain(plain);
    for (const [id, state] of [
      ["light.l", "on"],
      ["climate.c", "heat"],
      ["switch.s", "off"],
      ["sensor.s", "21"],
    ] as const)
      expect(chain(id, state)).not.toContain(plain);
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
  it("gives a card no colour for a thermostat that does not say what it is doing", () => {
    const card = (attributes = {}, state = "auto") =>
      names(stateColor(asItWorks(entity("climate.c", state, attributes))))[0];
    expect(card()).toBe("--state-climate-off-color");
    expect(card({ hvac_action: "heating" })).toBe("--state-climate-heat-color");
    const light = entity("light.l", "on");
    expect(asItWorks(light)).toBe(light);
  });
  it("shows a light's own colour, and Home Assistant's without one", () => {
    const wrapped = stateColor(entity("light.l", "on", { rgb_color: [1, 2, 3] }));
    const own = /^var\(--tgs-light-color, var\(--tangram-light-color, (.*)\)\)$/.exec(wrapped);
    const icon = own?.[1] ?? "";
    expect(icon).toMatch(
      /^rgb\(from rgb\(1,2,3\) round\(calc\(r \* var\(--tangram-light-icon-factor/,
    );
    const fill = stateColor(entity("light.l", "on", { rgb_color: [1, 2, 3] }), "fill");
    expect(fill).toContain("--tangram-light-fill-factor");
    expect(fill).toContain(icon);
    expect(stateColor(entity("light.l", "on", { rgb_color: [250, 240, 230] }))).toContain(
      "rgb(225,225,210)",
    );
    // Brightness only, no colour: a theme's colour for those, else as any entity that is on.
    const plain = entity("light.l", "on", { brightness: 230 });
    expect(stateColor(plain)).toBe(
      `var(--tgs-light-color, var(--tangram-light-color, var(--tangram-plain-light-color, ${PLAIN_LIGHT_COLOR})))`,
    );
    expect(names(stateColor(plain, "fill"))[2]).toBe("--tangram-plain-light-fill-color");
    expect(names(stateColor(entity("light.l", "off")))[0]).toBe("--state-light-off-color");
    expect(names(stateColor(entity("light.l", "unavailable")))[0]).toBe("--state-inactive-color");
  });
  it("draws what Home Assistant does not colour in its icon colour", () => {
    const own = ["--state-icon-color", "--primary-color"];
    expect(names(stateColor(entity("sensor.s", "21")))).toEqual(own);
    expect(names(stateColor(entity("number.n", "21")))).toEqual(own);
    // Not in its icon, but a number's slider takes the theme's one colour, as a chosen option.
    expect(names(stateColor(entity("number.n", "21"), "fill")).slice(0, 3)).toEqual([
      "--tangram-number-slider-color",
      "--tangram-active-color",
      "--tangram-plain-active-color",
    ]);
    expect(names(stateColor(entity("select.s", "Eco")))).toEqual([
      "--tangram-active-color",
      ...own,
    ]);
  });
  it("leaves the theme's one colour out of a forecast", () => {
    expect(names(stateColor(entity("weather.w", "sunny"), "own"))).not.toContain(
      "--tangram-active-color",
    );
  });
  it("keeps a locked lock green while other entities that are off fade", () => {
    expect(names(offIcon(entity("lock.l", "locked")).color)[0]).toBe("--state-lock-locked-color");
    expect(offIcon(entity("lock.l", "locked")).opacity).toBe("1");
    expect(offIcon(entity("switch.s", "off"))).toEqual({
      color: "var(--primary-text-color)",
      opacity: "0.6",
    });
  });
  it("lets a theme or light_color replace a light's own colour", () => {
    // A sub-button reads --tangram-sub-light-color through --tgs-light-color (sub-button.ts).
    const light = stateColor(entity("light.l", "on", { brightness: 230 }));
    expect(names(light).slice(0, 2)).toEqual(["--tgs-light-color", "--tangram-light-color"]);
    expect(stateColor(entity("switch.s", "on"))).not.toContain("--tangram-light-color");
    expect(lightVariables(undefined)).toEqual({});
    expect(lightVariables(false)).toEqual({
      "--tangram-light-color": PLAIN_LIGHT_COLOR,
      "--tangram-sub-light-color": PLAIN_LIGHT_COLOR,
      "--tgs-light-color": PLAIN_LIGHT_COLOR,
    });
    expect(Object.values(lightVariables(true))).toEqual(["initial", "initial", "initial"]);
    expect(names(PLAIN_LIGHT_COLOR)).toEqual([
      "--tangram-active-color",
      "--state-light-on-color",
      "--state-light-active-color",
      "--state-active-color",
      "--primary-color",
    ]);
  });
});

it("a thermostat is at work while it heats or cools, not while it waits or does not say", () => {
  const climate = (state: string, hvac_action?: string) =>
    isAtWork(entity("climate.hall", state, hvac_action ? { hvac_action } : {}));
  expect(climate("heat", "heating")).toBe(true);
  expect(climate("auto", "cooling")).toBe(true);
  expect(climate("heat", "idle")).toBe(false);
  expect(climate("auto")).toBe(false);
  expect(climate("off")).toBe(false);
});
