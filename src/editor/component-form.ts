import { isNode, isTemplate, type Node } from "../schema/check";
import { isMap } from "../ha/maps";
import {
  ANIMATIONS,
  STACK_ALIGNS,
  TABS_BARS,
  TABS_REMEMBER,
  FORECAST_TYPES,
  STACK_DIRECTIONS,
  SUB_BUTTON_LAYOUTS,
  type ComponentType,
} from "../schema/components";
import {
  line,
  pairs,
  picture,
  STYLE_GROUPS,
  badgeForm,
  buttonForm,
  choice,
  color,
  menuForm,
  sliderForm,
  themeFields,
  stepperForm,
  type Field,
} from "./forms";
import { clean } from "./lines";
import { splitTheme, withAddOns, withLook, type ThemeChoice } from "../tangram/themes";

// The options of every component, for the Studio, which shows its children separately.

/** The editor shows options in four tabs. */
export const TABS = ["general", "actions", "conditions", "look"] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABELS: Record<Tab, string> = {
  general: "General",
  actions: "Actions",
  conditions: "Conditions",
  look: "Appearance",
};

export interface OptionGroup {
  title: string;
  /** Which tab it is in; set by `optionGroups`. */
  tab?: Tab;
  /** The block these options are in, or none for the component's own. */
  block?: "style" | "slider" | "menu" | "stepper" | "commands";
  /** Its title among the other groups of the same heading: "Card" for "Style: Card". */
  short?: string;
  /** A later group of a block shown in several: the block as a whole is offered in its first. */
  more?: boolean;
  fields: Field[];
}

const text = (name: string): Field => ({ name, selector: { text: {} } });
const bool = (name: string): Field => ({ name, selector: { boolean: {} } });
const icon = (name: string): Field => ({ name, selector: { icon: {} } });
const conditionsOf = (name: string): Field => ({
  name,
  as: "conditions",
  selector: { object: {} },
});
const maker = (name: string): Field => ({ name, as: "maker", selector: { object: {} } });
const entity: Field = { name: "entity", selector: { entity: {} } };
const actions = (...names: string[]): OptionGroup => ({
  title: "Actions",
  fields: names.map((name) => ({ name, selector: { ui_action: {} } })),
});
const PRESSES = ["tap_action", "hold_action", "double_tap_action"];
/** A lock's presses can ask for its code; for no entity yet, or one of a parameter, it may be a lock. */
const withCode = (group: OptionGroup, domain: string | undefined): OptionGroup =>
  domain === undefined || domain === "lock"
    ? { ...group, fields: [...group.fields, bool("ask_code")] }
    : group;
const conditions = (extra: Field[] = []): OptionGroup => ({
  title: "Conditions",
  fields: [
    ...extra,
    bool("hidden"),
    conditionsOf("visibility"),
    { name: "when", selector: { object: {} } },
  ],
});
const iconFields = [
  entity,
  icon("icon"),
  color("color"),
  picture,
  { ...bool("state_color"), on: true },
  { ...bool("light_color"), on: true },
];
// A list's rows are not state coloured unless asked, as Home Assistant's entities card.
const rowIconFields = [
  entity,
  icon("icon"),
  color("color"),
  picture,
  bool("state_color"),
  { ...bool("light_color"), on: true },
];
const animation = (name: string): Field => ({ name, selector: choice([...ANIMATIONS]) });
const px = (name: string): Field => ({
  name,
  selector: { number: { mode: "box", min: 1, unit_of_measurement: "px" } },
});
const options = (fields: Field[]): Field[] => fields.filter(({ name }) => name !== "enabled");

/** Flat lists of fields; groups inside a form become part of the list. */
const flat = (fields: Field[]): Field[] =>
  fields.flatMap((field) =>
    field.schema && field.flatten !== false ? flat(field.schema) : [field],
  );

/** How a part looks rather than what it shows or does. */
const LOOK = new Set([
  "theme",
  "color",
  "light_color",
  "icon_animation",
  "animation",
  "layout",
  "icon_position",
  "tint",
  "background",
  "show_background",
  "fill_width",
  "width",
  "height",
  "subtitle_animation",
  "scroll_text",
  "value_color",
  "wrap",
  "frame",
  "align",
  "sub_rows",
  "sub_position",
]);

