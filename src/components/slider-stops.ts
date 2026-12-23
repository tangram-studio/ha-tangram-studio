import type { HassEntity } from "../ha/types";
import { stopColor } from "../schema/light-colors";
import {
  formatValue,
  sliderModel,
  type ModelOptions,
  type ServiceCall,
  type SliderModel,
} from "./slider-model";

export type StopConfig = number | string | { value: number | string; name?: string | undefined };

interface Stop {
  /** Its name, or its value in words. */
  label: (language?: string) => string;
  color?: string | undefined;
  write?: (() => ServiceCall) | undefined;
}

const split = (stop: StopConfig) => (typeof stop === "object" ? stop : { value: stop });

/** The colour a white of this temperature is drawn in (Tanner Helland's approximation). */
export function kelvinColor(kelvin: number): string {
  const t = kelvin / 100;
  const byte = (value: number) => Math.round(Math.min(255, Math.max(0, value)));
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const green = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  return `rgb(${byte(red)}, ${byte(green)}, ${byte(blue)})`;
}

const nearKelvin = (a: number, b: number) => Math.abs(a - b) <= b * 0.02;
const nearHue = (a: number, b: number, within: number) =>
  Math.abs(((a - b + 540) % 360) - 180) <= within;

/**
 * The slider's model with only its stops to choose from: its values are places in the list, 0 for
 * the first, evenly spaced whatever the stops are worth. A value between two stops is between two
 * places; below the first it is under 0. Without a stop this entity can take, the plain model.
 */
export function stoppedModel(
  entity: HassEntity,
  options: ModelOptions & { stops?: StopConfig[] | undefined },
): SliderModel | undefined {
  const { stops: given = [], ...plain } = options;
  // `min` and `max` limit the free slider; a stop only has to be one the entity can take.
  const whole = { ...plain, min: undefined, max: undefined, step: undefined };
  const made =
    options.control === "color"
      ? colorStops(entity, whole, given)
      : valueStops(entity, whole, given);
  if (!made) return given.length ? sliderModel(entity, plain) : undefined;
  const { stops, value, base } = made;
  const model: SliderModel = {
    value: value ?? -1,
    unset: value === undefined,
    min: 0,
    max: stops.length - 1,
    step: 1,
    unit: "",
    stops: stops.map(({ color }) => ({ color })),
    fromZero: made.fromZero,
    label: (at, language) => stops[at]?.label(language) ?? formatValue(base, base.value, language),
  };
  if (stops.every(({ color }) => color)) model.gradient = stops.map(({ color }) => color!);
  if (stops.every(({ write }) => write)) model.write = (at) => stops[at]!.write!();
  return model;
}

interface Made {
  stops: Stop[];
  /** Where the entity is in the list; undefined when it is nowhere on it. */
  value: number | undefined;
  base: SliderModel;
  fromZero: boolean;
}

function valueStops(
  entity: HassEntity,
  options: ModelOptions,
  given: StopConfig[],
): Made | undefined {
  const base = sliderModel(entity, options);
  if (!base) return undefined;
  const names = new Map<number, string | undefined>();
  for (const { value, name } of given.map(split)) {
    const number = Number(value);
    if (number >= base.min && number <= base.max) names.set(number, name);
  }
  const values = [...names.keys()].sort((a, b) => a - b);
  if (!values.length) return undefined;
  const { control } = options;
  const color = (value: number) =>
    control === "color_temp"
      ? kelvinColor(value)
      : control === "hue"
        ? `hsl(${value} ${options.saturation ?? 100}% 50%)`
        : control === "saturation"
          ? `color-mix(in srgb, ${base.gradient!.at(-1)!} ${value}%, white)`
          : undefined;
  const near = (value: number) =>
    control === "color_temp"
      ? nearKelvin(base.value, value)
      : control === "hue"
        ? nearHue(base.value, value, 2)
        : Math.abs(base.value - value) <= Math.min(base.step, 1) / 2;
  const at = values.findIndex(near);
  return {
    stops: values.map((value) => ({
      label: (language) => names.get(value) || formatValue(base, value, language),
      color: color(value),
      write: base.write && (() => base.write!(value)),
    })),
    value: base.unset ? undefined : at >= 0 ? at : between(values, base),
    base,
    fromZero: values[0] === base.min && !base.gradient,
  };
}

/** Where a value that is no stop is among them. */
function between(values: number[], { value, min }: SliderModel): number {
  const next = values.findIndex((stop) => stop > value);
  // Past the last, and so not on it.
  if (next < 0) return values.length - 0.5;
  const from = next === 0 ? min : values[next - 1]!;
  return next - 1 + (value - from) / (values[next]! - from);
}

/** Whites and colours in one list, in the order given. */
function colorStops(
  entity: HassEntity,
  options: ModelOptions,
  given: StopConfig[],
): Made | undefined {
  const base = sliderModel(entity, options);
  if (!base) return undefined;
  const white = sliderModel(entity, { ...options, control: "color_temp" });
  const stops: Stop[] = [];
  let value: number | undefined;
  const isWhite = entity.attributes.color_mode === "color_temp";
  const hs = entity.attributes.hs_color;
  for (const { value: own, name } of given.map(split)) {
    const color = stopColor(own);
    if (!color) continue;
    const at = stops.length;
    if ("kelvin" in color) {
      const { kelvin } = color;
      if (!white || kelvin < white.min || kelvin > white.max) continue;
      stops.push({
        label: (language) => name || formatValue(white, kelvin, language),
        color: kelvinColor(kelvin),
        write: white.write && (() => white.write!(kelvin)),
      });
      if (isWhite && !white.unset && nearKelvin(white.value, kelvin)) value ??= at;
      continue;
    }
    const { hue, saturation, css } = color;
    const model = sliderModel(entity, { ...options, control: "hue", saturation });
    if (!model) continue;
    const word = String(own);
    stops.push({
      label: () => name || word.charAt(0).toUpperCase() + word.slice(1),
      color: css,
      write: model.write && (() => model.write!(hue)),
    });
    if (!isWhite && Array.isArray(hs) && Math.abs(Number(hs[1]) - saturation) <= 4) {
      // A white has no hue to compare.
      if (saturation <= 4 || nearHue(Number(hs[0]), hue, 4)) value ??= at;
    }
  }
  return stops.length ? { stops, value, base, fromZero: false } : undefined;
}
