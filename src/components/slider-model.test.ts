import { describe, expect, it } from "vitest";
import { formatValue, fraction, sliderModel, valueAt } from "./slider-model";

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

  it("spans a light's whole brightness, with min and max only limiting what is set", () => {
    // Measured on Bubble Card: brightness 119 fills 119/255 of the track, whatever its min.
    const light = entity("light.a", "on", { ...dimmable, brightness: 119 });
    const model = sliderModel(light, { min: 5, step: 5 })!;
    expect(fraction({ ...model, value: model.exact! })).toBeCloseTo(119 / 255, 6);
    expect(valueAt(model, 0)).toBe(5);
    expect(valueAt(model, 0.5)).toBe(50);
    // Other sliders still span their min and max.
    const fan = entity("fan.f", "on", {
      percentage: 50,
      percentage_step: 1,
      supported_features: 1,
    });
    const ranged = sliderModel(fan, { min: 20 })!;
    expect(ranged.range).toBeUndefined();
    expect(fraction(ranged)).toBeCloseTo(30 / 80, 6);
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

describe("controls", () => {
  const colour = {
    supported_color_modes: ["hs", "color_temp"],
    supported_features: 32,
    hs_color: [200, 60],
  };
  const call = (e: ReturnType<typeof entity>, o: object, v: number) =>
    sliderModel(e, o)!.write!(v).data;

  it("sets light colour temperature, hue and saturation, with a transition", () => {
    const light = entity("light.a", "on", colour);
    expect(call(light, { control: "color_temp" }, 3000)).toMatchObject({ color_temp_kelvin: 3000 });
    expect(call(light, { control: "hue", transition: 2 }, 10)).toMatchObject({
      hs_color: [10, 60],
      transition: 2,
    });
    expect(call(light, { control: "saturation" }, 5)).toMatchObject({ hs_color: [200, 5] });
    expect(sliderModel(entity("light.a", "on", dimmable), { control: "hue" })).toBeUndefined();
  });

  it("sets a fixed saturation with each hue when asked", () => {
    const light = entity("light.a", "on", colour);
    expect(call(light, { control: "hue", saturation: 100 }, 10)).toMatchObject({
      hs_color: [10, 100],
    });
  });

  it("sets cover tilt, valve position, humidity and temperature", () => {
    const cover = entity("cover.a", "open", { current_tilt_position: 3, supported_features: 128 });
    expect(call(cover, { control: "tilt" }, 7)).toMatchObject({ tilt_position: 7 });
    const valve = entity("valve.a", "open", { current_position: 3, supported_features: 4 });
    expect(call(valve, {}, 7)).toMatchObject({ position: 7 });
    const humidifier = entity("humidifier.a", "on", { humidity: 40 });
    expect(call(humidifier, {}, 50)).toMatchObject({ humidity: 50 });
    const heater = entity("water_heater.a", "eco", { temperature: 40, supported_features: 1 });
    expect(call(heater, {}, 45)).toMatchObject({ temperature: 45 });
  });

  it("keeps a temperature range from crossing and sets both ends", () => {
    const climate = entity("climate.a", "heat_cool", {
      target_temp_low: 18,
      target_temp_high: 24,
      min_temp: 7,
      max_temp: 35,
      supported_features: 3,
    });
    const low = sliderModel(climate, { control: "target_temp_low" })!;
    expect(low.max).toBe(24);
    expect(low.write!(20).data).toMatchObject({ target_temp_low: 20, target_temp_high: 24 });
    expect(sliderModel(climate)).toBeUndefined();
  });

  it("formats with the step's decimals and the unit", () => {
    const model = { value: 0, min: 0, max: 1, step: 0.5, unit: " °C" };
    expect(formatValue(model, 21, "en")).toBe("21.0 °C");
    expect(formatValue({ ...model, step: 1, unit: "%" }, 21, "en")).toBe("21%");
  });

  it("spaces the unit as Home Assistant does", () => {
    const model = { value: 0, min: 0, max: 1, step: 0.5, unit: "°C" };
    expect(formatValue(model, 21.5, "en")).toBe("21.5 °C");
    expect(formatValue({ ...model, unit: "°" }, 21.5, "en")).toBe("21.5°");
    expect(formatValue({ ...model, step: 1, unit: "%" }, 21, "de")).toBe("21 %");
    expect(formatValue({ ...model, step: 10, unit: "K" }, 2700, "en")).toBe("2700 K");
  });

  it("shows a fan's speed in whole percent, whatever its step", () => {
    const fan = sliderModel(
      entity("fan.a", "on", { percentage: 66.66, percentage_step: 33.33, supported_features: 1 }),
    )!;
    expect(formatValue(fan, fan.value, "en")).toBe("67%");
  });
});

describe("slider options", () => {
  it("take a saturation only for hue", async () => {
    const { buttonSchema } = await import("../schema/components");
    const parse = (slider: object) =>
      buttonSchema.safeParse({ type: "button", entity: "light.a", slider }).success;
    expect(parse({ control: "hue", saturation: 100, value_position: "center" })).toBe(true);
    expect(parse({ saturation: 100 })).toBe(false);
  });
});
