import { z } from "zod";
import { conditionSchema, conditionsSchema, type Condition } from "./conditions";
import { ALL_CONTROLS, controlsOf } from "./controls";
import { MENU_LISTS, menusOf } from "./menus";
import { ALL_COMMANDS, commandsOf } from "./commands";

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

export const TIME_FORMATS = ["relative", "time", "date", "datetime", "time_or_date"] as const;
const timeFormat = z.enum(TIME_FORMATS).optional();
const affixes = { prefix: z.string().optional(), suffix: z.string().optional() };
// Another entity, or `true` for the component's own.
const whose = z.union([entityId, z.literal(true)]);

export const textItemSchema = z.union([
  z.enum(["name", "state", "last_changed", "last_updated"]),
  z.strictObject({
    attribute: z.string(),
    entity: entityId.optional(),
    format: timeFormat,
    ...affixes,
  }),
  z.strictObject({ text: z.string() }),
  z.strictObject({ template: z.string() }),
  z.strictObject({ state: whose, format: timeFormat, ...affixes }),
  z.strictObject({ name: whose, ...affixes }),
  z.strictObject({ last_changed: whose, format: timeFormat, ...affixes }),
  z.strictObject({ last_updated: whose, format: timeFormat, ...affixes }),
  z.strictObject({
    map: z.record(z.string(), z.string()),
    default: z.string().optional(),
    entity: entityId.optional(),
    attribute: z.string().optional(),
    ...affixes,
  }),
]);

export const textLineSchema = z.union([textItemSchema, z.array(textItemSchema)]);

/** Stands in for an entity given by a template while the rest is checked. */
export const TEMPLATED_ENTITY = "tangram_studio.template";

const common = {
  /** Shown only while all of these hold. Not access control. */
  visibility: conditionsSchema.optional(),
  hidden: z.boolean().optional(),
  /** Options to change while conditions hold; later entries win. */
  when: z
    .array(
      z.strictObject({
        if: z.union([conditionSchema, conditionsSchema]),
        set: z.record(z.string(), z.unknown()),
      }),
    )
    .optional(),
};

/** Where Home Assistant's grid puts a card; also used inside a section tangram. */
const placed = {
  ...common,
  grid_options: z
    .looseObject({
      columns: z.union([z.number().int().min(1), z.literal("full")]).optional(),
      rows: z.union([z.number().min(1), z.literal("auto")]).optional(),
    })
    .optional(),
};

export const SUB_BUTTON_LAYOUTS = ["left", "right", "top", "bottom"] as const;
export const ANIMATIONS = ["none", "spin", "pulse", "blink", "shake"] as const;
const animation = z.enum(ANIMATIONS).optional();

const iconFields = {
  entity: entityId.optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  picture: z.boolean().optional(),
};

/** A small mark on the icon's corner: an icon, a few characters, or both. */
const iconBadge = z
  .strictObject({
    icon: iconName.optional(),
    text: z.string().optional(),
    color: z.string().optional(),
  })
  .optional();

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
  /** In a button: before its text, after it, or over the middle of the card. */
  value_position: z.enum(["start", "end", "center"]).optional(),
  /** A hue slider sets this saturation with every hue, so a white or pale light takes the colour. */
  saturation: z.number().min(0).max(100).optional(),
  transition: z.number().min(0).optional(),
  haptic: z.boolean().optional(),
  read_only: z.boolean().optional(),
};
export const sliderOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  ...sliderFields,
});

const menuFields = {
  /** The list to offer; the first the entity has if left out. */
  list: z.enum(MENU_LISTS).optional(),
  /** Offer only these values, in this order. */
  options: z.array(z.string()).optional(),
  labels: z.record(z.string(), z.string()).optional(),
  icons: z.record(z.string(), iconName).optional(),
  /** Entries of your own, instead of a list. */
  items: z
    .array(z.strictObject({ name: z.string(), icon: iconName.optional(), action: actionSchema }))
    .min(1)
    .optional(),
  show_arrow: z.boolean().optional(),
};
export const menuOptionsSchema = z.strictObject({ enabled: z.boolean().optional(), ...menuFields });