function tabOf(group: OptionGroup): Tab {
  if (group.title === "Actions") return "actions";
  if (group.title === "Conditions") return "conditions";
  if (group.block === "style" || group.title === "Size and layout") return "look";
  return "general";
}

/** The options of a component, each group in its tab, the tabs in order. */
export function optionGroups(
  type: string,
  entityId?: string,
  themes: readonly ThemeChoice[] = [],
): OptionGroup[] {
  const groups: OptionGroup[] = [];
  // Every part takes a theme, of this library's or of Home Assistant, and a style (lookGroups).
  const appearance: OptionGroup = { title: "Appearance", fields: [], tab: "look" };
  for (const group of groupsOf(type, entityId)) {
    const tab = tabOf(group);
    if (tab !== "general" || group.block) {
      groups.push({ ...group, tab });
      continue;
    }
    // A group of the component's own options: how it looks goes to Appearance.
    const look = group.fields.filter(({ name }) => LOOK.has(name));
    const rest = group.fields.filter(({ name }) => !LOOK.has(name));
    if (rest.length) groups.push({ ...group, fields: rest, tab });
    appearance.fields.push(...look);
  }
  groups.push(...lookGroups(themes, appearance.fields));
  // How it looks first in Appearance, then the rest.
  const order = (g: OptionGroup) =>
    TABS.indexOf(g.tab!) * 2 + (g.tab === "look" && g.title !== "Appearance" ? 1 : 0);
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => order(a.group) - order(b.group) || a.index - b.index)
    .map(({ group }) => group);
}

/**
 * What every part, and every use of a tangram, takes to look as wanted: a theme, and a style with
 * every theme variable, in the Theming page's groups.
 */
export const lookGroups = (
  themes: readonly ThemeChoice[],
  appearance: Field[] = [],
): OptionGroup[] => [
  { title: "Appearance", tab: "look", fields: [...appearance, ...themeFields(themes)] },
  ...STYLE_GROUPS.map(({ label, fields }, index): OptionGroup => ({
    title: `Style: ${label}`,
    short: label,
    tab: "look",
    block: "style",
    ...(index > 0 && { more: true }),
    fields,
  })),
];

