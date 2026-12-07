import { z } from "zod";
import {
  actionSchema,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
  commandsOptionsSchema,
  styleSchema,
  textLineSchema,
} from "./components";
import { conditionsSchema } from "./conditions";

// The format of a tangram file. `render` is checked after parameters and slots are filled in,
// against the component schema, so here it is any mapping.

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, "must be lower case letters, digits and _");
const common = { description: z.string().optional(), required: z.boolean().optional() };

const PARAMS = [
  z.strictObject({ type: z.literal("string"), default: z.string().optional(), ...common }),
  z.strictObject({
    type: z.literal("number"),
    min: z.number().optional(),
    max: z.number().optional(),
    default: z.number().optional(),
    ...common,
  }),
  z.strictObject({ type: z.literal("boolean"), default: z.boolean().optional(), ...common }),
  z.strictObject({
    type: z.literal("entity"),
    domain: z.union([z.string(), z.array(z.string())]).optional(),
    default: z.string().optional(),
    ...common,
  }),
  z.strictObject({ type: z.literal("icon"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("color"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("template"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("action"), default: actionSchema.optional(), ...common }),
  // A whole block of options. Given options are laid over the default one by one, so every level
  // can set some and leave the rest to the level below.
  z.strictObject({
    type: z.literal("style"),
    options: z.array(styleSchema.keyof()).min(1).optional(),
    default: styleSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("slider"),
    options: z.array(sliderOptionsSchema.keyof()).min(1).optional(),
    default: sliderOptionsSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("menu"),
    options: z.array(menuOptionsSchema.keyof()).min(1).optional(),
    default: menuOptionsSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("stepper"),
    options: z.array(stepperOptionsSchema.keyof()).min(1).optional(),
    default: stepperOptionsSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("commands"),
    options: z.array(commandsOptionsSchema.keyof()).min(1).optional(),
    default: commandsOptionsSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("line"),
    default: z.union([textLineSchema, z.literal(false)]).optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("conditions"),
    default: conditionsSchema.optional(),
    ...common,
  }),
  z.strictObject({
    type: z.literal("enum"),
    options: z.array(z.string()).min(1),
    default: z.string().optional(),
    ...common,
  }),
] as const;

/** A parameter that holds one value. */
export type ValueParam = z.infer<(typeof PARAMS)[number]>;

/**
 * A list of values, each one parameter (`of: { type: entity }`) or a few fields
 * (`of: { switch: { type: entity }, name: { type: string } }`). A tangram repeats a part for each
 * item with `$each`.
 */
export interface ListParam {
  type: "list";
  of: Param | Record<string, Param>;
  min?: number | undefined;
  max?: number | undefined;
  default?: unknown[] | undefined;
  description?: string | undefined;
  required?: boolean | undefined;
}
export type Param = ValueParam | ListParam;

const listParamSchema = z.strictObject({
  type: z.literal("list"),
  of: z.lazy((): z.ZodType<Param | Record<string, Param>> =>
    z.union([
      paramSchema,
      z.record(id, paramSchema).refine((of) => !("type" in of), "a field cannot be called type"),
    ]),
  ),
  min: z.number().int().min(0).optional(),
  max: z.number().int().positive().optional(),
  default: z.array(z.unknown()).optional(),
  ...common,
});

export const paramSchema: z.ZodType<Param> = z.discriminatedUnion("type", [
  ...PARAMS,
  listParamSchema,
]);

/** Every type of parameter, in the order the Studio offers them. */
export const PARAM_TYPE_NAMES: readonly Param["type"][] = [
  ...PARAMS.map((option) => option.shape.type.value),
  "list",
];

/** Whether a list's items are a few fields, rather than one value each. */
export const hasFields = (of: ListParam["of"]): of is Record<string, Param> =>
  typeof (of as { type?: unknown }).type !== "string";

export const slotSchema = z.strictObject({
  accepts: z.enum([
    "icon",
    "text",
    "slider",
    "sub_button",
    "button",
    "stepper",
    "row",
    "badge",
    "list",
    "ha_card",
    // Anything that can stand in a section.
    "card",
  ]),
  max: z.number().int().positive().optional(),
  required: z.boolean().optional(),
  description: z.string().optional(),
});

// A made-up entity state for the Studio: a preset by name, or what differs from the real one.
export const mockSchema = z.union([
  z.enum(["unavailable", "unknown", "missing", "long_name", "long_value"]),
  z.strictObject({
    state: z.string().optional(),
    attributes: z.record(z.string(), z.unknown()).optional(),
    missing: z.boolean().optional(),
    /** When it last changed: a time, or how long ago (`90s`, `15m`, `2h`, `3d`). */
    last_changed: z
      .string()
      .refine(
        (value) => /^\d+\s*[smhd]$/.test(value.trim()) || !Number.isNaN(Date.parse(value)),
        "a time, or how long ago such as 15m, 2h or 3d",
      )
      .optional(),
  }),
]);

// A named way to show the tangram in the Studio. Dashboards ignore it.
export const variantSchema = z.strictObject({
  description: z.string().optional(),
  params: z.record(z.string(), z.unknown()).optional(),
  slots: z.record(z.string(), z.array(z.unknown())).optional(),
  states: z
    .record(z.string().regex(/^[a-z_]+\.[a-z0-9_]+$/, "must be an entity id"), mockSchema)
    .optional(),
});

export const definitionSchema = z.strictObject({
  tangram: id,
  level: z.enum(["primitive", "card", "section"]),
  description: z.string().optional(),
  params: z.record(id, paramSchema).optional(),
  slots: z.record(id, slotSchema).optional(),
  render: z.looseObject({ type: z.string() }),
  variants: z.record(z.string().min(1), variantSchema).optional(),
});

export const instanceSchema = z.strictObject({
  type: z.string(),
  tangram: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
  slots: z.record(z.string(), z.array(z.unknown())).optional(),
  // About this one place, not about the tangram: when it shows here and how wide it is.
  visibility: conditionsSchema.optional(),
  grid_options: z.looseObject({}).optional(),
  theme: z.string().optional(),
});

export type Definition = z.infer<typeof definitionSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type Instance = z.infer<typeof instanceSchema>;
