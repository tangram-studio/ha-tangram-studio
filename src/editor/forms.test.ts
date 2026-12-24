import { tangramFrom } from "./button-editor";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { describe, expect, it } from "vitest";
import { buttonSchema, sliderOptionsSchema, styleSchema } from "../schema/components";
import { definitionSchema } from "../schema/tangram";
import {
  STYLE_FORM,
  buttonForm,
  fromTemplateText,
  fromTemplateTexts,
  paramsForm,
  sliderForm,
  templateTexts,
  withTemplates,
  type Field,
} from "./forms";
import { changed, withDefaults } from "./defaults";
import { clean } from "./lines";

const names = (fields: Field[]): string[] =>
  fields.flatMap((f) => (f.name ? [f.name] : names(f.schema ?? [])));

// Home Assistant's own editor has these.
const OF_HOME_ASSISTANT = ["visibility", "grid_options"];
// Parts of their own, edited as lists.
const PARTS = ["sub_buttons", "bottom"];
// Every part's, in the Appearance tab (lookGroups).
const LOOK = ["theme", "style"];

it("offers every style option, and only options that exist", () => {
  expect(names(STYLE_FORM).sort()).toEqual(Object.keys(styleSchema.shape).sort());
  expect(names(sliderForm()).sort()).toEqual(Object.keys(sliderOptionsSchema.shape).sort());
  const offered = names(buttonForm("lock.a")).filter((name) => name !== "show_subtitle");
  expect([...offered, "type"].sort()).toEqual(
    Object.keys(buttonSchema.shape)
      .filter((key) => ![...OF_HOME_ASSISTANT, ...PARTS, ...LOOK].includes(key))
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
  expect(shown).toEqual({ slider: { enabled: true, haptic: true, free: true } });
  expect(changed(shown, {}, shown)).toEqual({});
  expect(changed({ slider: { enabled: false, haptic: true } }, {}, shown)).toEqual({
    slider: { enabled: false },
  });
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

describe("templates in a form", () => {
  const fields: Field[] = [
    { name: "icon", selector: { icon: {} } },
    { name: "name", selector: { text: {} } },
    { name: "", type: "expandable", schema: [{ name: "color", selector: { text: {} } }] },
  ];
  const data = { icon: { template: "{{ 'mdi:lamp' }}" }, name: "Lamp", color: { template: "red" } };

  it("edits a template in Home Assistant's template editor, as its text", () => {
    const shown = withTemplates(fields, data);
    expect(shown[0]!.selector).toEqual({ template: {} });
    expect(shown[1]!.selector).toEqual({ text: {} });
    expect(shown[2]!.schema![0]!.selector).toEqual({ template: {} });
    expect(templateTexts(fields, data)).toEqual({
      icon: "{{ 'mdi:lamp' }}",
      name: "Lamp",
      color: "red",
    });
  });

  it("gives the text back as a template, and none once emptied", () => {
    expect(
      fromTemplateTexts(fields, data, { icon: "{{ 'mdi:sofa' }}", name: "Sofa", color: " " }),
    ).toEqual({ icon: { template: "{{ 'mdi:sofa' }}" }, name: "Sofa" });
    expect(fromTemplateText("{{ 1 }}")).toEqual({ template: "{{ 1 }}" });
    expect(fromTemplateText("")).toBeUndefined();
  });
});