function groupsOf(type: string, entityId?: string): OptionGroup[] {
  const domain = entityId?.split(".")[0];
  switch (type as ComponentType) {
    case "button": {
      const form = buttonForm(entityId);
      const own = form.filter((f) => !f.title && f.name !== "");
      const groups: OptionGroup[] = [
        { title: "Content", fields: flat([...own, ...form.filter((f) => f.type === "grid")]) },
      ];
      for (const field of form.filter((f) => f.type === "expandable")) {
        if (!field.schema) continue;
        if (field.title === "Sub-buttons") {
          // The sub-buttons themselves are parts of their own; how they are laid out is the button's.
          groups[0]!.fields.push(
            ...field.schema.filter((f) => f.name === "sub_rows" || f.name === "sub_position"),
          );
          continue;
        }
        const block = field.name as OptionGroup["block"] | "";
        groups.push({
          title: field.title!,
          ...(block && { block }),
          fields: field.title === "Conditions" ? conditions().fields : flat(field.schema),
        });
      }
      return groups;
    }
    case "sub_button":
      return [
        {
          title: "Content",
          fields: [
            ...iconFields,
            animation("icon_animation"),
            text("name"),
            line("title"),
            bool("show_icon"),
            bool("show_background"),
            color("background"),
            bool("tint"),
            bool("disabled"),
            bool("with_parent"),
          ],
        },
        {
          title: "Size and layout",
          fields: [
            { name: "icon_position", selector: choice([...SUB_BUTTON_LAYOUTS]) },
            bool("fill_width"),
            px("width"),
            px("height"),
          ],
        },
        { title: "Slider", block: "slider", fields: sliderForm(domain) },
        { title: "Menu", block: "menu", fields: menuForm(domain) },
        conditions(),
        withCode(actions(...PRESSES), domain),
      ];
    case "icon":
      return [
        { title: "Content", fields: [...iconFields, animation("animation"), badgeForm("badge")] },
        conditions(),
        actions(...PRESSES),
      ];
    case "text":
      return [
        { title: "Content", fields: [entity, text("name"), line("title"), line("subtitle")] },
        conditions(),
      ];
    case "slider":
      return [
        {
          title: "Content",
          fields: [
            entity,
            text("name"),
            color("color"),
            bool("disabled"),
            ...options(sliderForm(domain)).filter(({ name }) => name !== "value_position"),
            { name: "value_position", selector: choice(["end", "start"]) },
            bool("frame"),
          ],
        },
        conditions(),
      ];
    case "stepper":
      return [
        {
          title: "Content",
          fields: [
            entity,
            text("name"),
            bool("disabled"),
            ...options(stepperForm(domain)).filter(({ name }) => name !== "position"),
          ],
        },
        conditions(),
      ];
    case "row":
      return [
        {
          title: "Content",
          fields: [
            ...rowIconFields,
            animation("icon_animation"),
            text("name"),
            line("title"),
            { ...bool("input"), on: true },
            { name: "confirmation", as: "confirmation", selector: { object: {} } },
            line("subtitle"),
            bool("show_value_line"),
            line("value"),
            color("value_color"),
            { name: "bullet", as: "address", selector: { boolean: {} } },
            color("bullet_color"),
            bool("show_icon"),
            bool("wrap"),
            bool("disabled"),
          ],
        },
        conditions(),
        actions(...PRESSES),
      ];
    case "list":
      return [
        {
          title: "Content",
          fields: [
            bool("disabled"),
            maker("rows_from"),
            { name: "visible_rows", selector: { number: { min: 1, mode: "box" } } },
            { name: "bullet", as: "address", selector: { boolean: {} } },
            color("bullet_color"),
            bool("frame"),
          ],
        },
        conditions(),
      ];
    case "badges":
      return [
        {
          title: "Content",
          fields: [
            { name: "align", selector: choice(["start", "center", "end", "justify"]) },
            bool("bar"),
            { name: "highlight", selector: choice(["current", "none"]) },
            { name: "sort", selector: choice(["last_changed"]) },
            maker("badges_from"),
          ],
        },
        conditions(),
      ];
    case "badge":
      return [
        {
          title: "Content",
          fields: [
            ...iconFields,
            animation("icon_animation"),
            text("name"),
            line("subtitle"),
            bool("show_title"),
            line("title"),
            bool("show_icon"),
            color("background"),
            bool("tint"),
            bool("disabled"),
          ],
        },
        { title: "Menu", block: "menu", fields: menuForm(domain) },
        conditions(),
        actions(...PRESSES),
      ];
    case "ha_card":
      return [
        { title: "Card", fields: [{ name: "card", as: "card", selector: { object: {} } }] },
        conditions(),
      ];
    case "popup":
      return [
        {
          title: "Pop-up",
          fields: [
            text("hash"),
            { ...bool("show_header"), on: true },
            { ...bool("show_close"), on: true },
            {
              name: "close_after",
              selector: { number: { mode: "box", min: 1, unit_of_measurement: "s" } },
            },
            bool("close_inside"),
            { ...bool("close_outside"), on: true },
          ],
        },
        actions("open_action", "close_action"),
        conditions([
          conditionsOf("trigger"),
          { ...bool("trigger_close"), on: true },
          conditionsOf("close_when"),
        ]),
      ];
    case "picture":
      return [
        {
          title: "Picture",
          fields: [
            entity,
            text("image"),
            { name: "camera_view", selector: choice(["auto", "live"]) },
            text("aspect_ratio"),
            { name: "fit_mode", selector: choice(["cover", "contain", "fill"]) },
            pairs("state_filter", "State", text("filter"), "states"),
            { name: "filter_entity", selector: { entity: {} } },
            { name: "info_entity", selector: { entity: {} } },
            bool("progress"),
            bool("frame"),
          ],
        },
        actions(...PRESSES),
        conditions(),
      ];
    case "heading":
      return [
        {
          title: "Heading",
          fields: [
            line("title"),
            icon("icon"),
            { name: "heading_style", selector: choice(["title", "subtitle", "card"]) },
            { name: "line", selector: { boolean: {} } },
            entity,
            text("name"),
          ],
        },
        actions(...PRESSES),
        conditions(),
      ];
    case "group":
      return [{ title: "Content", fields: [maker("cards_from")] }, conditions()];
    case "tabs":
      return [
        {
          title: "Tabs",
          fields: [
            text("default"),
            { name: "remember", selector: choice([...TABS_REMEMBER]) },
            bool("swipe"),
            { name: "position", selector: choice(["top", "bottom"]) },
            { name: "bar", selector: choice([...TABS_BARS]) },
          ],
        },
        conditions(),
      ];
    case "tab":
      return [
        {
          title: "Tab",
          fields: [
            text("name"),
            icon("icon"),
            color("color"),
            badgeForm("icon_badge"),
            maker("cards_from"),
          ],
        },
        // A tab's cards are its tabs card's: it takes no `when`, theme or style of its own.
        { title: "Conditions", fields: [bool("hidden"), conditionsOf("visibility")] },
      ];
    case "nav_bar":
      return [
        {
          title: "Nav bar",
          fields: [
            { name: "highlight", selector: choice(["current", "none"]) },
            { name: "sort", selector: choice(["last_changed"]) },
          ],
        },
        conditions(),
      ];
    case "stack":
      return [
        {
          title: "Stack",
          fields: [
            { name: "direction", selector: choice([...STACK_DIRECTIONS]) },
            {
              name: "gap",
              selector: { number: { min: 0, max: 48, mode: "box", unit_of_measurement: "px" } },
            },
            { name: "align", selector: choice([...STACK_ALIGNS]) },
            bool("frame"),
          ],
        },
        conditions(),
      ];
    case "forecast":
      return [
        {
          title: "Content",
          fields: [
            entity,
            { name: "forecast_type", selector: choice([...FORECAST_TYPES]) },
            { name: "forecast_slots", selector: { number: { min: 1, mode: "box" } } },
          ],
        },
        conditions(),
        actions(...PRESSES),
      ];
    case "graph":
      return [
        {
          title: "Content",
          fields: [
            entity,
            { name: "hours_to_show", selector: { number: { min: 1, mode: "box" } } },
            { name: "detail", selector: { number: { min: 1, max: 2, mode: "box" } } },
            color("color"),
            {
              name: "limits",
              as: "group",
              type: "expandable",
              title: "Limits",
              flatten: false,
              schema: ["min", "max"].map((name) => ({
                name,
                selector: { number: { mode: "box", step: "any" } },
              })),
            },
          ],
        },
        conditions(),
      ];
    case "section":
    case "divider":
    case "spacer":
      return [conditions()];
    default:
      return [];
  }
}

