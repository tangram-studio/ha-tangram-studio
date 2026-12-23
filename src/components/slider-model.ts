import { domainOf, type HassEntity } from "../ha/types";
import { controlsOf, type Control } from "../schema/controls";

export interface ModelOptions {
  control?: Control | undefined;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  transition?: number | undefined;
  read_only?: boolean | undefined;
  /** For hue: the saturation to set with each hue, instead of the light's own. */
  saturation?: number | undefined;
  /** Home Assistant's own temperature unit, which climate entities use. */
  temperatureUnit?: string | undefined;
}

export interface ServiceCall {
  domain: string;
  service: string;
  data: Record<string, unknown>;
}

export interface SliderModel {
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** Decimals to show, when the step's own would be wrong (a fan's 33.33 % steps). */
  decimals?: number;
  /** The entity reports no value now; `value` is only where a drag would start. */
  unset?: boolean;
  /** Colours along the track, from min to max, when the colour itself is what is set. */
  gradient?: string[];
  /** How to apply a value, or undefined when the entity cannot be set. */
  write?: (value: number) => ServiceCall;
  /**
   * What the track spans, when not `min` to `max`: a light's brightness spans 0 to 100 % whatever
   * `min` and `max` are given, which then only limit what can be set, as Bubble Card's slider.
   */
  range?: { min: number; max: number };
  /** The value as reported, unrounded, for the fill (a light's brightness out of 255). */
  exact?: number;
  /** Its values are places in this list, 0 for the first (slider-stops.ts). */
  stops?: { color?: string | undefined }[];
  /** The first stop is the entity's lowest value, which fills nothing. */
  fromZero?: boolean;
  /** A value in words, when not a number with its unit. */
  label?: (value: number, language?: string) => string;
}

const num = (value: unknown): number | undefined => {
  if (typeof value === "string") return value.trim() ? num(Number(value)) : undefined;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
};
const supports = (entity: HassEntity, feature: number): boolean =>
  ((num(entity.attributes.supported_features) ?? 0) & feature) !== 0;

const COVER_SET_POSITION = 4;
const COVER_SET_TILT_POSITION = 128;
const VALVE_SET_POSITION = 4;
const FAN_SET_SPEED = 1;
const MEDIA_VOLUME_SET = 4;
const CLIMATE_TEMPERATURE = 1;
const CLIMATE_TEMPERATURE_RANGE = 2;
const CLIMATE_HUMIDITY = 4;
const WATER_HEATER_TEMPERATURE = 1;
const LIGHT_TRANSITION = 32;
const COLOR_MODES = ["hs", "xy", "rgb", "rgbw", "rgbww"];
const PERCENT = { min: 0, max: 100, step: 1, unit: "%" };

/** Undefined when the entity has nothing a slider could show. */
export function sliderModel(
  entity: HassEntity,
  options: ModelOptions = {},
): SliderModel | undefined {
  if (entity.state === "unavailable" || entity.state === "unknown") return undefined;
  const control = options.control ?? controlsOf(domainOf(entity.entity_id))[0];
  const model = baseModel(entity, control, options);
  if (!model) return undefined;
  const min = options.min ?? model.min;
  const max = options.max ?? model.max;
  if (max <= min) return undefined;
  const result: SliderModel = { ...model, min, max, step: options.step ?? model.step };
  if (control === "brightness" && (min !== model.min || max !== model.max)) {
    result.range = { min: model.min, max: model.max };
  }
  if (options.read_only) delete result.write;
  return result;
}

