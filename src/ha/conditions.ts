import type { Condition } from "../schema/conditions";
import { availability, type Hass } from "./types";

export interface ConditionContext {
  hass: Hass;
  entity?: string | undefined;
  /** The rendered template, or undefined while it is not known yet. */
  template(template: string): unknown;
  screen(query: string): boolean;
}

const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

function valueOf({ hass }: ConditionContext, entity: string, attribute?: string): unknown {
  const stateObj = hass.states[entity];
  return attribute === undefined ? stateObj?.state : stateObj?.attributes[attribute];
}

/** As in Home Assistant, a value that is an entity's id stands for that entity's state. */
function resolved(hass: Hass, value: string): string {
  return ENTITY_ID.test(value) ? (hass.states[value]?.state ?? value) : value;
}

function number(value: unknown): number {
  return typeof value === "string" && value.trim() === "" ? NaN : Number(value ?? NaN);
}

export const truthy = (value: unknown): boolean =>
  typeof value === "string"
    ? ["true", "on", "yes", "1"].includes(value.trim().toLowerCase())
    : value === true || (typeof value === "number" && value !== 0);

export function holds(condition: Condition, context: ConditionContext): boolean {
  const { hass } = context;
  switch (condition.condition) {
    case "and":
      return condition.conditions.every((c) => holds(c, context));
    case "or":
      return (
        condition.conditions.length === 0 || condition.conditions.some((c) => holds(c, context))
      );
    case "not":
      return !condition.conditions.some((c) => holds(c, context));
    case "user":
      return hass.user !== undefined && condition.users.includes(hass.user.id);
    case "screen":
      return context.screen(condition.media_query);
    case "template":
      return truthy(context.template(condition.template));
    case "available": {
      const entity = condition.entity ?? context.entity;
      return entity !== undefined && availability(hass, entity) === "ok";
    }
    case "state": {
      const entity = condition.entity ?? context.entity;
      if (!entity) return false;
      const raw = valueOf(context, entity, condition.attribute);
      const value = raw == null ? (condition.attribute ? "" : "unavailable") : String(raw);
      const isOneOf = (list: string | string[]) =>
        [list].flat().some((item) => value === resolved(hass, item));
      if (condition.state !== undefined && !isOneOf(condition.state)) return false;
      return condition.state_not === undefined || !isOneOf(condition.state_not);
    }
    case "numeric_state": {
      const entity = condition.entity ?? context.entity;
      if (!entity) return false;
      const value = number(valueOf(context, entity, condition.attribute));
      if (!Number.isFinite(value)) return false;
      const bound = (limit: number | string) =>
        number(typeof limit === "string" ? resolved(hass, limit) : limit);
      const { above, below } = condition;
      return (
        (above === undefined || value > bound(above)) &&
        (below === undefined || value < bound(below))
      );
    }
  }
}

/** Every template and screen query a condition needs. */
export function needs(conditions: Condition[]): { templates: string[]; screens: string[] } {
  const found = { templates: [] as string[], screens: [] as string[] };
  const visit = (condition: Condition): void => {
    if ("conditions" in condition) condition.conditions.forEach(visit);
    else if (condition.condition === "template") found.templates.push(condition.template);
    else if (condition.condition === "screen") found.screens.push(condition.media_query);
  };
  conditions.forEach(visit);
  return found;
}