/** Cards in a section also say how much room they take. */
export const PLACE: OptionGroup = {
  title: "Size in the section",
  fields: [
    { name: "columns", selector: { number: { min: 1, max: 12, mode: "slider" } } },
    { name: "rows", selector: { number: { min: 1, max: 12, mode: "box" } } },
  ],
};

/** The cards that a part of a section can be used as on its own. */
const CARDS = new Set(["button", "list", "badges", "badge"]);

/** A card of a section tangram as a dashboard would have it, with the size it asks for. */
export function cardConfig(node: Node): Node {
  if (node.type === "ha_card" && isNode(node.card)) {
    return { ...node.card, ...(isNode(node.grid_options) && { grid_options: node.grid_options }) };
  }
  if (node.type === "tangram") return { ...node, type: "custom:tangram-card" };
  const type = CARDS.has(String(node.type)) ? String(node.type) : "button";
  return { ...node, type: `custom:tangram-${type}` };
}

// What each option is, so that it can be handed to a parameter.
const COLORS = new Set(["color", "background", "border_color", "icon_background", "slider_color"]);

/** The parameter that can stand for an option, or undefined if none can. */
export function paramFor(field: Field, value?: unknown): Node | undefined {
  const { name, selector = {} } = field;
  // A list, such as a theme and its add-ons, is not one value.
  if (isTemplate(value) || isMap(value) || Array.isArray(value)) return undefined;
  if (name === "entity") return { type: "entity" };
  if (field.as === "conditions") return { type: "conditions" };
  if (field.as === "line") return { type: "line" };
  if (field.as && field.as !== "address" && field.as !== "sides") return undefined;
  if (COLORS.has(name) || "ui_color" in selector) return { type: "color" };
  if ("ui_action" in selector) return { type: "action" };
  if ("area" in selector) return { type: "area" };
  if ("icon" in selector) return { type: "icon" };
  if ("boolean" in selector) return { type: "boolean" };
  if (isNode(selector.text))
    return selector.text.multiple === true
      ? { type: "list", of: { type: "string" } }
      : { type: "string" };
  // A choice that also takes any value typed in, such as a theme's name.
  if (isNode(selector.select) && selector.select.custom_value === true) return { type: "string" };
  if (isNode(selector.number)) {
    const { min, max } = selector.number;
    return {
      type: "number",
      ...(typeof min === "number" && { min }),
      ...(typeof max === "number" && { max }),
    };
  }
  // A parameter is one value, so a choice of several has none.
  if (
    isNode(selector.select) &&
    Array.isArray(selector.select.options) &&
    !selector.select.multiple
  ) {
    return {
      type: "enum",
      options: selector.select.options.map((o: unknown) => (isNode(o) ? o.value : o)),
    };
  }
  return undefined;
}

