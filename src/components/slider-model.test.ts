import { describe, expect, it } from "vitest";
import { fraction, sliderModel, valueAt } from "./slider-model";

const entity = (entity_id: string, state: string, attributes = {}) => ({
  entity_id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const dimmable = { supported_color_modes: ["brightness"], brightness: 128 };

describe("sliderModel", () => {
  it("maps light brightness to percent, and 0 to off", () => {
    const model = sliderModel(entity("light.a", "on", dimmable))!;
    expect(model.value).toBe(50);
    expect(model.write!(30)).toEqual({
      domain: "light",
      service: "turn_on",
      data: { entity_id: "light.a", brightness_pct: 30 },
    });
    expect(model.write!(0).service).toBe("turn_off");
    expect(sliderModel(entity("light.a", "off", dimmable))!.value).toBe(0);
  });

  it("offers nothing for what cannot slide", () => {
    expect(
      sliderModel(entity("light.a", "on", { supported_color_modes: ["onoff"] })),
    ).toBeUndefined();
    expect(sliderModel(entity("light.a", "unavailable", dimmable))).toBeUndefined();
    expect(sliderModel(entity("sensor.a", "unknown"))).toBeUndefined();
    expect(sliderModel(entity("sensor.a", "hello"))).toBeUndefined();
    expect(sliderModel(entity("sensor.a", "5"), { min: 10, max: 10 })).toBeUndefined();
  });

  it("is read-only when the entity or the configuration says so", () => {
    expect(sliderModel(entity("cover.a", "open", { current_position: 40 }))!.write).toBeUndefined();
    expect(sliderModel(entity("sensor.a", "40"))!.write).toBeUndefined();
    expect(
      sliderModel(entity("light.a", "on", dimmable), { read_only: true })!.write,
    ).toBeUndefined();
  });

  it("snaps to the step and stays in range", () => {
    const model = sliderModel(entity("number.a", "0.3", { min: 0, max: 1, step: 0.1 }))!;
    expect(valueAt(model, 0.34)).toBe(0.3);
    expect(valueAt(model, 5)).toBe(1);
    expect(fraction({ ...model, value: 9 })).toBe(1);
  });
});
