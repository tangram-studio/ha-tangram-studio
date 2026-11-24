import { z } from "zod";
import { ALL_CONTROLS, controlsOf } from "./controls";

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
  control: z.enum(ALL_CONTROLS).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  /** hold: press, wait, drag. swipe: drag at once. tap: any press sets the value. */
  activation: z.enum(["hold", "swipe", "tap"]).optional(),
  hold_time: z.number().min(50).max(2000).optional(),
  direction: z.enum(["right", "left", "up", "down"]).optional(),
  invert: z.boolean().optional(),
  /** Drag from the current value instead of jumping to the finger. */
  relative: z.boolean().optional(),
  /** Send values while dragging, not only on release. */
  live: z.boolean().optional(),
  show_value: z.enum(["dragging", "always", "never"]).optional(),
  transition: z.number().min(0).optional(),
  haptic: z.boolean().optional(),
  read_only: z.boolean().optional(),
};
export const sliderOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  ...sliderFields,
});

type Issues = Pick<z.core.$RefinementCtx, "addIssue">;

function checkSlider(
  entity: string | undefined,
  slider: z.infer<typeof sliderOptionsSchema>,
  ctx: Issues,
  path: string[],
): void {
  const domain = entity?.split(".")[0] ?? "";
  if (slider.control && entity && !controlsOf(domain).includes(slider.control)) {
    const known = controlsOf(domain).join(", ") || "nothing to choose";
    ctx.addIssue({
      code: "custom",
      path: [...path, "control"],
      message: `a ${domain} slider cannot control ${slider.control} (known: ${known})`,
    });
  }
  if (slider.min !== undefined && slider.max !== undefined && slider.min >= slider.max) {
    ctx.addIssue({ code: "custom", path: [...path, "max"], message: "must be greater than min" });
  }
}

interface WithSlider {
  entity?: string | undefined;
  slider?: z.infer<typeof sliderOptionsSchema> | undefined;
  tap_action?: z.infer<typeof actionSchema> | undefined;
  hold_action?: z.infer<typeof actionSchema> | undefined;
  double_tap_action?: z.infer<typeof actionSchema> | undefined;
}

function checkSliderHost(config: WithSlider, ctx: Issues): void {
  const { slider, entity } = config;
  if (!slider || slider.enabled === false) return;
  if (!entity) {
    ctx.addIssue({ code: "custom", path: ["slider"], message: "a slider needs an entity" });
  }
  checkSlider(entity, slider, ctx, ["slider"]);
  if (slider.read_only) return;
  // Reject actions that a press could never reach, rather than silently ignoring them.
  const taken = {
    tap: ["tap_action", "hold_action", "double_tap_action"],
    hold: ["hold_action"],
    swipe: [],
  } as const;
  for (const key of taken[slider.activation ?? "hold"]) {
    if (!config[key] || config[key].action === "none") continue;
    ctx.addIssue({ code: "custom", path: [key], message: "the slider already uses this press" });
  }
}

export const iconSchema = z.strictObject({ type: z.literal("icon"), ...iconFields, ...actions });

export const textSchema = z.strictObject({ type: z.literal("text"), ...textFields });

export const sliderSchema = z
  .strictObject({
    type: z.literal("slider"),
    entity: entityId,
    name: z.string().optional(),
    color: z.string().optional(),
    ...sliderFields,
  })
  .superRefine((config, ctx) => checkSlider(config.entity, config, ctx, []));

const subButtonObject = z.strictObject({
  type: z.literal("sub_button"),
  ...iconFields,
  name: z.string().optional(),
  content: textLineSchema.optional(),
  show_icon: z.boolean().optional(),
  slider: sliderOptionsSchema.optional(),
  ...actions,
});
export const subButtonSchema = subButtonObject.superRefine(checkSliderHost);

// Written inside a button, a sub-button does not need to repeat its type.
const nestedSubButton = subButtonObject
  .extend({ type: z.literal("sub_button").default("sub_button") })
  .superRefine(checkSliderHost);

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
  slider_color: z.string().optional(),
  slider_opacity: z.number().min(0).max(100).optional(),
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
    slider: sliderOptionsSchema.optional(),
    sub_buttons: z.array(nestedSubButton).optional(),
    style: styleSchema.optional(),
    bottom_sub_buttons: z.array(nestedSubButton).optional(),
    ...actions,
  })
  .superRefine(checkSliderHost);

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
export type SliderOptions = z.infer<typeof sliderOptionsSchema>;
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