const stepperFields = {
  control: z.enum(ALL_CONTROLS).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  show_value: z.boolean().optional(),
  /** How long to wait after the last press before the value is sent, in milliseconds. */
  delay: z.number().min(0).max(5000).optional(),
  icon_minus: iconName.optional(),
  icon_plus: iconName.optional(),
  haptic: z.boolean().optional(),
};
export const stepperOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  position: z.enum(["row", "bottom"]).optional(),
  ...stepperFields,
});

/** Buttons for what the entity can be told to do (see commands.ts). */
export const commandsOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  /** Which, in this order; every one the entity supports if left out. */
  buttons: z.array(z.enum(ALL_COMMANDS)).min(1).optional(),
  icons: z.record(z.string(), iconName).optional(),
  /** Beside the text, or in a row of their own below it. */
  position: z.enum(["row", "bottom"]).optional(),
});

type Issues = Pick<z.core.$RefinementCtx, "addIssue">;

function checkSlider(
  entity: string | undefined,
  slider: {
    control?: string | undefined;
    min?: number | undefined;
    max?: number | undefined;
    saturation?: number | undefined;
  },
  ctx: Issues,
  path: string[],
): void {
  if (entity === TEMPLATED_ENTITY) entity = undefined;
  const domain = entity?.split(".")[0] ?? "";
  if (
    slider.control &&
    entity &&
    !(controlsOf(domain) as readonly string[]).includes(slider.control)
  ) {
    const known = controlsOf(domain).join(", ") || "nothing to choose";
    ctx.addIssue({
      code: "custom",
      path: [...path, "control"],
      message: `a ${domain} slider cannot control ${slider.control} (known: ${known})`,
    });
  }
  if (slider.saturation !== undefined && slider.control !== "hue") {
    ctx.addIssue({
      code: "custom",
      path: [...path, "saturation"],
      message: "only a hue slider (control: hue) sets a saturation",
    });
  }
  if (slider.min !== undefined && slider.max !== undefined && slider.min >= slider.max) {
    ctx.addIssue({ code: "custom", path: [...path, "max"], message: "must be greater than min" });
  }
}

interface WithSlider {
  entity?: string | undefined;
  slider?: z.infer<typeof sliderOptionsSchema> | undefined;
  menu?: z.infer<typeof menuOptionsSchema> | undefined;
  stepper?: z.infer<typeof stepperOptionsSchema> | undefined;
  commands?: z.infer<typeof commandsOptionsSchema> | undefined;
  features?: unknown[] | undefined;
  tap_action?: z.infer<typeof actionSchema> | undefined;
  hold_action?: z.infer<typeof actionSchema> | undefined;
  double_tap_action?: z.infer<typeof actionSchema> | undefined;
}

function checkMenu({ menu, entity }: WithSlider, ctx: Issues): void {
  if (!menu || menu.enabled === false || menu.items || entity === TEMPLATED_ENTITY) return;
  if (!entity) {
    ctx.addIssue({ code: "custom", path: ["menu"], message: "a menu needs an entity or items" });
    return;
  }
  const lists = menusOf(entity.split(".")[0]!);
  if (lists.length && (!menu.list || lists.includes(menu.list))) return;
  const known = lists.join(", ") || "nothing to choose";
  ctx.addIssue({
    code: "custom",
    path: ["menu", "list"],
    message: `a ${entity.split(".")[0]!} menu cannot offer ${menu.list ?? "a list"} (known: ${known})`,
  });
}

function checkCommands({ commands, entity }: WithSlider, ctx: Issues): void {
  if (!commands || commands.enabled === false) return;
  if (!entity) {
    ctx.addIssue({ code: "custom", path: ["commands"], message: "commands need an entity" });
    return;
  }
  if (entity === TEMPLATED_ENTITY) return;
  const domain = entity.split(".")[0]!;
  const known = commandsOf(domain);
  const named = [
    ...(commands.buttons ?? []).map((name, i) => [name, ["buttons", i]] as const),
    ...Object.keys(commands.icons ?? {}).map((name) => [name, ["icons", name]] as const),
  ];
  for (const [name, at] of named) {
    if (known.includes(name)) continue;
    ctx.addIssue({
      code: "custom",
      path: ["commands", ...at],
      message: `a ${domain} cannot offer ${name} (known: ${known.join(", ") || "nothing"})`,
    });
  }
}

