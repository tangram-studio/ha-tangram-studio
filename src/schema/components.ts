import { z } from "zod";
import { cssValue } from "./css-value";
import { THEME_VARIABLES, styleKey, variableKind, type VariableKind } from "../tangram/themes";
import { conditionSchema, conditionsSchema, type Condition } from "./conditions";
import { entityFilterSchema, entityId, oneOrMore } from "./filter";
import { ALL_CONTROLS, controlsOf, STEPPER_CONTROLS } from "./controls";
import { LIGHT_COLORS, stopColor } from "./light-colors";
import { MENU_LISTS, menusOf } from "./menus";
import { ALL_COMMANDS, commandsOf } from "./commands";

// The configuration of every component. One definition gives validation, types and JSON Schema.
// Objects are strict everywhere: an unknown key is an error, never silently ignored.

const iconName = z.string().regex(/^[a-z0-9-]+:[a-z0-9-]+$/i, "must be an icon such as mdi:lamp");

// Passed to Home Assistant as it is; it owns the rest of the action format. Of ours are `run`, `menu`,
// `popup` and a target's `filter`: what fits it at the moment of the press.
export const actionSchema = z.looseObject({
  action: z.string(),
  target: z.looseObject({ filter: entityFilterSchema.optional() }).nullish(),
});

const actions = {
  tap_action: actionSchema.optional(),
  hold_action: actionSchema.optional(),
  double_tap_action: actionSchema.optional(),
};

export const TIME_FORMATS = ["relative", "time", "date", "datetime", "time_or_date"] as const;
const timeFormat = z.enum(TIME_FORMATS).optional();
const affixes = {
  prefix: z.string().optional(),
  suffix: z.string().optional(),
  /** Drawn in italics. */
  italic: z.boolean().optional(),
};
/** What `combine` makes of the numbers of the entities that fit. */
export const COMBINED = ["mean", "min", "max", "sum"] as const;
// Another entity, or `true` for the component's own.
const whose = z.union([entityId, z.literal(true)]);

const TEXT_WORDS = ["name", "device", "state", "last_changed", "last_updated"] as const;
/** What a line of text is, for what is none: the likeliest mistake is a text written as it is. */
const lineHelp = {
  error: ({ input }: { input?: unknown }): string | undefined =>
    typeof input !== "string"
      ? undefined
      : input.includes("{{")
        ? "a template is written { template: … }"
        : `a text is written { text: ${input} }; a word alone is one of ${TEXT_WORDS.join(", ")}`,
};

export const textItemSchema = z.union(
  [
    z.enum(TEXT_WORDS),
    z.strictObject({
      attribute: z.string(),
      entity: entityId.optional(),
      format: timeFormat,
      ...affixes,
    }),
    z.strictObject({ text: z.string(), italic: z.boolean().optional() }),
    z.strictObject({ template: z.string(), italic: z.boolean().optional() }),
    z.strictObject({ state: whose, format: timeFormat, ...affixes }),
    z.strictObject({ name: whose, ...affixes }),
    /** The name of the device an entity belongs to; its own where it has none. */
    z.strictObject({ device: whose, ...affixes }),
    z.strictObject({ last_changed: whose, format: timeFormat, ...affixes }),
    z.strictObject({ last_updated: whose, format: timeFormat, ...affixes }),
    z.strictObject({
      map: z.record(z.string(), z.string()),
      default: z.string().optional(),
      entity: entityId.optional(),
      attribute: z.string().optional(),
      ...affixes,
    }),
    // How many entities fit a filter, with words of its own for none, for one and for more.
    z.strictObject({
      count: entityFilterSchema,
      one: z.string().optional(),
      none: z.string().optional(),
      many: z.string().optional(),
      ...affixes,
    }),
    // One number of the states, or of an attribute, of the entities that fit.
    z.strictObject({
      combine: entityFilterSchema,
      to: z.enum(COMBINED).optional(),
      attribute: z.string().optional(),
      none: z.string().optional(),
      ...affixes,
    }),
    /** An area's or a floor's name, by its id. */
    z.strictObject({ area: z.string(), ...affixes }),
    z.strictObject({ floor: z.string(), ...affixes }),
    /** An area's temperature: its own sensor's, or else its thermostats', or else its sensors'. */
    z.strictObject({ temperature: z.string(), ...affixes }),
  ],
  lineHelp,
);

export const textLineSchema = z.union([textItemSchema, z.array(textItemSchema)], lineHelp);
/** A line as an option: `false` draws none, also where one is drawn by itself. */
const shownLine = z.union([textLineSchema, z.literal(false)], lineHelp);

/** Stands in for an entity given by a template while the rest is checked. */
export const TEMPLATED_ENTITY = "tangram_studio.template";

const pixels = z.number().min(0);
/** One number for every side, or up to four lengths in px, as CSS `padding` takes them. */
const sides = z.union([
  pixels,
  z.string().regex(/^\s*\d+(\.\d+)?(px)?(\s+\d+(\.\d+)?(px)?){0,3}\s*$/),
]);

const fontWeight = z.number().int().min(100).max(900);

/** What a `style` key takes, by its variable's kind (`variableKind`). */
const STYLE_VALUE: Record<VariableKind, z.ZodType> = {
  color: cssValue,
  length: pixels,
  padding: sides,
  percent: z.number().min(0).max(100),
  weight: fontWeight,
  factor: z.number().min(0),
  font_style: z.enum(["normal", "italic"]),
  text: cssValue,
};

// Design options that need no CSS: every theme variable, by its name with _ for -, each setting the
// --tangram-* variable of that name on the part, for it and everything in it.
const styleShape = Object.fromEntries(
  [...THEME_VARIABLES].map((name) => [styleKey(name), STYLE_VALUE[variableKind(name)].optional()]),
) as Record<string, z.ZodOptional<z.ZodType<string | number>>>;
export const styleSchema = z.strictObject(styleShape);

/** Options to change while conditions hold; later entries win. */
export const whenSchema = z.array(
  z.strictObject({
    if: z.union([conditionSchema, conditionsSchema], {
      error:
        "is a condition, such as { condition: state, entity: light.desk, state: on }, or a list of them",
    }),
    set: z.record(z.string(), z.unknown()),
  }),
);

/** One theme's name, or several, each over those before it. */
export const themeNames = z.union([z.string(), z.array(z.string().min(1)).min(1)]);

