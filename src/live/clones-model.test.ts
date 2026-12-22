import { describe, expect, it } from "vitest";
import type { HassEntity } from "../ha/types";
import {
  areaControls,
  brightnessOf,
  clonedCard,
  controlCall,
  controlOf,
  tileColor,
  tileState,
} from "./clones-model";

const entity = (entity_id: string, state: string, attributes = {}): HassEntity => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});

describe("the tile the site clones", () => {
  it("is a tile with the options the clone follows", () => {
    expect(
      clonedCard({ type: "tile", entity: "light.a", features: [{ type: "light-brightness" }] }),
    ).toBe(true);
    expect(clonedCard({ type: "tile", entity: "light.a", features_position: "inline" })).toBe(
      false,
    );
    expect(clonedCard({ type: "tile", entity: "light.a", hide_state: true })).toBe(false);
    expect(clonedCard({ type: "picture-entity", entity: "camera.a" })).toBe(false);
  });

  it("says an on light's brightness, otherwise the state", () => {
    expect(tileState(entity("light.a", "on", { brightness: 180 }), "On")).toBe("71%");
    expect(tileState(entity("light.a", "off"), "Off")).toBe("Off");
    expect(tileState(entity("switch.a", "on"), "On")).toBe("On");
  });

  it("is in the light's colour, its domain's when on, grey when off", () => {
    expect(tileColor(entity("light.a", "on", { rgb_color: [255, 64, 112] }))).toBe(
      "rgb(255, 64, 112)",
    );
    expect(tileColor(entity("light.a", "on"))).toContain("--state-light-active-color");
    expect(tileColor(entity("light.a", "off"))).toBe("var(--state-inactive-color)");
    expect(tileColor(entity("light.a", "unavailable"))).toContain("--state-unavailable-color");
  });
});

describe("the brightness bar", () => {
  it("is the brightness in per cent, 0 when off", () => {
    expect(brightnessOf(entity("light.a", "on", { brightness: 255 }))).toBe(100);
    expect(brightnessOf(entity("light.a", "on", { brightness: 1 }))).toBe(1);
    expect(brightnessOf(entity("light.a", "off", { brightness: 200 }))).toBe(0);
  });
});

describe("the area controls", () => {
  const kitchen = [
    entity("cover.window", "closed", { device_class: "window" }),
    entity("light.ceiling", "off"),
    entity("light.counter", "on"),
    entity("fan.ceiling", "off"),
    entity("sensor.temperature", "19"),
  ];

  it("group the area's entities by kind, in Home Assistant's order", () => {
    const shown = areaControls(kitchen);
    expect(shown.map((one) => [one.control, one.active, one.state])).toEqual([
      ["light", true, "on"],
      ["fan", false, "off"],
      ["cover-window", false, "closed"],
    ]);
  });

  it("show four at most, and a cover by its device class only", () => {
    expect(controlOf(entity("cover.a", "open"))).toBeUndefined();
    const many = ["light", "fan", "switch"].map((domain) => entity(`${domain}.a`, "off"));
    const covers = ["blind", "door"].map((device_class) =>
      entity(`cover.${device_class}`, "closed", { device_class }),
    );
    expect(areaControls([...many, ...covers]).map((one) => one.control)).toEqual([
      "light",
      "fan",
      "cover-blind",
      "cover-door",
    ]);
  });

  it("turn all of a kind off when any is on, and on when none is", () => {
    const [lights, fans, windows] = areaControls(kitchen);
    expect(controlCall(lights!)).toEqual({
      domain: "light",
      service: "turn_off",
      data: { entity_id: ["light.ceiling", "light.counter"] },
    });
    expect(controlCall(fans!).service).toBe("turn_on");
    expect(controlCall(windows!)).toEqual({
      domain: "cover",
      service: "open_cover",
      data: { entity_id: ["cover.window"] },
    });
  });
});
