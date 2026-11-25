import { z } from "zod";

// The conditions of Home Assistant's own `visibility`, plus `available` and `template`.

const text = z.union([z.string(), z.array(z.string())]);
const bound = z.union([z.number(), z.string()]);
// Left out, the entity is the component's own.
const entity = z.string().optional();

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
  | { condition: "template"; template: string }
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
    z.strictObject({ condition: z.literal("template"), template: z.string() }),
    z.strictObject({
      condition: z.enum(["and", "or", "not"]),
      conditions: z.array(conditionSchema),
    }),
  ]),
);

/** All of these must hold. */
export const conditionsSchema = z.array(conditionSchema);
