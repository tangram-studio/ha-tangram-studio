import { describe, expect, test } from "vitest";
import { COMPONENT_LEVEL } from "../schema/components";
import { expose, getAt, levelOf, starter, type Path } from "../studio/draft";
import { resolveInstance } from "../tangram/resolve";
import { fieldValue, isPseudo, optionGroups, paramFor, withField } from "./component-form";

const SAMPLE: Record<string, unknown> = {
  string: "x",
  boolean: true,
  icon: "mdi:a",
  color: "red",
  line: "name",
  conditions: [{ condition: "state", entity: "light.a", state: "on" }],
  action: { action: "none" },
  entity: "light.a",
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
          SAMPLE[String(kind.type)] ??
          (kind.type === "enum" ? (kind.options as string[])[0] : kind.min || 1);
        const exposed = expose(
          { tangram: "t", level: levelOf(node, {}), render: node },
          path,
          kind,
        );
        expect(getAt(exposed.draft.render, path)).toEqual({ $param: exposed.name });
        const result = resolveInstance(
          { tangram: "t", params: { [exposed.name]: given } },
          { t: { file: "t", definition: exposed.draft } },
        );
        const errors = (result.ok ? [] : result.errors).filter(
          // About the combination, not about the option.
          (e) =>
            !/cannot control|already uses|cannot offer|greater than min|needs an entity/.test(e),
        );
        expect(errors, `${type} ${path.join(".")}`).toEqual([]);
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
