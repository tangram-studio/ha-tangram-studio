import { domainOf, type HassEntity } from "../ha/types";

export interface SliderOptions {
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  read_only?: boolean | undefined;
}

export interface SliderModel {
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  /** How to apply a value, or undefined when the entity cannot be set. */
  write?: (value: number) => { domain: string; service: string; data: Record<string, unknown> };
}

const num = (value: unknown): number | undefined => {
  const n =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const supports = (entity: HassEntity, feature: number): boolean =>
  ((num(entity.attributes.supported_features) ?? 0) & feature) !== 0;

const COVER_SET_POSITION = 4;
const FAN_SET_SPEED = 1;
const MEDIA_VOLUME_SET = 4;

/** Undefined when the entity has nothing a slider could show. */
export function sliderModel(
  entity: HassEntity,
  options: SliderOptions = {},
): SliderModel | undefined {
  const model = baseModel(entity);
  if (!model) return undefined;
  const min = options.min ?? model.min;
  const max = options.max ?? model.max;
  if (max <= min) return undefined;
  const result = { ...model, min, max, step: options.step ?? model.step };
  if (options.read_only) delete result.write;
  return result;
}

function baseModel(entity: HassEntity): SliderModel | undefined {
  if (entity.state === "unavailable" || entity.state === "unknown") return undefined;
  const a = entity.attributes;
  const domain = domainOf(entity.entity_id);
  const percent = { min: 0, max: 100, step: 1, unit: "%" };
  const call = (service: string, data: (v: number) => Record<string, unknown>) => (v: number) => ({
    domain,
    service,
    data: { entity_id: entity.entity_id, ...data(v) },
  });

  switch (domain) {
    case "light": {
      const modes = a.supported_color_modes;
      const dimmable = Array.isArray(modes) && modes.some((m) => m !== "onoff" && m !== "unknown");
      if (!dimmable) return undefined;
      const value = entity.state === "on" ? Math.round(((num(a.brightness) ?? 0) / 255) * 100) : 0;
      return {
        ...percent,
        value,
        write: (v) =>
          v <= 0
            ? call("turn_off", () => ({}))(v)
            : call("turn_on", () => ({ brightness_pct: v }))(v),
      };
    }
    case "cover": {
      const value = num(a.current_position);
      if (value === undefined) return undefined;
      const model: SliderModel = { ...percent, value };
      if (supports(entity, COVER_SET_POSITION)) {
        model.write = call("set_cover_position", (position) => ({ position }));
      }
      return model;
    }
    case "fan": {
      if (!supports(entity, FAN_SET_SPEED)) return undefined;
      const value = entity.state === "on" ? (num(a.percentage) ?? 0) : 0;
      return {
        ...percent,
        step: num(a.percentage_step) ?? 1,
        value,
        write: call("set_percentage", (percentage) => ({ percentage })),
      };
    }
    case "media_player": {
      const level = num(a.volume_level);
      if (level === undefined) return undefined;
      const model: SliderModel = { ...percent, value: Math.round(level * 100) };
      if (supports(entity, MEDIA_VOLUME_SET)) {
        model.write = call("volume_set", (v) => ({ volume_level: v / 100 }));
      }
      return model;
    }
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
        write: call("set_value", (v) => ({ value: v })),
      };
    }
    default: {
      const value = num(entity.state);
      if (value === undefined) return undefined;
      return { value, min: 0, max: 100, step: 1, unit: String(a.unit_of_measurement ?? "") };
    }
  }
}

export const fraction = ({ value, min, max }: SliderModel): number =>
  Math.min(1, Math.max(0, (value - min) / (max - min)));

/** The nearest allowed value for a position from 0 to 1, without floating point noise. */
export function valueAt(model: SliderModel, position: number): number {
  const raw = model.min + Math.min(1, Math.max(0, position)) * (model.max - model.min);
  return snap(model, raw);
}

export function snap(model: SliderModel, raw: number): number {
  const steps = Math.round((raw - model.min) / model.step);
  const value = Number((model.min + steps * model.step).toFixed(6));
  return Math.min(model.max, Math.max(model.min, value));
}
