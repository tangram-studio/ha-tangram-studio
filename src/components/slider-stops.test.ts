import { describe, expect, it, vi } from "vitest";
import { sliderSchema } from "../schema/components";
import { stopColor } from "../schema/light-colors";
import { formatValue, fraction, snap, valueAt } from "./slider-model";
import { stoppedModel, type StopConfig } from "./slider-stops";

const light = (attributes: object, state = "on") => ({
  entity_id: "light.a",
  state,
  attributes: {
    supported_color_modes: ["hs", "color_temp"],
    min_color_temp_kelvin: 2000,
    max_color_temp_kelvin: 6500,
    ...attributes,
  },
  last_changed: "",
  last_updated: "",
});
const dim = (percent: number, stops: StopConfig[] = [1, 25, 60, 100]) =>
  stoppedModel(light({ brightness: (percent / 100) * 255 }, percent ? "on" : "off"), { stops })!;

describe("stoppedModel", () => {
  it("gives every stop the same room", () => {
    const model = dim(25);
    expect([0, 0.24, 0.26, 0.6, 0.99, 1].map((at) => valueAt(model, at))).toEqual([
      0, 0, 1, 2, 3, 3,
    ]);
    expect(model.value).toBe(1);
    expect(fraction(model)).toBe(0.5);
    expect(model.write!(2).data).toMatchObject({ brightness_pct: 60 });
  });

  it("shows a value that is no stop as it is", () => {
    const model = dim(43);
    expect(model.value).toBeCloseTo(1 + 18 / 35);
    expect(formatValue(model, model.value)).toBe("43%");
    expect(formatValue(dim(25), 1)).toBe("25%");
    // Past the last stop it is not on it, so that the last can still be picked.
    expect(dim(100, [10, 50]).value).toBe(1.5);
    expect(fraction(dim(100, [10, 50]))).toBe(1);
  });

  it("fills nothing for a light that is off, with a stop for that or without", () => {
    expect(fraction(dim(0))).toBe(0);
    const off = dim(0, [0, 50, 100]);
    expect([off.value, fraction(off), off.write!(0).service]).toEqual([0, 0, "turn_off"]);
    expect(fraction(dim(100, [0, 50, 100]))).toBe(1);
  });

  it("sorts its values, and leaves out those the entity cannot take", () => {
    const stops = [6000, { value: 2700, name: "Warm" }, 9000, 1000];
    const model = stoppedModel(light({ color_mode: "color_temp", color_temp_kelvin: 2703 }), {
      control: "color_temp",
      stops,
    })!;
    expect(model.stops!.length).toBe(2);
    expect(model.value).toBe(0);
    expect(formatValue(model, 0)).toBe("Warm");
    expect(snap(model, 5)).toBe(1);
  });

  it("is the plain slider when no stop can be taken", () => {
    const model = stoppedModel(light({ color_temp_kelvin: 3000 }), {
      control: "color_temp",
      stops: [100, 200],
    })!;
    expect(model.stops).toBeUndefined();
    expect(model.value).toBe(3000);
  });

  it("mixes whites and colours", () => {
    const stops = ["2700K", "orange", "#3366FF"];
    const model = stoppedModel(light({ color_mode: "hs", hs_color: [225, 79] }), {
      control: "color",
      stops,
    })!;
    expect(model.value).toBe(2);
    expect([0, 1, 2].map((at) => formatValue(model, at))).toEqual(["2700 K", "Orange", "#3366FF"]);
    expect(model.write!(0).data).toMatchObject({ color_temp_kelvin: 2700 });
    expect(model.write!(1).data).toMatchObject({ hs_color: [39, 100] });
    const other = stoppedModel(light({ color_mode: "hs", hs_color: [120, 100] }), {
      control: "color",
      stops,
    })!;
    expect(other.unset).toBe(true);
    const whites = stoppedModel(
      light({ supported_color_modes: ["color_temp"], color_mode: "color_temp" }),
      { control: "color", stops },
    )!;
    expect(whites.stops!.length).toBe(1);
  });
});

describe("the stops in the schema", () => {
  const issues = (options: object) =>
    sliderSchema
      .safeParse({ type: "slider", entity: "light.a", ...options })
      .error?.issues.map(({ message }) => message)
      .join() ?? "";

  it("says what is wrong with one", () => {
    expect(issues({ stops: [1, { value: 50, name: "Half" }] })).toBe("");
    expect(issues({ stops: [1, "red"] })).toMatch(/red is not a number/);
    expect(issues({ control: "color" })).toMatch(/needs the stops/);
    expect(issues({ control: "color", stops: ["2700K", "red", "#ff8800"] })).toBe("");
    expect(issues({ control: "color", stops: ["red", "reddish"] })).toMatch(/reddish is no color/);
  });
});

it("reads a colour's hue and saturation", () => {
  expect(stopColor("white")).toMatchObject({ hue: 0, saturation: 0 });
  expect(stopColor("magenta")).toMatchObject({ hue: 300, saturation: 100 });
  expect(stopColor("3000 K")).toEqual({ kelvin: 3000 });
  expect(stopColor("0K")).toBeUndefined();
});

it("writes its value on a button, and on a sub-button only while it is dragged", async () => {
  vi.stubGlobal("customElements", { get: () => undefined, define: () => undefined });
  const { sliderFor } = await import("./slider");
  const slider = { control: "level" } as never;
  const shown = (host: "button" | "sub_button", more = {}) =>
    sliderFor({ entity: "light.a", slider: { ...(slider as object), ...more } as never }, host)
      ?.show_value;
  expect(shown("button")).toBe("always");
  expect(shown("sub_button")).toBe("dragging");
  expect(shown("button", { show_value: "never" })).toBe("never");
});
