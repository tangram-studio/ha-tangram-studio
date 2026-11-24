import { expect, it } from "vitest";
import { buttonSchema, styleSchema } from "../schema/components";
import { definitionSchema } from "../schema/tangram";
import { BUTTON_FORM, STYLE_FORM, paramsForm, withoutEmpty, type Field } from "./forms";

const names = (fields: Field[]): string[] =>
  fields.flatMap((f) => (f.name ? [f.name] : names(f.schema ?? [])));

it("offers every style option, and only options that exist", () => {
  expect(names(STYLE_FORM).sort()).toEqual(Object.keys(styleSchema.shape).sort());
  for (const name of names(BUTTON_FORM)) expect(Object.keys(buttonSchema.shape)).toContain(name);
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
  expect(withoutEmpty({ a: "", b: undefined, c: false, d: 0, e: null })).toEqual({
    c: false,
    d: 0,
  });
});
