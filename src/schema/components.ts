import { z } from "zod";

// The configuration of every component. One definition gives validation, types and JSON Schema.
// Objects are strict everywhere: an unknown key is an error, never silently ignored.

const entityId = z
  .string()
  .regex(/^[a-z0-9_]+\.[a-z0-9_]+$/, "must be an entity id such as light.kitchen");
const iconName = z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/i, "must be an icon such as mdi:lamp");

// Passed to Home Assistant as it is; it owns the rest of the action format.
export const actionSchema = z.looseObject({ action: z.string() });

const actions = {
  tap_action: actionSchema.optional(),
  hold_action: actionSchema.optional(),
  double_tap_action: actionSchema.optional(),
};

export const textItemSchema = z.union([
  z.enum(["name", "state", "last_changed", "last_updated"]),
  z.strictObject({ attribute: z.string() }),
  z.strictObject({ text: z.string() }),
  z.strictObject({ template: z.string() }),
]);

export const textLineSchema = z.union([textItemSchema, z.array(textItemSchema)]);

const iconFields = {
  entity: entityId.optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  picture: z.boolean().optional(),
};

const textFields = {
  entity: entityId.optional(),
  name: z.string().optional(),
  title: textLineSchema.optional(),
  subtitle: textLineSchema.optional(),
};

const sliderFields = {
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  activation: z.enum(["hold", "tap"]).optional(),
  read_only: z.boolean().optional(),
};

export const iconSchema = z.strictObject({ type: z.literal("icon"), ...iconFields, ...actions });

export const textSchema = z.strictObject({ type: z.literal("text"), ...textFields });

export const sliderSchema = z.strictObject({
  type: z.literal("slider"),
  entity: entityId,
  ...sliderFields,
});

export const subButtonSchema = z.strictObject({
  type: z.literal("sub_button"),
  ...iconFields,
  name: z.string().optional(),
  content: textLineSchema.optional(),
  show_icon: z.boolean().optional(),
  ...actions,
});

// Written inside a button, a sub-button does not need to repeat its type.
const nestedSubButton = subButtonSchema.extend({
  type: z.literal("sub_button").default("sub_button"),
});

const pixels = z.number().min(0);

// Design options that need no CSS. Each one sets the --tangram-* variable of the same name.
export const styleSchema = z.strictObject({
  border_radius: pixels.optional(),
  border_width: pixels.optional(),
  border_color: z.string().optional(),
  background: z.string().optional(),
  padding: pixels.optional(),
  icon_size: pixels.optional(),
  icon_radius: pixels.optional(),
  title_size: pixels.optional(),
  subtitle_size: pixels.optional(),
  sub_button_radius: pixels.optional(),
});

export const buttonSchema = z
  .strictObject({
    type: z.literal("button"),
    entity: entityId.optional(),
    name: z.string().optional(),
    icon: iconName.optional(),
    color: z.string().optional(),
    picture: z.boolean().optional(),
    show_icon: z.boolean().optional(),
    title: textLineSchema.optional(),
    subtitle: z.union([textLineSchema, z.literal(false)]).optional(),
    layout: z.enum(["horizontal", "vertical"]).optional(),
    slider: z.strictObject({ enabled: z.boolean().optional(), ...sliderFields }).optional(),
    sub_buttons: z.array(nestedSubButton).optional(),
    style: styleSchema.optional(),
    bottom_sub_buttons: z.array(nestedSubButton).optional(),
    ...actions,
  })
  .superRefine((config, ctx) => {
    const slides = config.slider !== undefined && config.slider.enabled !== false;
    if (!slides) return;
    if (!config.entity) {
      ctx.addIssue({ code: "custom", path: ["slider"], message: "a slider needs an entity" });
    }
    if (config.slider?.read_only) return;
    // Reject actions that a press could never reach, rather than silently ignoring them.
    const taken =
      config.slider?.activation === "tap"
        ? (["tap_action", "hold_action", "double_tap_action"] as const)
        : (["hold_action"] as const);
    for (const key of taken) {
      if (!config[key] || config[key].action === "none") continue;
      ctx.addIssue({ code: "custom", path: [key], message: "the slider already uses this press" });
    }
  });

export const componentSchema = z.discriminatedUnion("type", [
  iconSchema,
  textSchema,
  sliderSchema,
  subButtonSchema,
  buttonSchema,
]);

export type Action = z.infer<typeof actionSchema>;
export type TextItem = z.infer<typeof textItemSchema>;
export type TextLine = z.infer<typeof textLineSchema>;
export type IconConfig = z.infer<typeof iconSchema>;
export type TextConfig = z.infer<typeof textSchema>;
export type SliderConfig = z.infer<typeof sliderSchema>;
export type SubButtonConfig = z.infer<typeof subButtonSchema>;
export type ButtonConfig = z.infer<typeof buttonSchema>;
export type StyleConfig = z.infer<typeof styleSchema>;
export type ComponentConfig = z.infer<typeof componentSchema>;
export type ComponentType = ComponentConfig["type"];

export type Level = "primitive" | "card" | "section" | "dashboard";
export const LEVELS: readonly Level[] = ["primitive", "card", "section", "dashboard"];

export const COMPONENT_LEVEL: Record<ComponentType, Level> = {
  icon: "primitive",
  text: "primitive",
  slider: "primitive",
  sub_button: "primitive",
  button: "card",
};

/** One readable line per problem, each naming the path it is about. */
export function issues(error: z.ZodError, at = ""): string[] {
  return error.issues.map((issue) => {
    const path = [at, ...issue.path.map(String)].filter(Boolean).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}