/** How a part moves all the time; set it in a `when` to move it only while something is so. */
export const ICON_ANIMATIONS = [
  "none",
  "spin",
  "pulse",
  "blink",
  "shake",
  "glow",
  "float",
] as const;
export const ANIMATIONS = [...ICON_ANIMATIONS, "flow"] as const;
export const CHANGE_ANIMATIONS = ["none", "flash", "bump", "roll"] as const;
export const APPEAR_ANIMATIONS = ["none", "fade", "slide", "grow"] as const;
const animation = z.enum(ICON_ANIMATIONS).optional();

/** What even a part takes that draws nothing of its own to move, or that is fixed to the window. */
const still = {
  /** Shown only while all of these hold. Not access control. */
  visibility: conditionsSchema.optional(),
  hidden: z.boolean().optional(),
  /** Themes of this library's, or of Home Assistant, for this part and everything in it. */
  theme: themeNames.optional(),
  /** Theme variables for this part and everything in it, set on it inline: they beat any theme. */
  style: styleSchema.optional(),
  when: whenSchema.optional(),
};

/** The types that take no movement: they take what is in `still` alone, and a tab less than that. */
export const STILL: ReadonlySet<string> = new Set([
  "divider",
  "spacer",
  "nav_bar",
  "popup",
  "section",
  "tab",
]);

const common = {
  ...still,
  animation: z.enum(ANIMATIONS).optional(),
  /** When the state of its entity changes. */
  change_animation: z.enum(CHANGE_ANIMATIONS).optional(),
  /** As it is shown and hidden. */
  appear_animation: z.enum(APPEAR_ANIMATIONS).optional(),
  /** CSS of its own, for what no option reaches: see `custom-css.ts`. */
  css: z.string().optional(),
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

/** What is a card on its own can be one in a stack too, apart from the others. */
const framed = { ...placed, frame: z.boolean().optional() };

export const SUB_BUTTON_LAYOUTS = ["left", "right", "top", "bottom"] as const;

const iconFields = {
  entity: entityId.optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  /** The entity's own, or an address. */
  picture: z.union([z.boolean(), z.string().min(1)]).optional(),
  /**
   * Without a `color`, the icon takes its entity's state colour; off, `--state-icon-color`, as Home
   * Assistant's `state_color`. On by default, except on a list's rows.
   */
  state_color: z.boolean().optional(),
  /** `false`: a light that is on is Home Assistant's amber, or the theme's one colour, not its own. */
  use_light_color: z.boolean().optional(),
};

/** A small mark on the icon's corner: an icon, a few characters, or both. */
const iconBadge = z
  .strictObject({
    /** What it stands for, for screen readers. */
    name: z.string().optional(),
    icon: iconName.optional(),
    text: z.string().optional(),
    color: z.string().optional(),
  })
  .optional();

const textFields = {
  entity: entityId.optional(),
  name: z.string().optional(),
  title: shownLine.optional(),
  subtitle: shownLine.optional(),
};

const stopValue = z.union([z.number(), z.string()]);
const stopSchema = z.union([
  stopValue,
  z.strictObject({ value: stopValue, name: z.string().optional() }),
]);

const sliderFields = {
  control: z.enum(ALL_CONTROLS).optional(),
  /** The only values it can be set to, each as easy to reach: `[1, 25, 60, 100]`. */
  stops: z.array(stopSchema).min(2).optional(),
  /** With stops: a double tap frees it from them for a moment (the default). */
  free: z.boolean().optional(),
  show_ticks: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  /** hold: press, wait, drag. swipe: drag at once. tap: any press sets the value. */
  activation: z.enum(["hold", "swipe", "tap"]).optional(),
  hold_time: z.number().min(0.05).max(2).optional(),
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
  /** Whose value it shows and sets, such as how far a machine is; the part's own unless set. */
  entity: entityId.optional(),
  ...sliderFields,
});

const menuFields = {
  /** The list to offer; the entity's first if left out. */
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
  control: z.enum(STEPPER_CONTROLS).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  /** Its value between the buttons (the default), or not. */
  show_value: z.enum(["always", "never"]).optional(),
  /** How long to wait after the last press before the value is sent, in seconds. */
  delay: z.number().min(0).max(5).optional(),
  icon_minus: iconName.optional(),
  icon_plus: iconName.optional(),
  haptic: z.boolean().optional(),
};
export const stepperOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  /**
   * side: beside the text, before its sub-buttons; end: after them; bottom: a line of its own.
   * Left out, it is beside the text where the card is wide enough, and else a line of its own.
   */
  position: z.enum(["side", "end", "bottom"]).optional(),
  ...stepperFields,
});

/** Buttons for what the entity can be told to do (see commands.ts). */
export const commandsOptionsSchema = z.strictObject({
  enabled: z.boolean().optional(),
  /** Which, in this order; every one the entity supports if left out. */
  buttons: z.array(z.enum(ALL_COMMANDS)).min(1).optional(),
  icons: z.record(z.string(), iconName).optional(),
  /**
   * Beside the text however narrow, or in a row of their own below it. Left out, they move below
   * as sub-buttons do (`sub_position`).
   */
  position: z.enum(["side", "bottom"]).optional(),
});

type Issues = Pick<z.core.$RefinementCtx, "addIssue">;