function checkSliderHost(config: WithSlider, ctx: Issues): void {
  checkMenu(config, ctx);
  checkCommands(config, ctx);
  if (config.features?.length && !config.entity) {
    ctx.addIssue({ code: "custom", path: ["features"], message: "features need an entity" });
  }
  const { slider, entity, stepper } = config;
  if (stepper && stepper.enabled !== false) {
    if (!entity) {
      ctx.addIssue({ code: "custom", path: ["stepper"], message: "a stepper needs an entity" });
    }
    checkSlider(entity, stepper, ctx, ["stepper"]);
  }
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
  if ((slider.activation ?? "tap") === "tap" && config.menu && config.menu.enabled !== false) {
    ctx.addIssue({ code: "custom", path: ["menu"], message: "the slider already uses this press" });
  }
  for (const key of taken[slider.activation ?? "tap"]) {
    if (!config[key] || config[key].action === "none") continue;
    ctx.addIssue({ code: "custom", path: [key], message: "the slider already uses this press" });
  }
}

export const iconSchema = z.strictObject({
  type: z.literal("icon"),
  ...common,
  ...iconFields,
  animation,
  badge: iconBadge,
  ...actions,
});

export const textSchema = z.strictObject({ type: z.literal("text"), ...common, ...textFields });

export const sliderSchema = z
  .strictObject({
    type: z.literal("slider"),
    ...placed,
    disabled: z.boolean().optional(),
    entity: entityId,
    name: z.string().optional(),
    color: z.string().optional(),
    ...sliderFields,
  })
  .superRefine((config, ctx) => checkSlider(config.entity, config, ctx, []));

export const stepperSchema = z
  .strictObject({
    type: z.literal("stepper"),
    ...common,
    entity: entityId,
    name: z.string().optional(),
    disabled: z.boolean().optional(),
    ...stepperFields,
  })
  .superRefine((config, ctx) => checkSlider(config.entity, config, ctx, []));

const subButtonObject = z.strictObject({
  type: z.literal("sub_button"),
  ...common,
  disabled: z.boolean().optional(),
  ...iconFields,
  name: z.string().optional(),
  content: textLineSchema.optional(),
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  slider: sliderOptionsSchema.optional(),
  menu: menuOptionsSchema.optional(),
  /** Colour the background while the entity is on. */
  tint: z.boolean().optional(),
  background: z.string().optional(),
  show_background: z.boolean().optional(),
  /** Inside a button: hide while the button's entity is unavailable or missing. */
  hide_with_parent: z.boolean().optional(),
  /** Where the icon goes beside the text. */
  content_layout: z.enum(SUB_BUTTON_LAYOUTS).optional(),
  /** Take the room left in its row, shared with others that do. */
  fill_width: z.boolean().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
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
  tint_opacity: z.number().min(0).max(100).optional(),
  icon_background: z.string().optional(),
  slider_color: z.string().optional(),
  slider_opacity: z.number().min(0).max(100).optional(),
});

