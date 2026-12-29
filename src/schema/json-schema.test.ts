// The published JSON Schemas (publish.ts) take what the library takes: every tangram that ships or
// is tried out, and every example of the documentation, checked by an independent validator.
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import Ajv from "ajv";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { isNode, type Node } from "./check";
import { COMPONENT_SCHEMA } from "./components";
import { dashboardCard, tangramFile } from "./publish";

const root = join(__dirname, "../..");
const read = (file: string): unknown =>
  parse(readFileSync(join(root, file), "utf8"), { merge: true });
const filesIn = (dir: string, end: RegExp) =>
  readdirSync(join(root, dir))
    .filter((file) => end.test(file))
    .map((file) => join(dir, file));

// Unknown keywords would be mistakes of ours; the formats are none of the library's business.
const check = (schema: Node) => {
  const validate = new Ajv({ allErrors: false }).compile(schema);
  return (value: unknown): string[] =>
    validate(value)
      ? []
      : (validate.errors ?? []).map(({ dataPath, message }) => `${dataPath} ${message}`);
};
const tangram = check(tangramFile());
const card = check(dashboardCard());

const tangrams = [
  ...filesIn("custom_components/tangram_studio/shipped/tangrams", /\.yaml$/),
  ...filesIn("dev/config/tangram", /\.yaml$/),
];
const examples = [
  "README.md",
  ...filesIn(
    "docs",
    /^(components|common|tangrams|swapping|filters|tabs|theming|theme-variables)\.md$/,
  ),
].flatMap((file) =>
  [...readFileSync(join(root, file), "utf8").matchAll(/^```yaml\n([\s\S]*?)^```/gm)].map(
    ([, yaml], index) => ({
      at: `${basename(file)}, YAML ${index + 1}`,
      value: parse(yaml!, { merge: true }) as unknown,
    }),
  ),
);
const ofKind = (fits: (value: Node) => boolean) =>
  examples.filter((one) => isNode(one.value) && fits(one.value));

describe("the schema of a tangram's file", () => {
  it.each(tangrams)("takes %s", (file) => expect(tangram(read(file))).toEqual([]));
  it.each(ofKind(({ tangram: id, render, extends: base }) => !!id && !!(render ?? base)))(
    "takes $at",
    ({ value }) => expect(tangram(value)).toEqual([]),
  );

  const lamp = { tangram: "lamp", level: "card", render: { type: "button", entity: "light.a" } };
  it.each([
    ["an option that is not there", { ...lamp, render: { ...lamp.render, titel: "name" } }],
    ["a value it does not take", { ...lamp, render: { ...lamp.render, layout: "diagonal" } }],
    ["an unknown component", { ...lamp, render: { type: "buton" } }],
    ["an unknown type of parameter", { ...lamp, params: { a: { type: "text" } } }],
    [
      "an unknown option in a part's part",
      {
        ...lamp,
        render: { ...lamp.render, sub_buttons: [{ entity: "light.b", icn: "mdi:lamp" }] },
      },
    ],
    ["no render", { tangram: "lamp", level: "card" }],
  ])("refuses %s", (_, value) => expect(tangram(value)).not.toEqual([]));

  it("takes one that extends another and says only what changes", () => {
    expect(tangram({ tangram: "light", extends: "std_light" })).toEqual([]);
  });
});

describe("the schema of a card", () => {
  it.each(ofKind(({ type }) => /^custom:tangram-/.test(String(type))))("takes $at", ({ value }) =>
    expect(card(value)).toEqual([]),
  );
  it.each([
    ["another card", { type: "tile", entity: "light.a" }],
    ["an unknown option", { type: "custom:tangram-button", entty: "light.a" }],
    ["a parameter, outside a tangram", { type: "custom:tangram-button", name: { $param: "a" } }],
    ["no tangram", { type: "custom:tangram-card", params: {} }],
  ])("refuses %s", (_, value) => expect(card(value)).not.toEqual([]));
});

it("says what each option of each component does", () => {
  const { definitions } = tangramFile() as { definitions: Record<string, { properties: Node }> };
  const silent = Object.keys(COMPONENT_SCHEMA).flatMap((type) =>
    Object.entries(definitions[type]!.properties)
      .filter(([name, option]) => name !== "type" && !(option as Node).description)
      .map(([name]) => `${type}.${name}`),
  );
  expect(silent).toEqual([]);
});