function checkSlider(
  entity: string | undefined,
  slider: {
    control?: string | undefined;
    min?: number | undefined;
    max?: number | undefined;
    saturation?: number | undefined;
    stops?: z.infer<typeof stopSchema>[] | undefined;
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
  if (slider.control === "color" && !slider.stops) {
    ctx.addIssue({
      code: "custom",
      path: [...path, "stops"],
      message: "a color slider needs the stops to choose from (control: hue slides over them all)",
    });
  }
  slider.stops?.forEach((stop, i) => {
    const value = typeof stop === "object" ? stop.value : stop;
    if (slider.control === "color" ? stopColor(value) : typeof value === "number") return;
    ctx.addIssue({
      code: "custom",
      path: [...path, "stops", i],
      message:
        slider.control === "color"
          ? `${value} is no color: give a white (2700K), "#ff8800", or one of ${Object.keys(LIGHT_COLORS).join(", ")}`
          : `${value} is not a number (colors need control: color)`,
    });
  });
  if (slider.min !== undefined && slider.max !== undefined && slider.min >= slider.max) {
    ctx.addIssue({ code: "custom", path: [...path, "max"], message: "must be greater than min" });
  }
}

/**
 * What starts a part's slider when it does not say. A card's needs a sideways drag, so that touching
 * the card while scrolling sets nothing; a sub-button's, there only to be set, takes any press.
 */
export const defaultActivation = (type: unknown): "swipe" | "tap" =>
  type === "button" ? "swipe" : "tap";

interface WithSlider {
  type: string;
  area?: string | undefined;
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
  if (config.features?.length && !config.entity && !config.area) {
    ctx.addIssue({
      code: "custom",
      path: ["features"],
      message: "features need an entity or an area",
    });
  }
  const { slider, entity, stepper } = config;
  if (stepper && stepper.enabled !== false) {
    if (!entity) {
      ctx.addIssue({ code: "custom", path: ["stepper"], message: "a stepper needs an entity" });
    }
    checkSlider(entity, stepper, ctx, ["stepper"]);
  }
  if (!slider || slider.enabled === false) return;
  const slid = slider.entity ?? entity;
  if (!slid) {
    ctx.addIssue({ code: "custom", path: ["slider"], message: "a slider needs an entity" });
  }
  checkSlider(slid, slider, ctx, ["slider"]);
  if (slider.read_only) return;
  // Reject actions that a press could never reach, rather than silently ignoring them.
  const taken = {
    tap: ["tap_action", "hold_action", "double_tap_action"],
    hold: ["hold_action"],
    swipe: [],
  } as const;
  const activation = slider.activation ?? defaultActivation(config.type);
  if (activation === "tap" && config.menu && config.menu.enabled !== false) {
    ctx.addIssue({ code: "custom", path: ["menu"], message: "the slider already uses this press" });
  }
  for (const key of taken[activation]) {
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

export const SHAPES = ["circle", "ring", "line", "blob", "path"] as const;

/** A plain drawing in one colour, which says nothing by itself and follows no value. */
export const shapeSchema = z
  .strictObject({
    type: z.literal("shape"),
    ...common,
    /** What its conditions are about. */
    entity: entityId.optional(),
    /** What the Studio's list of parts calls it. */
    name: z.string().optional(),
    shape: z.enum(SHAPES).optional(),
    /** The `d` of a path in an SVG drawing. */
    path: z
      .string()
      .regex(
        /^\s*[Mm][\d\s,.+\-eEMmLlHhVvCcSsQqTtAaZz]+$/,
        'must be the path\'s own text, what stands in d="..." in an SVG file, from its first M',
      )
      .optional(),
    color: z.string().optional(),
    opacity: z.number().min(0).max(100).optional(),
    size: z.number().min(1).optional(),
    thickness: z.number().positive().optional(),
    dash: z.number().min(0).optional(),
    variation: z.number().int().min(1).optional(),
    rotate: z.number().optional(),
  })
  .superRefine(({ shape, path }, ctx) => {
    if (shape === "path" && path === undefined)
      ctx.addIssue({ code: "custom", path: ["path"], message: "a path needs one" });
    if (shape === undefined && path !== undefined)
      ctx.addIssue({
        code: "custom",
        path: ["shape"],
        message: "it is `path` where `path` is given",
      });
  });

export const textSchema = z.strictObject({ type: z.literal("text"), ...common, ...textFields });

export const sliderSchema = z
  .strictObject({
    type: z.literal("slider"),
    ...framed,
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
  /** Its presses that lock, unlock or open a lock ask for the lock's code first, if it takes one. */
  ask_code: z.boolean().optional(),
  ...iconFields,
  name: z.string().optional(),
  title: shownLine.optional(),
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  slider: sliderOptionsSchema.optional(),
  menu: menuOptionsSchema.optional(),
  /** Colour the background while the entity is on. */
  tint: z.boolean().optional(),
  background: z.string().optional(),
  /** Inside a button: hide while the button's entity is unavailable or missing. */
  with_parent: z.boolean().optional(),
  /** Where the icon goes beside the text. */
  icon_position: z.enum(SUB_BUTTON_LAYOUTS).optional(),
  /** In pixels, or `fill`: the room left in its row, shared with others that do. */
  width: z.union([z.literal("fill"), z.number().positive()]).optional(),
  ...actions,
});
export const subButtonSchema = subButtonObject.superRefine(checkSliderHost);

/**
 * A line between the parts of a stack, or standing between sub-buttons, drawn only where something
 * shows on each side of it.
 */
export const dividerSchema = z.strictObject({ type: z.literal("divider"), ...still });

/** Any other card, Home Assistant's own or a custom one, passed on as it is. */
export const haCardSchema = z.strictObject({
  type: z.literal("ha_card"),
  ...placed,
  card: z.looseObject({ type: z.string() }),
  /** Among sub-buttons: in pixels. */
  width: z.number().positive().optional(),
});

// Written inside a button or a row, a sub-button does not need to repeat its type; `optional` is
// what lets the union pick it for an item that has none.
const nestedSubButton = subButtonObject
  .extend({ type: z.literal("sub_button").optional().default("sub_button") })
  .superRefine(checkSliderHost);
/** Sub-buttons, dividers between them, and other cards. */
const subButtonList = z.array(
  z.discriminatedUnion("type", [nestedSubButton, dividerSchema, haCardSchema]),
);
/** What stands among a card's sub-buttons. */
export type SubItem = z.infer<typeof subButtonList>[number];
/** The types a list of sub-buttons takes. */
export const SUB_PARTS = ["sub_button", "divider", "ha_card"] as const;

/**
 * A shape: `16:9`, `1`, `1.78`, `50%`. Without quotes, YAML reads `16:9` as minutes and seconds,
 * the number 969: no shape is that wide.
 */
const aspectSchema = z.union([
  z.string(),
  z
    .number()
    .positive()
    .refine((shape) => shape < 60, { message: 'put it in quotes, as "16:9"' }),
]);

/** `true`, or `{ text }`, as an action's `confirmation` in Home Assistant. */
const confirmationSchema = z.union([z.boolean(), z.looseObject({ text: z.string().optional() })]);

export const OVERFLOWS = ["wrap", "scroll"] as const;
/**
 * What text that does not fit does, where it is not cut: it goes on to the next line, or slides back
 * and forth (never with reduced motion).
 */
const overflow = z.enum(OVERFLOWS).optional();

const buttonObject = z.strictObject({
  type: z.literal("button"),
  ...framed,
  disabled: z.boolean().optional(),
  /** Its presses that lock, unlock or open a lock ask for the lock's code first, if it takes one. */
  ask_code: z.boolean().optional(),
  /** `false`: a lock's own buttons unlock it and open the door at one press, unasked. */
  confirm_unlock: confirmationSchema.optional(),
  entity: entityId.optional(),
  /** An area's id: its name and icon where none are given, and what the card features are about. */
  area: z.string().min(1).optional(),
  name: z.string().optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  /** The entity's own, or an address. */
  picture: z.union([z.boolean(), z.string().min(1)]).optional(),
  state_color: z.boolean().optional(),
  use_light_color: z.boolean().optional(),
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  icon_badge: iconBadge,
  title: shownLine.optional(),
  subtitle: shownLine.optional(),
  subtitle_animation: z.enum(["none", "pulse", "blink"]).optional(),
  overflow,
  layout: z.enum(["horizontal", "vertical", "icon"]).optional(),
  /** A heading of this level for screen readers, while a tap does nothing. */
  heading_level: z.number().int().min(1).max(6).optional(),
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
  /** Over the tint, the text turns dark or light, whichever reads better. */
  contrast: z.enum(["auto", "always", "never"]).optional(),
  /** The entity's picture, such as a media player's artwork, blurred behind the card. */
  artwork: z.boolean().optional(),
  sub_buttons: subButtonList.optional(),
  /** Lay the sub-buttons beside the text in this many rows, filled column by column. */
  sub_rows: z.number().int().min(1).max(3).optional(),
  /**
   * `bottom` puts the sub-buttons in the row below, so the text has the card's whole width;
   * `side` keeps them beside it however narrow. Left out, they move below when they would leave
   * the text less than --tangram-text-min-width.
   */
  sub_position: z.enum(["side", "bottom"]).optional(),
  bottom: subButtonList.optional(),
  ...actions,
  /** With any of these, the icon is a button of its own. */
  icon_tap_action: actionSchema.optional(),
  icon_hold_action: actionSchema.optional(),
  icon_double_tap_action: actionSchema.optional(),
});
export const buttonSchema = buttonObject.superRefine(checkSliderHost);

const rowObject = z.strictObject({
  type: z.literal("row"),
  ...common,
  disabled: z.boolean().optional(),
  ...iconFields,
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  name: z.string().optional(),
  title: shownLine.optional(),
  subtitle: shownLine.optional(),
  value: shownLine.optional(),
  value_color: z.string().optional(),
  /** Before the row, as a list item's: `true` for a disc, a character such as `–`, or an icon. */
  bullet: z.union([z.boolean(), z.string().min(1)]).optional(),
  bullet_color: z.string().optional(),
  /** `false`: an `input_text`, `text`, or box-mode number shows its value, not a box to type in. */
  input: z.boolean().optional(),
  /** Asks before the Press button presses: `true`, or `{ text }`, as an action's `confirmation`. */
  confirmation: confirmationSchema.optional(),
  overflow,
  sub_buttons: subButtonList.optional(),
  ...actions,
});
export const rowSchema = rowObject;

const nestedRow = rowObject.extend({ type: z.literal("row").optional().default("row") });
/** The types a list takes as rows: another card, such as one made for an entities card, too. */
export const LIST_PARTS = ["row", "ha_card"] as const;

export const SORTS = ["name", "state", "last_changed"] as const;
export type Sort = (typeof SORTS)[number];
/**
 * The filter's entities by name (the default), by state, or the last changed first. Areas and floors
 * are in Home Assistant's order, or by name.
 */
const sort = z.enum(SORTS).optional();

/** Which areas: all, or those on a floor, with a label, or with an entity in them that fits. */
export const areasSchema = z.strictObject({
  /** `false`: those on no floor. */
  floor: z.union([oneOrMore, z.literal(false)]).optional(),
  label: oneOrMore.optional(),
  with: entityFilterSchema.optional(),
  /** Areas left out although they fit. */
  exclude: oneOrMore.optional(),
});
/** Which floors: all, or those with an entity on them that fits. */
export const floorsSchema = z.strictObject({
  with: entityFilterSchema.optional(),
  exclude: oneOrMore.optional(),
});
export type AreasSource = z.infer<typeof areasSchema>;
export type FloorsSource = z.infer<typeof floorsSchema>;

/**
 * What a part is repeated over while it is drawn (`$each`): the entities that fit a filter, the
 * areas or the floors of the house, or, for a row, the items of a list held in an entity's attribute.
 */
export const liveSourceSchema = z
  .strictObject({
    filter: entityFilterSchema.optional(),
    areas: areasSchema.optional(),
    floors: floorsSchema.optional(),
    sort,
    entity: entityId.optional(),
    attribute: z.string().optional(),
    /** For items that are mappings: the fields each row's title and subtitle show. */
    title: z.string().optional(),
    subtitle: z.string().optional(),
    /** `device`: one entity of each device, the first; one that belongs to none is by itself. */
    per: z.enum(["device"]).optional(),
    /** At most this many, from the first. */
    max: z.number().int().positive().optional(),
  })
  .superRefine((from, context) => {
    const problem = (path: string[], message: string) =>
      context.addIssue({ code: "custom", path, message });
    const [source, other] = (["filter", "areas", "floors"] as const).filter(
      (key) => from[key] !== undefined,
    );
    if (from.per !== undefined && source !== "filter") problem(["per"], "is for a filter");
    if (other) return problem([other], `does not go with ${source}`);
    if (!source) {
      if (from.entity === undefined || from.attribute === undefined)
        problem([], "needs a filter, areas, floors, or entity and attribute");
      if (from.sort !== undefined) problem(["sort"], "is for a filter, areas or floors");
      return;
    }
    for (const key of ["entity", "attribute", "title", "subtitle"] as const)
      if (from[key] !== undefined) problem([key], `does not go with ${source}`);
    if (source !== "filter" && from.sort !== undefined && from.sort !== "name")
      problem(["sort"], "areas and floors have only a name to go by");
  });
export type LiveSource = z.infer<typeof liveSourceSchema>;

export const listSchema = z.strictObject({
  type: z.literal("list"),
  ...framed,
  disabled: z.boolean().optional(),
  rows: z.array(z.discriminatedUnion("type", [nestedRow, haCardSchema])).default([]),
  /** Not there while its repeats find nothing, however it would say so. */
  hide_empty: z.boolean().optional(),
  /** Every row's bullet and its colour, unless the row gives its own. */
  bullet: z.union([z.boolean(), z.string().min(1)]).optional(),
  bullet_color: z.string().optional(),
  /** Rows shown before the rest scroll. */
  visible_rows: z.number().int().positive().optional(),
});

const badgeObject = z.strictObject({
  type: z.literal("badge"),
  ...common,
  disabled: z.boolean().optional(),
  ...iconFields,
  show_icon: z.boolean().optional(),
  icon_animation: animation,
  name: z.string().optional(),
  /** A small line above the title. */
  subtitle: shownLine.optional(),
  title: shownLine.optional(),
  menu: menuOptionsSchema.optional(),
  background: z.string().optional(),
  tint: z.boolean().optional(),
  ...actions,
});
export const badgeSchema = badgeObject.superRefine(checkSliderHost);

// Inside a row of badges, a badge does not need to repeat its type.
/** Empty room that grows: in a row, it pushes what follows it to the far end. */
export const spacerSchema = z.strictObject({ type: z.literal("spacer"), ...still });

const nestedBadge = badgeObject
  .extend({ type: z.literal("badge").default("badge") })
  .superRefine(checkSliderHost);

/** Small badges in a row on a card of their own, like Mushroom's chips. */
export const badgesSchema = z.strictObject({
  type: z.literal("badges"),
  ...placed,
  /** How `badges` share the row. */
  align: z.enum(["start", "center", "end", "justify"]).optional(),
  /** Badges, and spacers that push the badges after them to the far end. */
  badges: z.array(z.union([spacerSchema, nestedBadge])).default([]),
  /** Not there while its repeats find nothing, however it would say so. */
  hide_empty: z.boolean().optional(),
  /** On a rounded bar, as the nav bar's: in one line, which scrolls sideways when it is too long. */
  bar: z.boolean().optional(),
  /** `current` marks the badge whose view or pop-up is open; `none` (the default) marks nothing. */
  highlight: z.enum(["current", "none"]).optional(),
  /** `last_changed`: the badges whose entity changed last come first; left out, as written. */
  sort: z.enum(["last_changed"]).optional(),
});

/**
 * A bar of badges fixed to the bottom of the view, which navigate or open pop-ups. It takes no place
 * in the grid; one is drawn per view.
 */
export const navBarSchema = z.strictObject({
  type: z.literal("nav_bar"),
  ...still,
  badges: z.array(nestedBadge),
  /** Marks the badge whose view or pop-up is open (`current`, the default), or none. */
  highlight: z.enum(["current", "none"]).optional(),
  /** `last_changed`: the badges whose entity changed last come first; left out, as written. */
  sort: z.enum(["last_changed"]).optional(),
});

/** The corners, edges and middle that a part can be pinned to. */
export const PLACES = [
  "top_left",
  "top",
  "top_right",
  "left",
  "center",
  "right",
  "bottom_left",
  "bottom",
  "bottom_right",
] as const;
const percentage = z.string().regex(/^-?\d+(\.\d+)?%$/, "must be a number of px, or a percentage");
/** Where a part stands on a canvas or over a picture, and its size there. */
export const placeSchema = z.strictObject({
  at: z.enum(PLACES).optional(),
  /** Inwards from the edge it is pinned to, or right and down from the middle. */
  x: z.union([z.number(), percentage]).optional(),
  y: z.union([z.number(), percentage]).optional(),
  width: z.union([pixels, percentage]).optional(),
  height: z.union([pixels, percentage]).optional(),
});
export type Place = z.infer<typeof placeSchema>;
/** In a word where that is all there is to say; left out, the middle. */
const onCanvas = { place: z.union([z.enum(PLACES), placeSchema]).optional() };
/**
 * `band`: along the bottom edge, over a shade, as Home Assistant's picture-glance card draws its
 * line; several there go one above the other.
 */
const overPicture = { place: z.union([z.enum([...PLACES, "band"]), placeSchema]).optional() };
/** What `place` takes where something may change it: the band is not one to move to or from. */
export const movingPlaceSchema = onCanvas.place;

/** A picture, an entity's (a camera's, a media player's artwork) or an address, with parts over it. */
export const pictureSchema = z.strictObject({
  type: z.literal("picture"),
  ...framed,
  /** Its picture: a camera's image, or the entity's own picture, through Home Assistant's own card. */
  entity: entityId.optional(),
  /** An address, when there is no entity, or in place of its picture. */
  image: z.string().optional(),
  /** A camera's still image, refreshed, or its live stream. */
  camera_view: z.enum(["auto", "live"]).optional(),
  /** Its shape, as Home Assistant's cards take it: `16:9`, `1`, `50%`. */
  aspect_ratio: aspectSchema.optional(),
  /**
   * How it fills a space of another shape, as CSS `object-fit` and Home Assistant's cards:
   * `cover` (the default) cuts its edges, `contain` shows it whole, `fill` stretches it.
   */
  fit_mode: z.enum(["cover", "contain", "fill"]).optional(),
  /**
   * A CSS filter for each state, as Home Assistant's picture cards take it:
   * `{ off: "grayscale(100%)" }`.
   */
  state_filter: z.record(z.string(), z.string()).optional(),
  /** Whose state picks the `state_filter`: another entity's, such as a camera's sleep sensor. */
  filter_entity: entityId.optional(),
  /** A media player's progress through what it plays, along the bottom edge. */
  progress: z.boolean().optional(),
  /** Parts placed over the picture. */
  elements: z
    .array(
      z.discriminatedUnion("type", [
        iconSchema.extend(overPicture),
        textSchema.extend(overPicture),
        shapeSchema.extend(overPicture),
        badgeSchema.extend(overPicture),
        subButtonSchema.extend(overPicture),
        buttonSchema.extend(overPicture),
      ]),
    )
    .optional(),
  ...actions,
});

/** What goes over a picture. */
export const PICTURE_PARTS = ["icon", "text", "shape", "badge", "sub_button", "button"] as const;

/** A heading over cards, as Home Assistant's heading card: a title, or a smaller subtitle. */
export const headingSchema = z.strictObject({
  type: z.literal("heading"),
  ...placed,
  title: shownLine.optional(),
  icon: iconName.optional(),
  /** What the title's items read, such as `name`, and what its actions act on. */
  entity: entityId.optional(),
  /** An area's id: its name and icon where none are given. */
  area: z.string().min(1).optional(),
  name: z.string().optional(),
  /** Home Assistant's heading card's `title` or `subtitle`, or `card`, a card's own header. */
  heading_style: z.enum(["title", "subtitle", "card"]).optional(),
  /** A line from the title to what follows it in the row, as Bubble Card's separator. */
  line: z.boolean().optional(),
  sub_buttons: subButtonList.optional(),
  ...actions,
});

const groupBase = z.strictObject({
  type: z.literal("group"),
  ...placed,
  /** How many cards stand side by side, of those that do not say their own width; one unless set. */
  columns: z.number().int().min(1).max(4).optional(),
  /** Fewer stand side by side where one would be narrower than this, in px. */
  min_width: z.number().int().min(1).optional(),
  /** Not there while its repeats find nothing, however it would say so. */
  hide_empty: z.boolean().optional(),
});
/** What a group holds: the cards of a section, other groups among them, but not pop-ups. */
export type GroupCardConfig =
  | ButtonConfig
  | SliderConfig
  | ListConfig
  | BadgesConfig
  | HeadingConfig
  | HaCardConfig
  | GroupConfig
  | StackConfig
  | CanvasConfig
  | TabsConfig;
export interface GroupConfig extends z.infer<typeof groupBase> {
  cards: GroupCardConfig[];
}

const groupCard: z.ZodType<GroupCardConfig> = z.lazy(
  () =>
    z.discriminatedUnion("type", [
      buttonSchema,
      sliderSchema,
      listSchema,
      badgesSchema,
      headingSchema,
      haCardSchema,
      pictureSchema,
      groupSchema,
      stackSchema,
      canvasSchema,
      tabsSchema,
    ]) as z.ZodType<GroupCardConfig>,
);
/** Cards under a title, on twelve columns of their own, as one card: a room. */
export const groupSchema = groupBase.extend({
  cards: z.array(groupCard).default([]),
});

/** One tab of a `tabs` card: its button, and the cards shown while it is picked, as a group's. */
const tabBase = z.strictObject({
  type: z.literal("tab"),
  visibility: conditionsSchema.optional(),
  hidden: z.boolean().optional(),
  /** For its button: its cards take their tabs card's. */
  theme: themeNames.optional(),
  style: styleSchema.optional(),
  /** What its button says. */
  name: z.string().min(1),
  /** What `default` and the address call it; its name unless given, so the name can change. */
  id: z.string().min(1).optional(),
  icon: iconName.optional(),
  color: z.string().optional(),
  icon_badge: iconBadge,
});
export interface TabConfig extends z.infer<typeof tabBase> {
  cards: GroupCardConfig[];
}
export const tabSchema = tabBase.extend({
  cards: z.array(groupCard).default([]),
});
/** Inside `tabs`, a tab need not repeat its type. */
const nestedTab = tabSchema.extend({ type: z.literal("tab").default("tab") });

export const TABS_STYLES = ["segmented", "underline"] as const;
export const TABS_REMEMBER = ["browser", "url"] as const;

const tabsBase = z.strictObject({
  type: z.literal("tabs"),
  ...placed,
  /** The tab shown first, by its `id` or name; the first that shows unless given. */
  default: z.string().optional(),
  /** `browser`: each browser keeps the tab last picked. `url`: the page's address does (`#climate`). */
  remember: z.enum(TABS_REMEMBER).optional(),
  /** Swipe sideways to the next tab, on a touch screen. */
  swipe: z.boolean().optional(),
  /** Above the cards (the default) or under them. */
  position: z.enum(["top", "bottom"]).optional(),
  /** Home Assistant's segmented control (the default), or its tab bar, the picked tab underlined. */
  tabs_style: z.enum(TABS_STYLES).optional(),
});
export interface TabsConfig extends z.infer<typeof tabsBase> {
  tabs: TabConfig[];
}
/** Cards split into tabs, one tab's shown at a time. */
export const tabsSchema = tabsBase.extend({ tabs: z.array(nestedTab) });

/**
 * A history line, edge to edge: Home Assistant's own graph footer, as on its entities card. Put
 * under a list or a button in a stack.
 */
export const graphSchema = z.strictObject({
  type: z.literal("graph"),
  ...common,
  entity: entityId,
  hours_to_show: z.number().int().min(1).optional(),
  /** 1: a point an hour; 2: more points, as Home Assistant's graph footer takes. */
  detail: z.union([z.literal(1), z.literal(2)]).optional(),
  /** The line's colour; Home Assistant's accent colour unless given. */
  color: z.string().optional(),
  limits: z.strictObject({ min: z.number().optional(), max: z.number().optional() }).optional(),
});

export const FORECAST_TYPES = ["daily", "hourly", "twice_daily"] as const;

/** The coming days or hours of a weather entity, side by side. */
export const forecastSchema = z.strictObject({
  type: z.literal("forecast"),
  ...common,
  entity: entityId,
  /** Which forecast; the entity's first if left out. Named as on Home Assistant's card. */
  forecast_type: z.enum(FORECAST_TYPES).optional(),
  /** How many days or hours; 5 if left out. */
  forecast_slots: z.number().int().min(1).optional(),
  ...actions,
});

export const STACK_DIRECTIONS = ["vertical", "horizontal"] as const;
export const STACK_ALIGNS = ["stretch", "start", "center", "end"] as const;

const stackBase = z.strictObject({
  type: z.literal("stack"),
  ...framed,
  /** Not there while its repeats find nothing, however it would say so. */
  hide_empty: z.boolean().optional(),
  /** One under another (the default), or side by side. */
  direction: z.enum(STACK_DIRECTIONS).optional(),
  /** Space between the parts, in px. */
  gap: pixels.optional(),
  /** Where the parts stand across the stack: stretched (the default), at the start, centre or end. */
  align: z.enum(STACK_ALIGNS).optional(),
});

/** What a stack holds, other than another stack. */
const stackPart = z.discriminatedUnion("type", [
  iconSchema,
  textSchema,
  shapeSchema,
  sliderSchema,
  subButtonSchema,
  buttonSchema,
  stepperSchema,
  rowSchema,
  listSchema,
  badgeSchema,
  badgesSchema,
  headingSchema,
  pictureSchema,
  dividerSchema,
  spacerSchema,
  graphSchema,
  forecastSchema,
]);
export type StackPartConfig =
  z.infer<typeof stackPart> | StackConfig | CanvasConfig | HaCardConfig | GroupConfig | TabsConfig;
/** What a pop-up's header takes as parts. */
export const HEADER_PARTS: readonly ComponentType[] = [
  ...stackPart.options.map((option) => option.shape.type.value),
  "stack",
];
/** What a stack takes: whole cards too, which it draws without their frames. */
export const STACK_PARTS: readonly ComponentType[] = [
  ...HEADER_PARTS,
  "canvas",
  "group",
  "tabs",
  "ha_card",
];
/** What a canvas takes: the same, but for what only stands between parts. */
export const CANVAS_PARTS: readonly ComponentType[] = STACK_PARTS.filter(
  (type) => type !== "divider" && type !== "spacer",
);
export interface StackConfig extends z.infer<typeof stackBase> {
  parts: StackPartConfig[];
}

/**
 * Parts drawn one after another in one card, under one frame: a list with a row under a divider,
 * two buttons side by side. A part that is a card on its own is drawn here without its frame.
 */
export const stackSchema = stackBase.extend({
  get parts(): z.ZodArray<z.ZodType<StackPartConfig>> {
    return z.array(
      z.discriminatedUnion("type", [
        ...stackPart.options,
        stackSchema,
        canvasSchema,
        groupSchema,
        tabsSchema,
        haCardSchema,
      ]) as z.ZodType<StackPartConfig>,
    );
  },
});

const canvasBase = z.strictObject({
  type: z.literal("canvas"),
  ...framed,
  /** What a press beside its parts is for. */
  entity: entityId.optional(),
  /** What a screen reader calls it, where a press does something. */
  name: z.string().optional(),
  /** Not there while its repeats find nothing, however it would say so. */
  hide_empty: z.boolean().optional(),
  /** In px; it is as tall as its tallest part unless this is more. */
  min_height: pixels.optional(),
  /** Its shape, as a picture's: `16:9`, `1`, `50%`. A part that needs more room makes it taller. */
  aspect_ratio: aspectSchema.optional(),
  ...actions,
});
type CanvasElement = Exclude<StackPartConfig, { type: "divider" | "spacer" }> & {
  place?: Place | (typeof PLACES)[number] | undefined;
};
export interface CanvasConfig extends z.infer<typeof canvasBase> {
  elements: CanvasElement[];
}
/** A part on a canvas: one of a stack's, with its place. */
export const canvasPartSchema: z.ZodType<CanvasElement> = z.lazy(
  () =>
    z.discriminatedUnion("type", [
      iconSchema.extend(onCanvas),
      textSchema.extend(onCanvas),
      shapeSchema.extend(onCanvas),
      sliderSchema.extend(onCanvas),
      subButtonSchema.extend(onCanvas),
      buttonSchema.extend(onCanvas),
      stepperSchema.extend(onCanvas),
      rowSchema.extend(onCanvas),
      listSchema.extend(onCanvas),
      badgeSchema.extend(onCanvas),
      badgesSchema.extend(onCanvas),
      headingSchema.extend(onCanvas),
      pictureSchema.extend(onCanvas),
      graphSchema.extend(onCanvas),
      forecastSchema.extend(onCanvas),
      stackSchema.extend(onCanvas),
      canvasSchema.extend(onCanvas),
      groupSchema.extend(onCanvas),
      tabsSchema.extend(onCanvas),
      haCardSchema.extend(onCanvas),
    ]) as unknown as z.ZodType<CanvasElement>,
);
/** Parts one over another in one card, each pinned to a corner, an edge or the middle. */
export const canvasSchema = canvasBase.extend({
  get elements(): z.ZodArray<z.ZodType<CanvasElement>> {
    return z.array(canvasPartSchema);
  },
});

/** The cards a pop-up holds: what a section takes, except another pop-up. */
const popupCard = z.discriminatedUnion("type", [
  buttonSchema,
  sliderSchema,
  listSchema,
  badgesSchema,
  headingSchema,
  haCardSchema,
  pictureSchema,
  groupSchema,
  stackSchema,
  canvasSchema,
  tabsSchema,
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
  /** Parts side by side in its header, before the close button, as a stack's: a button, say. */
  header: z.array(z.union([stackPart, stackSchema])).optional(),
  show_header: z.boolean().optional(),
  show_close: z.boolean().optional(),
  cards: z.array(popupCard),
  /** Opens when these come to hold. */
  open_when: conditionsSchema.optional(),
  /** Stays open when `open_when` stops holding, which else closes it. */
  stay_open: z.boolean().optional(),
  /**
   * Closes when these come to hold while it is open, however it was opened; never opens it. Already
   * holding when it opens, they wait for the next change.
   */
  close_when: conditionsSchema.optional(),
  /** Closes after this many seconds without a touch or a key. */
  close_after: z.number().min(1).optional(),
  /** Closes after any press inside it. */
  close_inside: z.boolean().optional(),
  /** Closes on a press outside it; on unless false. */
  close_outside: z.boolean().optional(),
  /** Run as it opens, and as it closes. */
  open_action: actionSchema.optional(),
  close_action: actionSchema.optional(),
  /** While these do not hold, it does not open. */
  ...still,
});

const sectionCard = z.discriminatedUnion("type", [
  buttonSchema,
  sliderSchema,
  listSchema,
  badgesSchema,
  headingSchema,
  haCardSchema,
  pictureSchema,
  groupSchema,
  stackSchema,
  canvasSchema,
  tabsSchema,
  popupSchema,
  navBarSchema,
]);

export const sectionSchema = z.strictObject({
  type: z.literal("section"),
  ...still,
  cards: z.array(sectionCard),
});

export const componentSchema = z.discriminatedUnion("type", [
  iconSchema,
  textSchema,
  shapeSchema,
  sliderSchema,
  subButtonSchema,
  buttonSchema,
  stepperSchema,
  rowSchema,
  listSchema,
  badgeSchema,
  badgesSchema,
  headingSchema,
  haCardSchema,
  pictureSchema,
  groupSchema,
  stackSchema,
  canvasSchema,
  dividerSchema,
  spacerSchema,
  graphSchema,
  forecastSchema,
  popupSchema,
  navBarSchema,
  tabsSchema,
  tabSchema,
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
export type ShapeConfig = z.infer<typeof shapeSchema>;
export type TextConfig = z.infer<typeof textSchema>;
export type SliderConfig = z.infer<typeof sliderSchema>;
export type SubButtonConfig = z.infer<typeof subButtonSchema>;
export type ButtonConfig = z.infer<typeof buttonSchema>;
export type SliderOptions = z.infer<typeof sliderOptionsSchema>;
export type StyleConfig = z.infer<typeof styleSchema>;
export type PartAnimation = (typeof ANIMATIONS)[number];
export type ChangeAnimation = (typeof CHANGE_ANIMATIONS)[number];
export type AppearAnimation = (typeof APPEAR_ANIMATIONS)[number];
export type StepperConfig = z.infer<typeof stepperSchema>;
export type RowConfig = z.infer<typeof rowSchema>;
export type ListConfig = z.infer<typeof listSchema>;
export type { EntityFilter } from "./filter";
export { entityFilterSchema };
export type BadgeConfig = z.infer<typeof badgeSchema>;
export type BadgesConfig = z.infer<typeof badgesSchema>;
export type HaCardConfig = z.infer<typeof haCardSchema>;
export type HeadingConfig = z.infer<typeof headingSchema>;
export type SectionConfig = z.infer<typeof sectionSchema>;
export type PopupConfig = z.infer<typeof popupSchema>;
export type DividerConfig = z.infer<typeof dividerSchema>;
export type ForecastConfig = z.infer<typeof forecastSchema>;
export type GraphConfig = z.infer<typeof graphSchema>;
export type SpacerConfig = z.infer<typeof spacerSchema>;
/** A plain gradient for a new picture, until it is given an address or an entity. */
export const SAMPLE_PICTURE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 9'%3E%3ClinearGradient id='g' x2='1' y2='1'%3E%3Cstop stop-color='%23234'/%3E%3Cstop offset='1' stop-color='%23b68'/%3E%3C/linearGradient%3E%3Crect width='16' height='9' fill='url(%23g)'/%3E%3C/svg%3E";

export type PictureConfig = z.infer<typeof pictureSchema>;
export type NavBarConfig = z.infer<typeof navBarSchema>;
export type MenuOptions = z.infer<typeof menuOptionsSchema>;
export type StepperOptions = z.infer<typeof stepperOptionsSchema>;
export type ComponentConfig = z.infer<typeof componentSchema>;
export type ComponentType = ComponentConfig["type"];

export type Level = "part" | "card" | "section";
export const LEVELS: readonly Level[] = ["part", "card", "section"];

export const COMPONENT_LEVEL: Record<ComponentType, Level> = {
  icon: "part",
  text: "part",
  shape: "part",
  slider: "part",
  sub_button: "part",
  stepper: "part",
  row: "part",
  badge: "part",
  divider: "part",
  graph: "part",
  forecast: "part",
  spacer: "part",
  button: "card",
  list: "card",
  badges: "card",
  heading: "card",
  ha_card: "card",
  picture: "card",
  group: "card",
  stack: "card",
  canvas: "card",
  popup: "card",
  nav_bar: "card",
  tabs: "card",
  tab: "part",
  section: "section",
};

/** What can stand in a section: what a slot that accepts `card` takes. */
export const SECTION_CARDS: readonly ComponentType[] = [
  "button",
  "slider",
  "list",
  "badges",
  "heading",
  "ha_card",
  "picture",
  "group",
  "stack",
  "canvas",
  "tabs",
  "popup",
  "nav_bar",
];

export const COMPONENT_SCHEMA: Record<ComponentType, z.ZodType> = {
  icon: iconSchema,
  text: textSchema,
  shape: shapeSchema,
  slider: sliderSchema,
  sub_button: subButtonSchema,
  button: buttonSchema,
  stepper: stepperSchema,
  row: rowSchema,
  list: listSchema,
  badge: badgeSchema,
  badges: badgesSchema,
  heading: headingSchema,
  ha_card: haCardSchema,
  picture: pictureSchema,
  group: groupSchema,
  stack: stackSchema,
  canvas: canvasSchema,
  divider: dividerSchema,
  graph: graphSchema,
  forecast: forecastSchema,
  spacer: spacerSchema,
  popup: popupSchema,
  nav_bar: navBarSchema,
  tabs: tabsSchema,
  tab: tabSchema,
  section: sectionSchema,
};

/** One readable line per problem, each naming the path it is about. */
export function issues(
  error: z.ZodError,
  at = "",
  /** Where a path really is, when what was checked is not quite what is written. */
  written: (path: PropertyKey[]) => PropertyKey[] = (path) => path,
  /** What was checked, so that a line can say what is written there. */
  whole?: unknown,
): string[] {
  return error.issues.map((issue) => {
    const path = [at, ...written(issue.path).map(String)].filter(Boolean).join(".");
    const message =
      componentTypes(issue, typeAt(whole, issue.path)) ?? issue.message + quoteHint(issue);
    return path ? `${path}: ${message}` : message;
  });
}

/**
 * No option has a space in its name: such a key is usually the rest of a value cut at a comma, as
 * `{ description: Lights, fans }` reads in YAML.
 */
const quoteHint = (issue: z.core.$ZodIssue): string =>
  issue.code === "unrecognized_keys" && issue.keys.some((key) => /\s/.test(key))
    ? ". A comma in a value inside { }? Put that value in quotes"
    : "";

function typeAt(whole: unknown, path: PropertyKey[]): unknown {
  let at = whole;
  for (const key of path)
    at =
      typeof at === "object" && at !== null ? (at as Record<PropertyKey, unknown>)[key] : undefined;
  return at;
}

/** Home Assistant's cards that are likely tried as parts. */
const HA_CARDS =
  /^(custom:(?!tangram-).+|alarm-panel|area|button-card|calendar|entit(y|ies)|gauge|glance|(horizontal|vertical)-stack|grid|history-graph|light|logbook|map|markdown|media-control|picture-(entity|glance|elements)|sensor|statistic|statistics-graph|thermostat|tile|todo-list|weather-forecast)$/;

/**
 * A component of a type that is not taken there: the types that are, a tangram among them (a use of
 * one is replaced by what it draws before this check), and how what is written there would go in.
 * An input's type is told from the others the same way.
 */
function componentTypes(issue: z.core.$ZodIssue, type: unknown): string | undefined {
  if (
    issue.code !== "invalid_union" ||
    !("discriminator" in issue) ||
    issue.discriminator !== "type"
  )
    return undefined;
  const options = (issue as { options?: unknown[] }).options;
  if (!Array.isArray(options) || !options.length) return undefined;
  // A type that may be left out has no name of its own in the list.
  const named = options.filter((option) => option !== undefined).map(String);
  const input = named.includes("enum");
  const types = input ? named : [...named, "tangram"];
  const list = `must be one of ${types.slice(0, -1).join(", ")} or ${types.at(-1)}`;
  if (input) return type === undefined ? `${list}: an input is given whole, with its type` : list;
  if (typeof type !== "string") return list;
  if (type.startsWith("custom:tangram-"))
    return `${list}. Inside a card, components are written without custom:tangram- (button, not custom:tangram-button)`;
  if (named.includes("row") && !named.includes("button") && STACK_PARTS.includes(type as never))
    return `${list}. A list holds rows: put a ${type} in a stack`;
  return HA_CARDS.test(type) && named.includes("ha_card")
    ? `${list}. A card of Home Assistant's, or another's, goes in { type: ha_card, card: { type: ${type}, … } }`
    : list;
}
