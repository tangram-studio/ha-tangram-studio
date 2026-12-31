import { describe, expect, it, test } from "vitest";
import { COMPONENT_LEVEL, COMPONENT_SCHEMA, styleSchema } from "../schema/components";
import { expose, getAt, starter, type Path } from "../studio/draft";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { TABS, fieldValue, isPseudo, optionGroups, paramFor, withField } from "./component-form";
import { isNode } from "../schema/check";
import { templatable } from "./map-model";
import { CHILDREN } from "./parts-model";

const SAMPLE: Record<string, unknown> = {
  list: ["one"],
  string: "x",
  boolean: true,
  icon: "mdi:a",
  color: "red",
  text_line: "name",
  conditions: [{ condition: "state", entity: "light.a", state: "on" }],
  action: { action: "none" },
  entity: "light.a",
  area: "kitchen",
};

describe.each(Object.keys(COMPONENT_LEVEL))("%s", (type) => {
  const groups = optionGroups(type, "light.a");

  test("has options, each once", () => {
    const names = groups.flatMap(({ block, fields }) => fields.map((f) => `${block}.${f.name}`));
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names).size).toBe(names.length);
  });

  test("every option that can be a parameter really is one", () => {
    const node = starter(type, "light.a");
    for (const { block, fields } of groups) {
      for (const field of fields) {
        const kind = paramFor(field);
        if (!kind || isPseudo(field, block)) continue;
        const path: Path = block ? [block, field.name] : [field.name];
        const given =
          (field.name === "path" ? "M0 0H1" : undefined) ??
          SAMPLE[String(kind.type)] ??
          (kind.type === "enum" ? (kind.options as string[])[0] : kind.min || 1);
        const exposed = expose({ tangram: "t", render: node }, path, kind);
        expect(getAt(exposed.draft.render, path)).toEqual({ $param: exposed.name });
        const result = resolveInstance(
          { tangram: "t", params: { [exposed.name]: given } },
          { t: { file: "t", definition: exposed.draft } },
        );
        const errors = (result.ok ? [] : result.errors).filter(
          // About the combination, not about the option.
          (e) =>
            !/cannot control|already uses|cannot offer|greater than min|needs an entity|sets a saturation/.test(
              e,
            ),
        );
        expect(errors, `${type} ${path.join(".")}`).toEqual([]);
      }
    }
  });

  test("every option has a form: none is left to YAML", () => {
    for (const { block, fields } of groups)
      for (const field of fields) {
        // Conditions that change options have an editor beside the others.
        const ours = field.as !== undefined || field.name === "when";
        const free = isNode(field.selector?.object) && !field.selector.object.fields;
        expect(ours || !free, `${type} ${block}.${field.name}`).toBe(true);
      }
  });

  test("an option that is offered as a template can be one", () => {
    for (const { block, fields } of groups) {
      if (block === "style" || block === "menu") continue;
      for (const field of fields) {
        if (isPseudo(field, block) || !templatable(field)) continue;
        const node = withField(
          starter(type, "light.a"),
          field,
          { template: "{{ states(entity) }}" },
          block,
        );
        const errors = resolveComponent(node, {});
        const said = errors.ok ? [] : errors.errors;
        const about = said.filter((error) => /template/.test(error));
        expect(about, `${type} ${block}.${field.name}`).toEqual([]);
      }
    }
  });

  test("showing a component's options and putting them back changes nothing", () => {
    const node = starter(type, "light.a");
    for (const { block, fields } of groups) {
      for (const field of fields) {
        const back = withField(node, field, fieldValue(node, field, block), block);
        expect(back, `${block}.${field.name}`).toEqual(node);
      }
    }
  });
});

test("a block is turned on, off and kept", () => {
  const enabled = { name: "enabled", selector: { boolean: {} } };
  const on = withField({ type: "button" }, enabled, true, "slider");
  expect(on.slider).toEqual({});
  expect(withField(on, enabled, false, "slider")).toEqual({ type: "button" });
  const set = { type: "button", slider: { live: true } };
  const off = withField(set, enabled, false, "slider");
  expect(off.slider).toEqual({ enabled: false, live: true });
  expect(withField(off, enabled, true, "slider")).toEqual(set);
});

// Shown elsewhere in the Studio: children in the outline, the size of a card in its own group.
const ELSEWHERE = new Set([
  "type",
  "sub_buttons",
  "bottom",
  "rows",
  "parts",
  "badges",
  "cards",
  "tabs",
  "elements",
  "header",
  "grid_options",
  "style",
  "slider",
  "menu",
  "stepper",
  "commands",
]);
// Asked the other way round in a form: a switch that is on when the option is false.
const SHOWN_AS: Record<string, string> = {
  subtitle: "show_subtitle",
  value: "show_value_line",
  title: "show_title",
};

