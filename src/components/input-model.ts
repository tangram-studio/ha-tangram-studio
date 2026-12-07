// A row's box for typing a value (`input`), as Home Assistant's entities card gives `input_text`,
// `text`, `input_number` and `number` entities rows of their own (its frontend, 2026.11), and its
// Press button for `button` and `input_button`. The attributes read are the entities' own (core:
// `input_text`, `text`, `input_number`, `number`).
import type { HassEntity } from "../ha/types";

export interface InputSpec {
  kind: "text" | "number";
  /** Text: the shortest and longest it may be. Number: the lowest and highest. */
  min?: number;
  max?: number;
  step?: number;
  pattern?: string;
  password: boolean;
  unit?: string;
}

const num = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

/**
 * The box an entity takes, or none: text for `input_text` and `text`, a number for `input_number`
 * and `number` in box mode. In slider mode the row shows the value, as before.
 */
export function inputOf(entity: HassEntity | undefined): InputSpec | undefined {
  if (!entity) return undefined;
  const domain = entity.entity_id.split(".")[0];
  const a = entity.attributes;
  const pattern = typeof a.pattern === "string" && a.pattern ? a.pattern : undefined;
  if (domain === "input_text" || domain === "text") {
    return {
      kind: "text",
      min: num(a.min),
      max: num(a.max),
      ...(pattern && { pattern }),
      password: a.mode === "password",
    };
  }
  if ((domain === "input_number" || domain === "number") && a.mode === "box") {
    const unit = a.unit_of_measurement;
    return {
      kind: "number",
      min: num(a.min),
      max: num(a.max),
      step: num(a.step),
      password: false,
      ...(typeof unit === "string" && unit && { unit }),
    };
  }
  return undefined;
}

/** What is wrong with the text typed, or nothing. */
export function inputProblem(spec: InputSpec, text: string): string | undefined {
  if (spec.kind === "number") {
    const value = Number(text.trim());
    if (!text.trim() || !Number.isFinite(value)) return "must be a number";
    if (spec.min !== undefined && value < spec.min) return `must be at least ${spec.min}`;
    if (spec.max !== undefined && value > spec.max) return `must be at most ${spec.max}`;
    return undefined;
  }
  if (spec.min !== undefined && text.length < spec.min)
    return `must be at least ${spec.min} characters`;
  if (spec.max !== undefined && text.length > spec.max)
    return `must be at most ${spec.max} characters`;
  if (spec.pattern !== undefined) {
    let matches = true;
    try {
      // Home Assistant checks it from the start of the value, as Python's `re.match`
      // (core, `input_text/entity.py` and `text/services.py`).
      matches = new RegExp(`^(?:${spec.pattern})`).test(text);
    } catch {
      // A pattern the browser cannot read is left to Home Assistant to check.
    }
    if (!matches) return "does not match the pattern it must follow";
  }
  return undefined;
}

/** The action that sets the value: `set_value` of the entity's own domain. */
export function setValueCall(
  entityId: string,
  spec: InputSpec,
  text: string,
): { domain: string; service: string; data: Record<string, unknown> } {
  return {
    domain: entityId.split(".")[0]!,
    service: "set_value",
    data: { entity_id: entityId, value: spec.kind === "number" ? Number(text.trim()) : text },
  };
}

/**
 * The action a Press button sends, for a `button` or `input_button` entity, as Home Assistant's
 * entities card (`hui-button-entity-row`, `hui-input-button-entity-row`); otherwise none.
 */
export function pressCall(
  entityId: string | undefined,
): { domain: string; service: string; data: Record<string, unknown> } | undefined {
  const domain = entityId?.split(".")[0];
  return domain === "button" || domain === "input_button"
    ? { domain, service: "press", data: { entity_id: entityId } }
    : undefined;
}
