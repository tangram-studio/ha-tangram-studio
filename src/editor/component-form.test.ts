import { describe, expect, test } from "vitest";
import { COMPONENT_LEVEL, COMPONENT_SCHEMA } from "../schema/components";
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
            !/cannot control|already uses|cannot offer|greater than min|needs an entity|sets a saturation/.test(
              e,
            ),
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

// Shown elsewhere in the Studio: children in the outline, the size of a card in its own group.
const ELSEWHERE = new Set([
  "type",
  "sub_buttons",
  "bottom_sub_buttons",
  "rows",
  "badges",
  "end_badges",
  "cards",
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
  content: "show_content",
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
      optionGroups(type, "light.a").flatMap(({ fields }) => fields.map((f) => f.name)),
    );
    expect(Object.keys(shape).length).toBeGreaterThan(3);
    const missing = Object.keys(shape).filter(
      (key) => !ELSEWHERE.has(key) && !offered.has(key) && !offered.has(SHOWN_AS[key] ?? ""),
    );
    expect(missing).toEqual([]);
  });
});