function baseModel(
  entity: HassEntity,
  control: Control | undefined,
  options: ModelOptions,
): SliderModel | undefined {
  const a = entity.attributes;
  const domain = domainOf(entity.entity_id);
  const call = (service: string, data: Record<string, unknown>): ServiceCall => ({
    domain,
    service,
    data: { entity_id: entity.entity_id, ...data },
  });
  const settable = (
    model: Omit<SliderModel, "write">,
    can: boolean,
    write: (value: number) => ServiceCall,
  ): SliderModel => (can ? { ...model, write } : model);

  switch (domain) {
    case "light":
      return lightModel(entity, control, options, call);
    case "cover": {
      const tilt = control === "tilt";
      const value = num(tilt ? a.current_tilt_position : a.current_position);
      if (value === undefined) return undefined;
      return settable(
        { ...PERCENT, value },
        supports(entity, tilt ? COVER_SET_TILT_POSITION : COVER_SET_POSITION),
        (v) =>
          tilt
            ? call("set_cover_tilt_position", { tilt_position: v })
            : call("set_cover_position", { position: v }),
      );
    }
    case "valve": {
      const value = num(a.current_position);
      if (value === undefined) return undefined;
      return settable({ ...PERCENT, value }, supports(entity, VALVE_SET_POSITION), (v) =>
        call("set_valve_position", { position: v }),
      );
    }
    case "fan": {
      if (!supports(entity, FAN_SET_SPEED)) return undefined;
      const value = entity.state === "on" ? (num(a.percentage) ?? 0) : 0;
      return {
        ...PERCENT,
        step: num(a.percentage_step) || 1,
        decimals: 0,
        value,
        // Fans take whole percentages, while a step can be a fraction such as 33.33.
        write: (v) => call("set_percentage", { percentage: Math.round(v) }),
      };
    }
    case "media_player": {
      const level = num(a.volume_level);
      if (level === undefined) return undefined;
      return settable(
        { ...PERCENT, value: Math.round(level * 100) },
        supports(entity, MEDIA_VOLUME_SET),
        (v) => call("volume_set", { volume_level: v / 100 }),
      );
    }
    case "humidifier":
      return humidityModel(entity, true, call);
    case "climate":
      if (control === "humidity") {
        return humidityModel(entity, supports(entity, CLIMATE_HUMIDITY), call);
      }
      return temperatureModel(entity, control, options, call);
    case "water_heater":
      return temperatureModel(entity, control, options, call);
    case "number":
    case "input_number": {
      const value = num(entity.state);
      if (value === undefined) return undefined;
      return {
        value,
        min: num(a.min) ?? 0,
        max: num(a.max) ?? 100,
        step: num(a.step) || 1,
        unit: String(a.unit_of_measurement ?? ""),
        write: (v) => call("set_value", { value: v }),
      };
    }
    default: {
      const value = num(entity.state);
      if (value === undefined) return undefined;
      return { ...PERCENT, value, unit: String(a.unit_of_measurement ?? "") };
    }
  }
}

type Call = (service: string, data: Record<string, unknown>) => ServiceCall;

function lightModel(
  entity: HassEntity,
  control: Control | undefined,
  options: ModelOptions,
  call: Call,
): SliderModel | undefined {
  const a = entity.attributes;
  const modes = Array.isArray(a.supported_color_modes) ? (a.supported_color_modes as string[]) : [];
  const on = entity.state === "on";
  const transition =
    options.transition !== undefined && supports(entity, LIGHT_TRANSITION)
      ? { transition: options.transition }
      : {};
  const turnOn = (data: Record<string, unknown>) => call("turn_on", { ...data, ...transition });

  if (control === "color") {
    // Between its stops, every colour the light has; else its whites.
    const colors = modes.some((mode) => COLOR_MODES.includes(mode));
    const saturated = { ...options, saturation: options.saturation ?? 100 };
    return lightModel(entity, colors ? "hue" : "color_temp", saturated, call);
  }
  if (control === "color_temp") {
    if (!modes.includes("color_temp")) return undefined;
    const min = num(a.min_color_temp_kelvin) ?? 2000;
    const max = num(a.max_color_temp_kelvin) ?? 6500;
    const value = on ? num(a.color_temp_kelvin) : undefined;
    return {
      value: value ?? min,
      unset: value === undefined,
      min,
      max,
      step: 10,
      unit: "K",
      gradient: ["#ffa957", "#fff1e0", "#cfe0ff"],
      write: (v) => turnOn({ color_temp_kelvin: v }),
    };
  }
  if (control === "hue" || control === "saturation") {
    if (!modes.some((mode) => COLOR_MODES.includes(mode))) return undefined;
    const hs = Array.isArray(a.hs_color) ? a.hs_color : [];
    const hue = num(hs[0]) ?? 0;
    const saturation = num(hs[1]) ?? 100;
    return control === "hue"
      ? {
          value: Math.round(hue),
          unset: hs.length === 0,
          min: 0,
          max: 360,
          step: 1,
          unit: "°",
          gradient: [0, 60, 120, 180, 240, 300, 360].map((h) => `hsl(${h} 100% 50%)`),
          write: (v) => turnOn({ hs_color: [v, options.saturation ?? saturation] }),
        }
      : {
          ...PERCENT,
          value: Math.round(saturation),
          unset: hs.length === 0,
          gradient: ["#fff", `hsl(${hue} 100% 50%)`],
          write: (v) => turnOn({ hs_color: [hue, v] }),
        };
  }
  if (!modes.some((mode) => mode !== "onoff" && mode !== "unknown")) return undefined;
  return {
    ...PERCENT,
    value: on ? Math.round(((num(a.brightness) ?? 0) / 255) * 100) : 0,
    exact: on ? ((num(a.brightness) ?? 0) / 255) * 100 : 0,
    // `min: 1` keeps the slider from turning the light off.
    write: (v) => (v <= 0 ? call("turn_off", transition) : turnOn({ brightness_pct: v })),
  };
}