describe.each(Object.keys(COMPONENT_SCHEMA))("the form of %s", (type) => {
  test("offers every option the component has", () => {
    const schema = COMPONENT_SCHEMA[type as keyof typeof COMPONENT_SCHEMA] as unknown as {
      shape?: Record<string, unknown>;
      def?: {
        in?: { shape?: Record<string, unknown> };
        schema?: { shape?: Record<string, unknown> };
      };
    };
    const shape = schema.shape ?? schema.def?.in?.shape ?? schema.def?.schema?.shape ?? {};
    const offered = new Set(
      // A lock has one of its own.
      ["light.a", "lock.a"].flatMap((entity) =>
        optionGroups(type, entity).flatMap(({ fields }) => fields.map((f) => f.name)),
      ),
    );
    expect(Object.keys(shape).length).toBeGreaterThan(3);
    const missing = Object.keys(shape).filter(
      (key) => !ELSEWHERE.has(key) && !offered.has(key) && !offered.has(SHOWN_AS[key] ?? ""),
    );
    expect(missing).toEqual([]);
  });
});

const shapeOf = (type: string): Record<string, unknown> => {
  const schema = COMPONENT_SCHEMA[type as keyof typeof COMPONENT_SCHEMA] as unknown as {
    shape?: Record<string, unknown>;
    def?: {
      in?: { shape?: Record<string, unknown> };
      schema?: { shape?: Record<string, unknown> };
    };
  };
  return schema.shape ?? schema.def?.in?.shape ?? schema.def?.schema?.shape ?? {};
};
const PART_LISTS = [
  "sub_buttons",
  "bottom",
  "rows",
  "parts",
  "badges",
  "cards",
  "tabs",
  "elements",
  "header",
];

describe.each(Object.keys(COMPONENT_SCHEMA))("the editor of %s", (type) => {
  test("puts every group in a tab, the tabs in order", () => {
    const tabs = optionGroups(type, "light.a").map(({ tab }) => TABS.indexOf(tab!));
    expect(tabs.every((tab) => tab >= 0)).toBe(true);
    expect(tabs).toEqual([...tabs].sort((a, b) => a - b));
  });

  test("edits every list of parts the component holds", () => {
    const lists = Object.keys(shapeOf(type)).filter((key) => PART_LISTS.includes(key));
    expect((CHILDREN[type] ?? []).map(({ key }) => key).sort()).toEqual(lists.sort());
  });
});

test("how a part looks is under Style, everything else under Options", () => {
  const groups = optionGroups("button", "light.a");
  const tabOf = (name: string) =>
    groups.find(({ fields, block }) => !block && fields.some((f) => f.name === name))?.tab;
  expect(tabOf("color")).toBe("look");
  expect(tabOf("overflow")).toBe("look");
  expect(tabOf("entity")).toBe("general");
  expect(tabOf("tap_action")).toBe("general");
  expect(tabOf("when")).toBe("general");
  expect(groups.find(({ block }) => block === "style")?.tab).toBe("look");
  expect(groups.find(({ block }) => block === "slider")?.tab).toBe("general");
});

test.each([
  { type: "button", entity: "light.a", title: "state", subtitle: false, show_icon: false },
  {
    type: "button",
    icon: "mdi:star",
    title: { text: "Hi" },
    subtitle: ["state", { attribute: "x" }],
  },
  { type: "button", entity: "light.a", slider: {}, style: { border_radius: 0 } },
  { type: "button", entity: "light.a", slider: { enabled: false, control: "hue" } },
  {
    type: "button",
    entity: "climate.a",
    icon: { template: "{{ 1 }}" },
    color: { map: { heat: "red" }, default: "grey" },
    tint: true,
    menu: { list: "hvac_modes", show_arrow: false },
    stepper: { step: 0.5, position: "bottom" },
    icon_tap_action: { action: "more-info" },
    when: [{ if: { condition: "available" }, set: { color: "red" } }],
  },
  {
    type: "sub_button",
    icon: "mdi:star",
    show_icon: false,
    background: "transparent",
    width: "fill",
    title: ["name", { template: "{{ 1 }}" }],
    slider: {},
    visibility: [{ condition: "state", state: "heat" }],
  },
])("showing and putting back every option of %j changes nothing", (node) => {
  for (const { block, fields } of optionGroups(node.type, "light.a")) {
    for (const field of fields) {
      const holder = block ? (node as Record<string, unknown>)[block] : node;
      const raw =
        isPseudo(field, block) || typeof holder !== "object"
          ? undefined
          : (holder as Record<string, unknown>)[field.name];
      // As the editors do: a value with something in it is shown whole.
      const value = isNode(raw) ? raw : fieldValue(node, field, block);
      expect(withField(node, field, value, block), `${block}.${field.name}`).toEqual(node);
    }
  }
});