export const buttonSchema = z
  .strictObject({
    type: z.literal("button"),
    ...placed,
    disabled: z.boolean().optional(),
    entity: entityId.optional(),
    name: z.string().optional(),
    icon: iconName.optional(),
    color: z.string().optional(),
    picture: z.boolean().optional(),
    show_icon: z.boolean().optional(),
    icon_animation: animation,
    icon_badge: iconBadge,
    title: textLineSchema.optional(),
    subtitle: z.union([textLineSchema, z.literal(false)]).optional(),
    subtitle_animation: z.enum(["none", "pulse", "blink"]).optional(),
    /** Slide a title or subtitle that does not fit back and forth (never with reduced motion). */
    scroll_text: z.boolean().optional(),
    layout: z.enum(["horizontal", "vertical", "icon"]).optional(),
    /** A heading of this level for screen readers, while a tap does nothing. */
    heading: z.number().int().min(1).max(6).optional(),
    slider: sliderOptionsSchema.optional(),
    menu: menuOptionsSchema.optional(),
    stepper: stepperOptionsSchema.optional(),
    commands: commandsOptionsSchema.optional(),
    /** Home Assistant's own card features, as a tile card takes them (`type: light-brightness`...). */
    features: z
      .array(z.looseObject({ type: z.string().min(1) }))
      .min(1)
      .optional(),
    /** Inline, the first feature sits beside the text and the rest go below. */
    features_position: z.enum(["bottom", "inline"]).optional(),
    /** Colour the whole body while the entity is on. */
    tint: z.boolean().optional(),
    sub_buttons: z.array(nestedSubButton).optional(),
    /** Lay the sub-buttons beside the text in this many rows, filled column by column. */
    sub_button_rows: z.number().int().min(1).max(3).optional(),
    /** `bottom` puts the sub-buttons in the row below, so the text has the card's whole width. */
    sub_buttons_position: z.enum(["side", "bottom"]).optional(),
    style: styleSchema.optional(),
    bottom_sub_buttons: z.array(nestedSubButton).optional(),
    ...actions,
    /** With any of these, the icon is a button of its own. */
    icon_tap_action: actionSchema.optional(),
    icon_hold_action: actionSchema.optional(),
    icon_double_tap_action: actionSchema.optional(),
  })
  .superRefine(checkSliderHost);

const rowObject = z.strictObject({
  type: z.literal("row"),
  ...common,
  disabled: z.boolean().optional(),
  ...iconFields,
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  name: z.string().optional(),
  title: textLineSchema.optional(),
  secondary: textLineSchema.optional(),
  value: z.union([textLineSchema, z.literal(false)]).optional(),
  value_color: z.string().optional(),
  /** Wrap long text instead of cutting it. */
  wrap: z.boolean().optional(),
  sub_buttons: z.array(nestedSubButton).optional(),
  ...actions,
});
export const rowSchema = rowObject;

const nestedRow = rowObject.extend({ type: z.literal("row").default("row") });

export const listSchema = z.strictObject({
  type: z.literal("list"),
  ...placed,
  disabled: z.boolean().optional(),
  entity: entityId.optional(),
  name: z.string().optional(),
  title: textLineSchema.optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  rows: z.array(nestedRow),
  style: styleSchema.optional(),
});

export const badgeSchema = z.strictObject({
  type: z.literal("badge"),
  ...common,
  disabled: z.boolean().optional(),
  ...iconFields,
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  name: z.string().optional(),
  /** A small line above the content. */
  label: textLineSchema.optional(),
  content: z.union([textLineSchema, z.literal(false)]).optional(),
  background: z.string().optional(),
  tint: z.boolean().optional(),
  ...actions,
});

// Inside a row of badges, a badge does not need to repeat its type.
const nestedBadge = badgeSchema.extend({ type: z.literal("badge").default("badge") });

/** Small badges in a row on a card of their own, like Mushroom's chips. */
export const badgesSchema = z.strictObject({
  type: z.literal("badges"),
  ...placed,
  /** How `badges` share the row. */
  alignment: z.enum(["start", "center", "end", "justify"]).optional(),
  badges: z.array(nestedBadge),
  /** Pushed to the far end of the row, whatever the alignment. */
  end_badges: z.array(nestedBadge).optional(),
});

/**
 * A bar of badges fixed to the bottom of the view, which navigate or open pop-ups. It takes no place
 * in the grid; one is drawn per view.
 */
export const footerSchema = z.strictObject({
  type: z.literal("footer"),
  ...common,
  badges: z.array(nestedBadge),
  /** Marks the badge whose view or pop-up is open (`current`, the default), or none. */
  highlight: z.enum(["current", "none"]).optional(),
  /** `last_changed`: the badges whose entity changed last come first. */
  order: z.enum(["as_written", "last_changed"]).optional(),
});

/** Any other card, Home Assistant's own or a custom one, passed on as it is. */
export const haCardSchema = z.strictObject({
  type: z.literal("ha_card"),
  ...placed,
  card: z.looseObject({ type: z.string() }),
});

