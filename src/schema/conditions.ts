import { z } from "zod";
import { entityFilterSchema, stateText, type EntityFilter } from "./filter";

// The conditions of Home Assistant's own `visibility`, plus `available`, `width` and `template`,
// checked here. And any condition in Home Assistant's automation format (`entity_id`,
// `value_template`, `for`, `sun`, `zone`...), as its visibility editor writes them: Home Assistant
// checks those itself (`subscribe_condition`), and says what is wrong with one.

/** A state, or an attribute's value: `true` and `12` mean what they say, as "true" and "12". */
type StateValue = string | number | boolean;
export { stateText };
const bound = z.union([z.number(), z.string()]);
// Left out, the entity is the component's own.
const entity = z.string().optional();

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** HH:MM or HH:MM:SS, as Home Assistant's time condition takes. */
export const isClockTime = (value: string): boolean => {
  const match = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/.exec(value);
  return (
    match !== null &&
    Number(match[1]) <= 23 &&
    Number(match[2]) <= 59 &&
    Number(match[3] ?? 0) <= 59
  );
};
const clockTime = z.string().refine(isClockTime, "must be a time such as 08:30");

export type Condition =
  | {
      condition: "state";
      entity?: string | undefined;
      attribute?: string | undefined;
      state?: StateValue | StateValue[] | undefined;
      state_not?: StateValue | StateValue[] | undefined;
    }
  | {
      condition: "numeric_state";
      entity?: string | undefined;
      attribute?: string | undefined;
      above?: number | string | undefined;
      below?: number | string | undefined;
    }
  | { condition: "available"; entity?: string | undefined }
  | { condition: "user"; users: string[] }
  | { condition: "screen"; media_query: string }
  | { condition: "width"; above?: number | undefined; below?: number | undefined }
  | { condition: "template"; template: string }
  | {
      condition: "count";
      filter: EntityFilter;
      above?: number | undefined;
      below?: number | undefined;
    }
  | {
      condition: "time";
      after?: string | undefined;
      before?: string | undefined;
      weekdays?: Weekday[] | undefined;
    }
  | {
      condition: "location";
      locations?: string[] | undefined;
      target?: { entity_id?: string | string[] | undefined } | undefined;
      match_mode?: "any_zone" | "active_zone" | undefined;
      away?: boolean | undefined;
    }
  | { condition: "and" | "or" | "not"; conditions: AnyCondition[] };

/** A condition in Home Assistant's automation format, checked by Home Assistant. */
export interface ServerCondition {
  condition: string;
  [key: string]: unknown;
}
export type AnyCondition = Condition | ServerCondition;

/** The kinds checked here. */
const LOCAL_KINDS = new Set([
  "state",
  "numeric_state",
  "available",
  "user",
  "screen",
  "width",
  "template",
  "count",
  "time",
  "location",
  "and",
  "or",
  "not",
]);
/** Keys only Home Assistant's automation format has. */
const SERVER_KEYS = ["entity_id", "value_template", "for", "match", "weekday", "alias", "enabled"];

/** A condition Home Assistant checks: a kind not checked here, or one in its automation format. */
export const isServer = (value: unknown): value is ServerCondition => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const kind = (value as { condition?: unknown }).condition;
  if (typeof kind !== "string" || kind === "") return false;
  if (kind === "and" || kind === "or" || kind === "not") return false;
  return !LOCAL_KINDS.has(kind) || SERVER_KEYS.some((key) => key in value);
};

export const localSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion("condition", [
    z
      .strictObject({
        condition: z.literal("state"),
        entity,
        attribute: z.string().optional(),
        state: stateText.optional(),
        state_not: stateText.optional(),
      })
      .refine(
        (c) => c.state !== undefined || c.state_not !== undefined,
        "needs state or state_not",
      ),
    z
      .strictObject({
        condition: z.literal("numeric_state"),
        entity,
        attribute: z.string().optional(),
        above: bound.optional(),
        below: bound.optional(),
      })
      .refine((c) => c.above !== undefined || c.below !== undefined, "needs above or below"),
    z.strictObject({ condition: z.literal("available"), entity }),
    z.strictObject({ condition: z.literal("user"), users: z.array(z.string()) }),
    z.strictObject({ condition: z.literal("screen"), media_query: z.string() }),
    z
      .strictObject({
        condition: z.literal("width"),
        above: z.number().min(0).optional(),
        below: z.number().min(0).optional(),
      })
      .refine((c) => c.above !== undefined || c.below !== undefined, "needs above or below"),
    z.strictObject({ condition: z.literal("template"), template: z.string() }),
    /** How many entities fit a filter; with neither bound, at least one. */
    z.strictObject({
      condition: z.literal("count"),
      filter: entityFilterSchema,
      above: z.number().min(0).optional(),
      below: z.number().min(1).optional(),
    }),
    z
      .strictObject({
        condition: z.literal("time"),
        after: clockTime.optional(),
        before: clockTime.optional(),
        weekdays: z.array(z.enum(WEEKDAYS)).optional(),
      })
      .refine(
        (c) => c.after !== undefined || c.before !== undefined || (c.weekdays?.length ?? 0) > 0,
        "needs after, before or weekdays",
      )
      .refine(
        (c) => c.after === undefined || c.after !== c.before,
        "after and before are the same",
      ),
    z
      .strictObject({
        condition: z.literal("location"),
        /** Where the person of the user viewing is: home, not_home or a zone's name. */
        locations: z.array(z.string()).optional(),
        /** Zones, by entity id. Home Assistant also takes devices, areas and labels; we don't yet. */
        target: z
          .strictObject({ entity_id: z.union([z.string(), z.array(z.string())]).optional() })
          .optional(),
        match_mode: z.enum(["any_zone", "active_zone"]).optional(),
        away: z.boolean().optional(),
      })
      .refine(
        (c) => c.locations === undefined || (c.target === undefined && c.match_mode === undefined),
        "locations cannot be combined with target or match_mode",
      )
      .refine(
        (c) => c.locations !== undefined || c.target !== undefined || c.away === true,
        "needs locations, a target or away",
      ),
    z.strictObject({
      condition: z.enum(["and", "or", "not"]),
      conditions: z.array(conditionSchema),
    }),
  ]),
);

export const conditionSchema: z.ZodType<AnyCondition> = z.lazy(() =>
  z.unknown().transform((value, context) => {
    if (isServer(value)) return value;
    const parsed = localSchema.safeParse(value);
    if (parsed.success) return parsed.data;
    for (const issue of parsed.error.issues)
      context.addIssue({ code: "custom", message: issue.message, path: issue.path });
    return z.NEVER;
  }),
);

/** All of these must hold. */
export const conditionsSchema = z.array(conditionSchema);

/** The kinds Home Assistant's own card `visibility` does not know: it takes them as unmet. */
const OURS_ONLY = new Set(["available", "width", "template", "count"]);

/**
 * The kinds in conditions that only this library checks, nested ones too. On a dashboard card's
 * own `visibility`, which Home Assistant checks, they would hide the card for good.
 */
export function oursOnly(conditions: unknown): string[] {
  const found = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (typeof value !== "object" || value === null) return;
    const { condition, conditions: inner } = value as { condition?: unknown; conditions?: unknown };
    if (typeof condition === "string" && OURS_ONLY.has(condition)) found.add(condition);
    visit(inner);
  };
  visit(conditions);
  return [...found];
}