function humidityModel(entity: HassEntity, can: boolean, call: Call): SliderModel | undefined {
  const a = entity.attributes;
  const value = num(a.humidity);
  if (value === undefined) return undefined;
  const model: SliderModel = {
    ...PERCENT,
    value,
    min: num(a.min_humidity) ?? 0,
    max: num(a.max_humidity) ?? 100,
  };
  if (can) model.write = (v) => call("set_humidity", { humidity: v });
  return model;
}

function temperatureModel(
  entity: HassEntity,
  control: Control | undefined,
  options: ModelOptions,
  call: Call,
): SliderModel | undefined {
  const a = entity.attributes;
  const range = control === "target_temp_low" || control === "target_temp_high";
  const value = num(a[range ? control : "temperature"]);
  if (value === undefined) return undefined;
  let min = num(a.min_temp) ?? 7;
  let max = num(a.max_temp) ?? 35;
  const low = num(a.target_temp_low);
  const high = num(a.target_temp_high);
  // The two ends of a range cannot cross, and are always set together.
  if (control === "target_temp_low" && high !== undefined) max = Math.min(max, high);
  if (control === "target_temp_high" && low !== undefined) min = Math.max(min, low);
  const model: SliderModel = {
    value,
    min,
    max,
    step: num(a.target_temp_step) || 0.5,
    unit: options.temperatureUnit ?? "°",
  };
  const feature = range
    ? CLIMATE_TEMPERATURE_RANGE
    : domainOf(entity.entity_id) === "climate"
      ? CLIMATE_TEMPERATURE
      : WATER_HEATER_TEMPERATURE;
  if (supports(entity, feature)) {
    model.write = (v) =>
      call(
        "set_temperature",
        range ? { target_temp_low: low, target_temp_high: high, [control]: v } : { temperature: v },
      );
  }
  return model;
}

/** Where a value is along the track, from 0 to 1. */
export function fraction(model: SliderModel): number {
  const { value, stops, fromZero, gradient } = model;
  const { min, max } = model.range ?? model;
  const part = !stops
    ? (value - min) / (max - min)
    : gradient
      ? (value + 0.5) / stops.length
      : // A stop fills to the end of its own place, and one worth nothing fills nothing.
        fromZero && value < 1
        ? (value * 2) / stops.length
        : (value + 1) / stops.length;
  return Math.min(1, Math.max(0, part));
}

/** The nearest allowed value for a position from 0 to 1, without floating point noise. */
export function valueAt(model: SliderModel, position: number): number {
  const { min, max } = model.range ?? model;
  const part = Math.min(1, Math.max(0, position));
  if (model.stops) return Math.min(model.max, Math.floor(part * model.stops.length));
  const raw = min + part * (max - min);
  return snap(model, raw);
}

export function snap(model: SliderModel, raw: number): number {
  const steps = Math.round((raw - model.min) / model.step);
  const value = Number((model.min + steps * model.step).toFixed(6));
  return Math.min(model.max, Math.max(model.min, value));
}

// Home Assistant's own spacing (frontend 2026.11, `blankBeforeUnit`): none before a bare degree,
// one before a percent only in these languages, one before every other unit.
const SPACE_BEFORE_PERCENT = new Set(["cs", "de", "fi", "fr", "sk", "sv"]);
export function blankBeforeUnit(unit: string, language?: string): string {
  if (!unit || unit === "°") return "";
  if (unit === "%") return language && SPACE_BEFORE_PERCENT.has(language) ? " " : "";
  return " ";
}

export function formatValue(model: SliderModel, value: number, language?: string): string {
  if (model.label) return model.label(value, language);
  const decimals = model.decimals ?? Math.min(3, (String(model.step).split(".")[1] ?? "").length);
  const text = new Intl.NumberFormat(language, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(value);
  const unit = model.unit.trim();
  return text + blankBeforeUnit(unit, language) + unit;
}