/** The cards a pop-up holds: what a section takes, except another pop-up. */
const popupCard = z.discriminatedUnion("type", [
  buttonSchema,
  sliderSchema,
  listSchema,
  badgesSchema,
  haCardSchema,
]);

/**
 * Cards that open over the dashboard while the address ends in `#hash`, or when an action opens
 * them. It takes no place in the grid.
 */
export const popupSchema = z.strictObject({
  type: z.literal("popup"),
  /** Opened by going to `#hash`; letters, digits, `-` and `_`. */
  hash: z
    .string()
    .regex(/^[a-z0-9_-]+$/i, "must be letters, digits, - and _, without the #")
    .optional(),
  title: textLineSchema.optional(),
  icon: iconName.optional(),
  /** The header shows its state, and a press on the header toggles it. */
  entity: entityId.optional(),
  cards: z.array(popupCard),
  /** Opens when these come to hold. */
  trigger: conditionsSchema.optional(),
  /** Closes after this many seconds without a touch or a key. */
  auto_close: z.number().min(1).optional(),
  /** While these do not hold, it does not open. */
  ...common,
});

const sectionCard = z.discriminatedUnion("type", [
  buttonSchema,
  sliderSchema,
  listSchema,
  badgesSchema,
  haCardSchema,
  popupSchema,
  footerSchema,
]);

export const sectionSchema = z.strictObject({
  type: z.literal("section"),
  ...common,
  cards: z.array(sectionCard),
});

export const componentSchema = z.discriminatedUnion("type", [
  iconSchema,
  textSchema,
  sliderSchema,
  subButtonSchema,
  buttonSchema,
  stepperSchema,
  rowSchema,
  listSchema,
  badgeSchema,
  badgesSchema,
  haCardSchema,
  popupSchema,
  footerSchema,
  sectionSchema,
]);

/** What `{ template: ... }` stands for while it is not yet a value. */
export interface Template {
  template: string;
}

export interface When {
  if: Condition | Condition[];
  set: Record<string, unknown>;
}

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
export type StepperConfig = z.infer<typeof stepperSchema>;
export type RowConfig = z.infer<typeof rowSchema>;
export type ListConfig = z.infer<typeof listSchema>;
export type BadgeConfig = z.infer<typeof badgeSchema>;
export type BadgesConfig = z.infer<typeof badgesSchema>;
export type HaCardConfig = z.infer<typeof haCardSchema>;
export type SectionConfig = z.infer<typeof sectionSchema>;
export type PopupConfig = z.infer<typeof popupSchema>;
export type FooterConfig = z.infer<typeof footerSchema>;
export type MenuOptions = z.infer<typeof menuOptionsSchema>;
export type StepperOptions = z.infer<typeof stepperOptionsSchema>;
export type ComponentConfig = z.infer<typeof componentSchema>;
export type ComponentType = ComponentConfig["type"];

export type Level = "primitive" | "card" | "section" | "dashboard";
export const LEVELS: readonly Level[] = ["primitive", "card", "section", "dashboard"];

export const COMPONENT_LEVEL: Record<ComponentType, Level> = {
  icon: "primitive",
  text: "primitive",
  slider: "primitive",
  sub_button: "primitive",
  stepper: "primitive",
  row: "primitive",
  badge: "primitive",
  button: "card",
  list: "card",
  badges: "card",
  ha_card: "card",
  popup: "card",
  footer: "card",
  section: "section",
};

export const COMPONENT_SCHEMA: Record<ComponentType, z.ZodType> = {
  icon: iconSchema,
  text: textSchema,
  slider: sliderSchema,
  sub_button: subButtonSchema,
  button: buttonSchema,
  stepper: stepperSchema,
  row: rowSchema,
  list: listSchema,
  badge: badgeSchema,
  badges: badgesSchema,
  ha_card: haCardSchema,
  popup: popupSchema,
  footer: footerSchema,
  section: sectionSchema,
};

/** One readable line per problem, each naming the path it is about. */
export function issues(error: z.ZodError, at = ""): string[] {
  return error.issues.map((issue) => {
    const path = [at, ...issue.path.map(String)].filter(Boolean).join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
}