const PSEUDO: Record<string, string | undefined> = {
  show_subtitle: "subtitle",
  show_value_line: "value",
  show_title: "title",
};
const BLOCKS = new Set(["slider", "menu", "stepper", "commands"]);

/** Toggles that are on unless set; a form shows an absent one as off. */
export function onUnlessSet(field: Field): boolean {
  if (!("boolean" in (field.selector ?? {}))) return false;
  if (field.on) return true;
  return ["show_icon", "show_background", "haptic", "show_arrow"].includes(field.name);
}

/** Not an option of its own but a way to set one; it cannot be handed to a parameter. */
export const isPseudo = (field: Field, block?: string): boolean =>
  field.name in PSEUDO ||
  field.name === "add_ons" ||
  (field.name === "enabled" && BLOCKS.has(block ?? ""));

/** The option a field writes: the add-ons are part of `theme`. */
export const optionOf = ({ name }: Field): string => (name === "add_ons" ? "theme" : name);

/** The value of an option as its form field shows it. */
export function fieldValue(node: Node, field: Field, block?: string): unknown {
  const { name } = field;
  if (PSEUDO[name]) return node[PSEUDO[name]] !== false;
  if (field.addOns) {
    const { look, addOns } = splitTheme(node.theme, field.addOns);
    return name === "theme" ? look : addOns;
  }
  const holder = block ? node[block] : node;
  if (isPseudo(field, block)) return isNode(holder) && holder.enabled !== false;
  const value = isNode(holder) ? holder[name] : undefined;
  return value === undefined && onUnlessSet(field) ? true : value;
}

/** The component with an option set to what its form field now says. */
export function withField(node: Node, field: Field, value: unknown, block?: string): Node {
  const { name } = field;
  if (PSEUDO[name]) {
    const key = PSEUDO[name];
    // On: the line comes back as it was, or as the default when it was off.
    if (value !== false) return node[key] === false ? put(node, key, undefined) : node;
    return put(node, key, false);
  }
  if (field.addOns) {
    // Written as YAML, it is the whole of it.
    if (name === "theme" && isNode(value)) return put(node, name, value);
    const next =
      name === "theme"
        ? withLook(node.theme, value, field.addOns)
        : withAddOns(node.theme, (value ?? []) as string[], field.addOns);
    return put(node, "theme", next);
  }
  if (block && isPseudo(field, block)) {
    const rest = without(isNode(node[block]) ? node[block] : {}, "enabled");
    if (value === true) return { ...node, [block]: rest };
    return put(node, block, Object.keys(rest).length ? { enabled: false, ...rest } : undefined);
  }
  let next = field.schema && isNode(value) ? clean(value) : value;
  if (field.as === "line") {
    // No items says nothing new about a line that is switched off.
    const own = block ? undefined : node[name];
    if (next === undefined && own === false) return node;
  } else if (value === "" || value === null) next = undefined;
  else if (Array.isArray(value) && value.length === 0) next = undefined;
  else if (isNode(value) && Object.keys(value).length === 0) next = undefined;
  else if (value === true && onUnlessSet(field)) next = undefined;
  if (!block) return put(node, name, next);
  if (next === undefined && !isNode(node[block])) return node;
  const holder = put(isNode(node[block]) ? node[block] : {}, name, next);
  // An empty style says nothing, but an empty slider is a slider.
  const gone = (block === "style" || block === "grid_options") && Object.keys(holder).length === 0;
  return put(node, block, gone ? undefined : holder);
}

const without = (node: Node, key: string): Node =>
  Object.fromEntries(Object.entries(node).filter(([name]) => name !== key));

function put(node: Node, key: string, value: unknown): Node {
  return value === undefined ? without(node, key) : { ...node, [key]: value };
}
