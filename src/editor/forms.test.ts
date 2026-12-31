import { tangramOf } from "../studio/from-card";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { expect, it } from "vitest";
import { buttonSchema, sliderOptionsSchema, styleSchema } from "../schema/components";
import { definitionSchema } from "../schema/tangram";
import {
  STYLE_FORM,
  buttonForm,
  fromTemplateText,
  paramsForm,
  sliderForm,
  type Field,
} from "./forms";
import { withDefaults, withParam } from "./defaults";
import { clean } from "./lines";

const names = (fields: Field[]): string[] =>
  fields.flatMap((f) => (f.name ? [f.name] : names(f.schema ?? [])));

// Home Assistant's own editor has these.
const OF_HOME_ASSISTANT = ["visibility", "grid_options"];
// Parts of their own, edited as lists.
const PARTS = ["sub_buttons", "bottom"];
// Every part's, in the Style tab (lookGroups, and how it moves).
const LOOK = ["theme", "style", "animation", "change_animation", "appear_animation", "css"];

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
    title: { type: "text_line", default: { text: "A", italic: true } },
  };
  const given = { style: { border_radius: 2 } };
  const shown = withDefaults(declared, given);
  expect(shown).toMatchObject({ style: { padding: 4, border_radius: 2 }, n: 1 });
  const style = { padding: 4, border_radius: 2, icon_size: 9 };
  expect(withParam(declared, given, "style", style)).toEqual({
    style: { border_radius: 2, icon_size: 9 },
  });
  expect(withParam(declared, given, "n", 1)).toEqual(given);
  expect(withParam(declared, given, "n", 2)).toEqual({ ...given, n: 2 });
  expect(withParam(declared, { n: 2 }, "n", undefined)).toEqual({});
  // Anything else is one value: what is like the default in it stays in it.
  expect(withParam(declared, {}, "title", { text: "B", italic: true })).toEqual({
    title: { text: "B", italic: true },
  });
  expect(withParam(declared, {}, "n", { map: {}, default: 1 })).toEqual({
    n: { map: {}, default: 1 },
  });
});

it("shows toggles that are on unless set as on, and saves turning them off", () => {
  const declared = { slider: { type: "slider" } };
  const shown = withDefaults(declared, {});
  expect(shown).toEqual({ slider: { enabled: true, haptic: true, free: true } });
  expect(withParam(declared, {}, "slider", shown.slider)).toEqual({});
  expect(withParam(declared, {}, "slider", { enabled: false, haptic: true })).toEqual({
    slider: { enabled: false },
  });
  expect(withParam(declared, { slider: {} }, "slider", shown.slider)).toEqual({ slider: {} });
});

it("a button made a tangram looks the same, and keeps its place", () => {
  const config = {
    type: "custom:tangram-button",
    entity: "light.a",
    slider: {},
    style: { padding: 4 },
    grid_options: { columns: 12 },
  };
  const { draft, params } = tangramOf(config, "mine");
  expect(JSON.stringify(draft)).not.toContain("grid_options");
  const made = resolveInstance(
    { tangram: "mine", params },
    { mine: { file: "mine", definition: draft } },
  );
  expect(made).toEqual(
    resolveComponent(
      { entity: config.entity, slider: {}, style: config.style, type: "button" },
      {},
    ),
  );
});

it("gives a template's text back as a template, and none once emptied", () => {
  expect(fromTemplateText("{{ 1 }}")).toEqual({ template: "{{ 1 }}" });
  expect(fromTemplateText("")).toBeUndefined();
});
