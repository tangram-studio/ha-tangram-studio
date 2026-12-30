// The YAML in the documentation and on the development dashboards is valid, and each example marked as live can be drawn without Home
// Assistant, so that nobody copies what is refused and no example on the site is blank.
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
// @ts-expect-error Plain JavaScript, without types.
import { exampleConfig } from "../dev/frozen.mjs";
// @ts-expect-error Plain JavaScript, without types.
import { VARIATIONS } from "../site/examples.mjs";
import { needsHomeAssistant } from "./live/model";
import { levelOf } from "./tangram/level";
import { isNode } from "./schema/check";
import { definitionSchema } from "./schema/tangram";
import { complete, wholeOf } from "./tangram/extend";
import { type Tangrams, resolveComponent } from "./tangram/resolve";

const root = join(__dirname, "..");
const yamlIn = (dir: string) =>
  readdirSync(join(root, dir))
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => join(root, dir, file));
const markdownIn = (dir: string) =>
  readdirSync(join(root, dir), { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name))
    .map((entry) => join(dir, entry.name));

const FILES = [
  "README.md",
  ...[
    "components",
    "common",
    "tangrams",
    "swapping",
    "filters",
    "tabs",
    "theming",
    "theme-variables",
  ].map((name) => `docs/${name}.md`),
  // theming.md and theme-variables.md there are made from those in docs/.
  ...markdownIn("site/src/content/docs").filter(
    (file) => !["theming.md", "theme-variables.md"].includes(basename(file)),
  ),
  ...markdownIn("site/src/content/docs/compare"),
  ...markdownIn("site/src/content/docs/studio"),
];

const definitions: Record<string, unknown> = {};
for (const file of [
  ...yamlIn("custom_components/tangram_studio/shipped/tangrams"),
  ...yamlIn("dev/config/tangram"),
])
  definitions[basename(file, ".yaml")] = parse(readFileSync(file, "utf8"), { merge: true });

interface Block {
  at: string;
  value: unknown;
  live: boolean;
}
const blocks: Block[] = FILES.flatMap((file) => {
  const text = readFileSync(join(root, file), "utf8");
  return [...text.matchAll(/(<!-- live: [\s\S]*? -->\n+)?^```yaml\n([\s\S]*?)^```/gm)].map(
    ([, live, yaml], index) => ({
      at: `${file}, YAML ${index + 1}`,
      value: parse(yaml!, { merge: true }) as unknown,
      live: live !== undefined,
    }),
  );
});

/** Every definition of a tangram, and every card of ours, in a block. */
const found: { at: string; definition?: unknown; card?: Record<string, unknown> }[] = [];
const built = new Map<string, number>();
const size = (definition: Record<string, unknown>) => JSON.stringify(definition).length;
function look(at: string, value: unknown): void {
  if (Array.isArray(value)) value.forEach((each) => look(at, each));
  if (!isNode(value)) return;
  if (typeof value.tangram === "string" && (isNode(value.render) || "extends" in value)) {
    found.push({ at: `${at}: ${value.tangram}`, definition: value });
    // The pages build one up in steps: a card may use its fullest.
    if (!(value.tangram in definitions) || size(value) > (built.get(value.tangram) ?? Infinity)) {
      definitions[value.tangram] = value;
      built.set(value.tangram, size(value));
    }
  } else if (/^custom:tangram-/.test(String(value.type)))
    found.push({ at: `${at}: ${String(value.type)}`, card: value });
  else if (value.type === "custom:tangram")
    found.push({ at: `${at}: ${String(value.tangram)}, a section`, card: { strategy: value } });
  else Object.values(value).forEach((each) => look(at, each));
}
for (const { at, value } of blocks) look(at, value);
// The development dashboards too, as the README's picture is of one, but for the two cards that are
// there to show an error.
const WRONG = /no_such_tangram|lihgt/;
for (const file of yamlIn("dev/config/dashboards"))
  look(basename(file), parse(readFileSync(file, "utf8"), { merge: true }));
const cards = found.filter(({ card }) => card && !WRONG.test(JSON.stringify(card)));

const sent = Object.fromEntries(
  Object.entries(definitions).map(([id, definition]) => [
    id,
    { file: "", origin: id.startsWith("std_") ? "shipped" : "file", definition },
  ]),
) as unknown as Tangrams;
const tangrams = complete(sent);

const resolve = (config: Record<string, unknown>) =>
  resolveComponent(exampleConfig(config), tangrams);

describe("the documentation's YAML", () => {
  it.each(found.filter((one) => one.definition))("$at is a valid tangram", ({ definition }) => {
    const whole = wholeOf(definition as Record<string, unknown>, tangrams);
    expect(whole.problem).toBeUndefined();
    expect(definitionSchema.safeParse(whole.definition).error?.issues ?? []).toEqual([]);
  });
  it.each(cards)("$at is a valid card", ({ card }) => {
    expect(resolve(card!)).toMatchObject({ ok: true });
  });
});

it("no example takes the name of a standard tangram without extending it", () => {
  const taken = found.filter(({ definition }) => {
    const { tangram, extends: base } = (definition ?? {}) as Record<string, unknown>;
    return definition !== undefined && `std_${String(tangram)}` in definitions && !base;
  });
  expect(taken.map(({ at }) => at)).toEqual([]);
});

describe("the site's live examples", () => {
  const variations = Object.entries(
    VARIATIONS as Record<string, { title: string; yaml: string }[]>,
  ).flatMap(([id, list]) =>
    list.map(({ title, yaml }) => ({ at: `${id}: ${title}`, value: parse(yaml) as unknown })),
  );
  it.each([...blocks.filter((one) => one.live), ...variations])("$at is drawn", ({ value }) => {
    const resolved = resolve(value as Record<string, unknown>);
    expect(resolved).toMatchObject({ ok: true });
    expect(resolved.ok && needsHomeAssistant(resolved.config)).toBe(false);
    // A section is drawn, and put on a dashboard, as one: on a card's place it has no height here.
    const { strategy, ...card } = value as Record<string, unknown>;
    const level = levelOf({ render: exampleConfig(value) }, tangrams);
    expect(strategy || card.type === "section" ? "section" : "card").toBe(
      level === "section" ? "section" : "card",
    );
  });
});