describe("theme and style on every part", () => {
  const themes = [{ value: "sea", label: "Sea" }];
  it.each(Object.keys(COMPONENT_SCHEMA))(
    "%s offers a theme of those registered and every style key",
    (type) => {
      const groups = optionGroups(type, undefined, themes);
      const theme = groups
        .flatMap((g) => g.fields)
        .find((f) => !("block" in f) && f.name === "theme");
      expect(theme?.selector).toMatchObject({
        select: { custom_value: true, options: themes },
      });
      const styled = groups
        .filter((g) => g.block === "style")
        .flatMap((g) => g.fields.map((f) => f.name));
      expect(styled.sort()).toEqual(Object.keys(styleSchema.shape).sort());
      expect(groups.filter((g) => g.block === "style" && !g.more)).toHaveLength(1);
    },
  );
});

describe("a theme's look and its add-ons, apart", () => {
  const themes = [
    { value: "sea", label: "Sea" },
    { value: "small", label: "Small", addOn: true },
    { value: "strong", label: "Strong", addOn: true },
  ];
  const fields = optionGroups("button", undefined, themes).flatMap((group) => group.fields);
  const theme = fields.find(({ name }) => name === "theme")!;
  const addOns = fields.find(({ name }) => name === "add_ons")!;

  it("offers each in a field of its own", () => {
    const values = (field: typeof theme) =>
      (field.selector!.select as { options: { value: string }[] }).options.map((o) => o.value);
    expect(values(theme)).toEqual(["sea"]);
    expect(values(addOns)).toEqual(["small", "strong"]);
  });

  it("shows them", () => {
    expect(fieldValue({ theme: "sea" }, theme)).toBe("sea");
    expect(fieldValue({ theme: "small" }, theme)).toBeUndefined();
    expect(fieldValue({ theme: ["sea", "small"] }, theme)).toBe("sea");
    expect(fieldValue({ theme: ["sea", "small"] }, addOns)).toEqual(["small"]);
    expect(fieldValue({}, addOns)).toEqual([]);
  });

  it("changes one and keeps the other", () => {
    expect(withField({}, theme, "sea")).toEqual({ theme: "sea" });
    expect(withField({ theme: "small" }, theme, "sea")).toEqual({ theme: ["sea", "small"] });
    expect(withField({ theme: ["sea", "small"] }, theme, "pill")).toEqual({
      theme: ["pill", "small"],
    });
    expect(withField({ theme: ["sea", "small"] }, theme, "")).toEqual({ theme: "small" });
    expect(withField({ theme: "sea" }, theme, undefined)).toEqual({});
    expect(withField({ theme: "sea" }, addOns, ["small", "strong"])).toEqual({
      theme: ["sea", "small", "strong"],
    });
    expect(withField({ theme: ["sea", "small"] }, addOns, [])).toEqual({ theme: "sea" });
    expect(withField({ theme: "small" }, addOns, [])).toEqual({});
  });

  it("keeps a parameter for the look", () => {
    const look = { $param: "look" };
    expect(withField({ theme: look }, addOns, ["small"])).toEqual({ theme: [look, "small"] });
  });
});

test("a button of what is switched on and off is tinted unless set", () => {
  const tint = (entity?: string) =>
    optionGroups("button", entity)
      .flatMap(({ fields }) => fields)
      .find(({ name }) => name === "tint")!;
  const button = { type: "button" };
  expect(fieldValue(button, tint("light.a"))).toBe(true);
  expect(fieldValue({ ...button, tint: false }, tint("light.a"))).toBe(false);
  expect(fieldValue(button, tint("sensor.a"))).toBeUndefined();
  expect(fieldValue(button, tint())).toBeUndefined();
  expect(withField(button, tint("switch.a"), false)).toEqual({ ...button, tint: false });
  expect(withField({ ...button, tint: false }, tint("switch.a"), true)).toEqual(button);
  expect(withField(button, tint("sensor.a"), true)).toEqual({ ...button, tint: true });
});
