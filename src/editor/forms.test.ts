import { tangramFrom } from "./button-editor";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { expect, it } from "vitest";
import { buttonSchema, sliderOptionsSchema, styleSchema } from "../schema/components";
import { definitionSchema } from "../schema/tangram";
import { STYLE_FORM, buttonForm, withTemplates, paramsForm, sliderForm, type Field } from "./forms";
import { changed, withDefaults } from "./defaults";
import { buttonFromForm, buttonToForm, clean } from "./lines";

const names = (fields: Field[]): string[] =>
  fields.flatMap((f) => (f.name ? [f.name] : names(f.schema ?? [])));

// Home Assistant's own editor has these.
const OF_HOME_ASSISTANT = ["visibility", "grid_options"];

it("offers every style option, and only options that exist", () => {
  expect(names(STYLE_FORM).sort()).toEqual(Object.keys(styleSchema.shape).sort());
  expect(names(sliderForm()).sort()).toEqual(Object.keys(sliderOptionsSchema.shape).sort());
  const offered = names(buttonForm("light.a")).filter((name) => name !== "show_subtitle");
  expect([...offered, "type"].sort()).toEqual(
    Object.keys(buttonSchema.shape)
      .filter((key) => !OF_HOME_ASSISTANT.includes(key))
      .sort(),
  );
});

it("makes a field for each parameter", () => {
  const definition = definitionSchema.parse({
    tangram: "a",
    level: "card",
    params: {
      light: { type: "entity", domain: "light", required: true },
      radius: { type: "number" },
    },
    render: { type: "button" },
  });
  expect(paramsForm(definition)).toEqual([
    { name: "light", required: true, selector: { entity: { filter: { domain: "light" } } } },
    { name: "radius", required: false, selector: { number: { step: "any", mode: "box" } } },
  ]);
});

it("drops cleared values but keeps false and zero", () => {
  expect(clean({ a: "", b: undefined, c: false, d: 0, e: null })).toEqual({
    c: false,
    d: 0,
  });
});

it.each([
  { entity: "light.a" },
  { entity: "light.a", title: "state", subtitle: false, show_icon: false },
  { icon: "mdi:star", title: { text: "Hi" }, subtitle: ["state", { attribute: "x" }] },
  { entity: "light.a", slider: {}, style: { border_radius: 0 } },
  { entity: "light.a", slider: { enabled: false, control: "hue" } },
  {
    entity: "light.a",
    sub_buttons: [
      {
        icon: "mdi:star",
        show_icon: false,
        content: ["name", { template: "{{ 1 }}" }],
        slider: {},
      },
      { type: "tangram", tangram: "a", params: { content: "x" } },
    ],
  },
])("leaves a configuration as it was after a form round trip: %j", (config) => {
  expect(buttonFromForm(buttonToForm(config))).toEqual(config);
});

it("saves only what differs from a tangram's defaults, per block option", () => {
  const declared = {
    style: { type: "style", default: { padding: 4 } },
    n: { type: "number", default: 1 },
  };
  const shown = withDefaults(declared, { style: { border_radius: 2 } });
  expect(shown).toEqual({ style: { padding: 4, border_radius: 2 }, n: 1 });
  const edited = { ...shown, style: { padding: 4, border_radius: 2, icon_size: 9 } };
  expect(changed(edited, { style: { border_radius: 2 } }, shown)).toEqual({
    style: { border_radius: 2, icon_size: 9 },
  });
});

it("shows toggles that are on unless set as on, and saves turning them off", () => {
  const declared = { slider: { type: "slider" } };
  const shown = withDefaults(declared, {});
  expect(shown).toEqual({ slider: { enabled: true, haptic: true } });
  expect(changed(shown, {}, shown)).toEqual({});
  expect(changed({ slider: { enabled: false, haptic: true } }, {}, shown)).toEqual({
    slider: { enabled: false },
  });
});

it("keeps menus, conditions, templates and the rest through the form", () => {
  const config = {
    type: "custom:tangram-button",
    entity: "climate.a",
    icon: { template: "{{ 1 }}" },
    tint: true,
    menu: { list: "hvac_modes", show_arrow: false },
    stepper: { step: 0.5, position: "bottom" },
    icon_tap_action: { action: "more-info" },
    visibility: [{ condition: "available" }],
    when: [{ if: { condition: "available" }, set: { color: "red" } }],
    sub_buttons: [
      {
        entity: "climate.a",
        show_background: false,
        menu: {},
        visibility: [{ condition: "state", state: "heat" }],
      },
    ],
  };
  expect(buttonFromForm(buttonToForm(config))).toEqual(config);
  expect(buttonFromForm(buttonToForm({ entity: "climate.a" }))).toEqual({ entity: "climate.a" });
});

it("edits an option that is a template as YAML", () => {
  const data = buttonToForm({ entity: "light.a", icon: { template: "x" } });
  const find = (fields: Field[], name: string): Field | undefined =>
    fields.flatMap((f) => [f, ...(f.schema ?? [])]).find((f) => f.name === name);
  const form = withTemplates(buttonForm("light.a"), data);
  expect(find(form, "icon")?.selector).toEqual({ object: {} });
  expect(find(form, "name")?.selector).toEqual({ text: {} });
});

it("a button made a tangram looks the same, and keeps its place", () => {
  const config = {
    type: "custom:tangram-button",
    entity: "light.a",
    slider: {},
    style: { padding: 4 },
    grid_options: { columns: 12 },
  };
  const { draft, params } = tangramFrom(config, "mine");
  expect(JSON.stringify(draft)).not.toContain("grid_options");
  const made = resolveInstance(
    { tangram: "mine", ...params },
    { mine: { file: "mine", definition: draft } },
  );
  expect(made).toEqual(
    resolveComponent(
      { entity: config.entity, slider: {}, style: config.style, type: "button" },
      {},
    ),
  );
});
