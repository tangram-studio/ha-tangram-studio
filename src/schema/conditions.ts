import { z } from "zod";

// The conditions of Home Assistant's own `visibility`, plus `available` and `template`.

const text = z.union([z.string(), z.array(z.string())]);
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
      state?: string | string[] | undefined;
      state_not?: string | string[] | undefined;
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
  | { condition: "and" | "or" | "not"; conditions: Condition[] };

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.discriminatedUnion("condition", [
    z
      .strictObject({
        condition: z.literal("state"),
        entity,
        attribute: z.string().optional(),
        state: text.optional(),
        state_not: text.optional(),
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

/** All of these must hold. */
export const conditionsSchema = z.array(conditionSchema);
