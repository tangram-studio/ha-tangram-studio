import { z } from "zod";
import { THEME_VARIABLES, minVersion } from "../tangram/themes";
import {
  COMPONENT_LEVEL,
  SECTION_CARDS,
  actionSchema,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
  commandsOptionsSchema,
  styleSchema,
  whenSchema,
  textLineSchema,
  themeNames,
  type ComponentType,
} from "./components";
import { conditionsSchema } from "./conditions";

// The format of a tangram file. `render` is checked after parameters and slots are filled in,
// against the component schema, so here it is any mapping.

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, "must be lower case letters, digits and _");
const common = {
  /** What its form calls it, in place of its key in words. */
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  required: z.boolean().optional(),
  /** The title of a closed group of its form that it stands in, after the rest. */
  group: z.string().min(1).optional(),
};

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
  z.strictObject({ type: z.literal("area"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("icon"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("color"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("template"), default: z.string().optional(), ...common }),
  z.strictObject({ type: z.literal("action"), default: actionSchema.optional(), ...common }),
  // A whole block of options. Given options are laid over the default one by one, so every level
  // can set some and leave the rest to the level below.
  z.strictObject({
    type: z.literal("style"),
    // Any key a style takes: the typed ones and every other theme variable.
    options: z
      .array(
        z
          .string()
          .refine((key) => !key.includes("-") && THEME_VARIABLES.has(key.replaceAll("_", "-")), {
            message: "is not a style key; the Theming page lists them",
          }),
      )
      .min(1)
      .optional(),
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
    type: z.literal("text_line"),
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
  name?: string | undefined;
  description?: string | undefined;
  group?: string | undefined;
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

/** The part a tangram's `render` draws: itself, or the one in its `$find`. */
export const rootPart = (render: Record<string, unknown>): Record<string, unknown> =>
  "$find" in render && typeof render.render === "object" && render.render !== null
    ? (render.render as Record<string, unknown>)
    : render;

/** Parameters, or the fields of a list's items, as their form has them: those in no group first. */
export function inGroups(
  params: Record<string, Param>,
): { title: string | undefined; names: string[] }[] {
  const groups = new Map<string | undefined, string[]>([[undefined, []]]);
  for (const [name, { group }] of Object.entries(params))
    groups.set(group, [...(groups.get(group) ?? []), name]);
  return [...groups].map(([title, names]) => ({ title, names }));
}

/**
 * Whether a `$if` draws its part: while what it asks for is given (a list: has items; a boolean: is
 * on), or, with `is`, while it is that, or one of those.
 */
export function isMet(value: unknown, is?: unknown): boolean {
  if (is !== undefined) return ([is].flat() as unknown[]).includes(value);
  return value != null && value !== false && !(Array.isArray(value) && value.length === 0);
}

/** Whether a list's items are a few fields, rather than one value each. */
export const hasFields = (of: ListParam["of"]): of is Record<string, Param> =>
  typeof (of as { type?: unknown }).type !== "string";

/**
 * An item as its fields: a plain value is the one that every item needs, so `light.a` is
 * `{ entity: light.a }` where only `entity` is required. As it is where that is not clear.
 */
export function asFields(fields: Record<string, Param>, item: unknown): unknown {
  if (item === null || item === undefined || typeof item === "object") return item;
  const names = Object.keys(fields);
  const required = names.filter((name) => fields[name]!.required);
  const [only, ...others] = required.length ? required : names;
  return only !== undefined && !others.length ? { [only]: item } : item;
}

/** What a slot can take: a type of component, or `card`, anything that can stand in a section. */
export const slotKindSchema = z.enum([
  ...(Object.keys(COMPONENT_LEVEL) as ComponentType[]),
  "card",
]);
export type SlotKind = z.infer<typeof slotKindSchema>;
/** One kind, or a list of them, any of which the slot takes. */
export type SlotAccepts = SlotKind | readonly SlotKind[];

export const slotSchema = z.strictObject({
  accepts: z.union([slotKindSchema, z.array(slotKindSchema).min(1)]),
  max: z.number().int().positive().optional(),
  required: z.boolean().optional(),
  description: z.string().optional(),
});

/** The types of component a slot takes, `card` spelled out. */
export function acceptedTypes(accepts: unknown): ComponentType[] {
  const kinds: unknown[] = Array.isArray(accepts) ? accepts : [accepts];
  const types = kinds.flatMap((kind) =>
    kind === "card"
      ? SECTION_CARDS
      : typeof kind === "string" && Object.hasOwn(COMPONENT_LEVEL, kind)
        ? [kind as ComponentType]
        : [],
  );
  return [...new Set(types)];
}

const NAMED: ReadonlySet<string> = new Set(["divider", "spacer", "ha_card"]);

/**
 * The type an item that names none is taken to be: the one type the slot takes, if just one.
 * Dividers and spacers, which are nothing but their type, do not count, nor do other cards, which
 * always say theirs.
 */
export function impliedType(accepts: unknown): ComponentType | undefined {
  const all = acceptedTypes(accepts);
  const types = all.length > 1 ? all.filter((t) => !NAMED.has(t)) : all;
  return types.length === 1 ? types[0] : undefined;
}

/** What a slot takes, in words: "row", "row or divider". */
export function acceptsInWords(accepts: unknown): string {
  const kinds = (Array.isArray(accepts) ? accepts : [accepts]).map(String);
  return kinds.length > 1 ? `${kinds.slice(0, -1).join(", ")} or ${kinds.at(-1)}` : kinds[0]!;
}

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
    /**
     * The area it is in. With one in any state, the variant is a house of its own: only its made-up
     * entities, areas and floors are there.
     */
    area: id.optional(),
    /** The floor that area is on. */
    floor: id.optional(),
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
  /** The tangram this one builds on. Laid over it before anything reads it (`tangram/extend.ts`). */
  extends: id.optional(),
  /** What it draws says this already (`tangram/level.ts`); one that says otherwise is an error. */
  level: z.enum(["part", "card", "section"]).optional(),
  description: z.string().optional(),
  params: z.record(id, paramSchema).optional(),
  slots: z.record(id, slotSchema).optional(),
  render: z.looseObject({ type: z.string().optional() }).superRefine((render, context) => {
    // A part, or one drawn for the item of a list that is found.
    if (render.type === undefined && !("$find" in render))
      context.addIssue({
        code: "custom",
        path: ["type"],
        message: "Invalid input: expected string, received undefined",
      });
  }),
  /** The variant that its tile shows wherever one is picked; the first, or its first use, unless set. */
  thumbnail: z.string().optional(),
  picker: z.boolean().optional(),
  /** Where the Studio lists it, in place of what it finds by itself (`studio/category.ts`). */
  category: z.string().min(1).optional(),
  /** The oldest Tangram Studio that can use it (`tooNew` in version.ts), for one that is shared. */
  min_version: minVersion.optional(),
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
  /** On a canvas or over a picture, which check it. */
  place: z.unknown().optional(),
  // How it looks here: laid over the tangram's own, key by key for a style.
  theme: themeNames.optional(),
  style: styleSchema.optional(),
  // How it changes here: after the tangram's own `when` on its outer part, so these win.
  hidden: z.boolean().optional(),
  when: whenSchema.optional(),
});

export type Definition = z.infer<typeof definitionSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type Instance = z.infer<typeof instanceSchema>;
