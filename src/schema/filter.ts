import { z } from "zod";

// Which entities of the house: what a repeat goes through, and what is counted.

const stateValue = z.union([z.string(), z.number(), z.boolean()]);
export const stateText = z.union([stateValue, z.array(stateValue)]);
/** What a state is compared with: YAML 1.1 reads `on` and `off` as true and false. */
export const asState = (value: unknown): string =>
  value === true ? "on" : value === false ? "off" : String(value);
/** An entity's id. */
export const entityId = z
  .string()
  .regex(/^[a-z0-9_]+\.[a-z0-9_]+$/, "must be an entity id such as light.kitchen");
export const oneOrMore = z.union([z.string(), z.array(z.string()).min(1)]);

/** Home Assistant's `entity_category`. */
export const CATEGORIES = ["config", "diagnostic"] as const;
const category = z.enum(CATEGORIES);
const oneOrMoreCategories = z.union([category, z.array(category).min(1)]);

const numberRange = z
  .strictObject({ above: z.number().optional(), below: z.number().optional() })
  .refine(({ above, below }) => above !== undefined || below !== undefined, {
    message: "needs above or below",
  });

/** Whether a filter's key only takes entities away. */
export const leavesOut = (key: string): boolean => key.startsWith("exclude");

/** Which entities: those that fit every key given, each with one value or several to choose from. */
export const entityFilterSchema = z
  .strictObject({
    domain: oneOrMore.optional(),
    device_class: oneOrMore.optional(),
    /** An area's, floor's or label's id. An entity without an area is in its device's. */
    area: oneOrMore.optional(),
    floor: oneOrMore.optional(),
    label: oneOrMore.optional(),
    /** A part of its name, or with `*` for any text, all of it; capitals make no difference. */
    name: oneOrMore.optional(),
    state: stateText.optional(),
    /** The state is a number above or below this. */
    above: z.number().optional(),
    below: z.number().optional(),
    /** What some of its attributes are, or the range a number is in. */
    attributes: z.record(z.string(), z.union([stateText, numberRange])).optional(),
    /** Entities left out although they fit. */
    exclude: z.union([entityId, z.array(entityId).min(1)]).optional(),
    /** Nor those in one of these states, such as `unavailable`. */
    exclude_state: stateText.optional(),
    /** Nor those in these areas, or with these labels. */
    exclude_area: oneOrMore.optional(),
    exclude_label: oneOrMore.optional(),
    /** Nor those that Home Assistant files as a device's settings (`config`) or as `diagnostic`. */
    exclude_category: oneOrMoreCategories.optional(),
  })
  .refine(
    (filter) =>
      Object.entries(filter).some(([key, value]) => !leavesOut(key) && value !== undefined),
    { message: "needs something to fit, such as a domain, an area or a state" },
  );

export type EntityFilter = z.infer<typeof entityFilterSchema>;
