// What every component, option, command, standard tangram and theme must have, checked together.
// docs/consistency.md lists these with the checks that live elsewhere; add a rule here when a new
// consistency requirement is found.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import type { z } from "zod";
import { COMMANDS } from "./schema/commands";
import {
  COMPONENT_SCHEMA,
  commandsOptionsSchema,
  menuOptionsSchema,
  sliderOptionsSchema,
  stepperOptionsSchema,
} from "./schema/components";
import { starter } from "./studio/draft";

const root = join(__dirname, "..");
const read = (...path: string[]) => readFileSync(join(root, ...path), "utf8");
// The common options and tabs have files of their own, joined to the components as the site joins
// them.
const components = [
  read("docs", "components.md"),
  read("docs", "common.md").replace(/^# /, "## "),
  read("docs", "tabs.md").replace(/^# /, "## "),
].join("\n");
const theming = read("docs", "theming.md");
const shipped = join(root, "custom_components", "tangram_studio", "shipped");
const names = (dir: string) =>
  readdirSync(dir)
    .filter((file) => file.endsWith(".yaml"))
    .map((file) => file.slice(0, -5));

/** The text under a heading, up to the next heading of the same level or higher. */
function section(doc: string, heading: string): string {
  const level = heading.indexOf(" ");
  const start = doc.indexOf(`\n${heading}\n`);
  if (start < 0) throw new Error(`No heading "${heading}"`);
  const next = new RegExp(`\\n#{1,${level}} `, "g");
  next.lastIndex = start + heading.length + 2;
  const end = next.exec(doc)?.index ?? doc.length;
  return doc.slice(start, end);
}

/** Every name written as code: `name` or `name: value`. */
const named = (text: string): Set<string> =>
  new Set([...text.matchAll(/`\{?\s*([a-z_]+)[`:]/g)].map((m) => m[1]!));

/** The keys of an object schema, through refinements and pipes. */
function keysOf(schema: z.ZodType): string[] {
  let inner: unknown = schema;
  for (let depth = 0; depth < 6; depth++) {
    const node = inner as { shape?: object; _zod?: { def?: Record<string, unknown> } };
    if (node.shape) return Object.keys(node.shape);
    const def = node._zod?.def;
    inner = def?.in ?? def?.schema ?? def?.innerType;
  }
  throw new Error("Not an object schema");
}

const HEADING: Record<string, string> = {
  icon: "Icon",
  text: "Text",
  slider: "Slider",
  sub_button: "Sub-button",
  stepper: "Stepper",
  row: "Row",
  badge: "Badge",
  button: "Button",
  list: "List",
  badges: "Badges",
  heading: "Heading",
  ha_card: "Other cards",
  picture: "Picture",
  group: "Group",
  stack: "Stack",
  divider: "Divider",
  graph: "Graph",
  forecast: "Forecast",
  spacer: "Spacer",
  popup: "Pop-up",
  nav_bar: "Nav bar",
  tabs: "Tabs",
  tab: "Tabs",
  section: "Section",
};
const ACTIONS = [
  "tap_action",
  "hold_action",
  "double_tap_action",
  "icon_tap_action",
  "icon_hold_action",
  "icon_double_tap_action",
];
const common = named(section(components, "## What every component takes"));
const blocks = section(components, "### Sliders, menus, steppers and commands");

describe.each(Object.keys(COMPONENT_SCHEMA))("%s", (type) => {
  const schema = COMPONENT_SCHEMA[type as keyof typeof COMPONENT_SCHEMA];

  it("has a section in docs/components.md naming each of its options", () => {
    expect(HEADING[type], "a heading for it in this test").toBeDefined();
    const text = section(components, `## ${HEADING[type]}`);
    // A slider and a stepper take their block's options directly.
    const known = new Set([
      "type",
      ...common,
      ...named(text),
      ...(type === "slider" || type === "stepper" ? named(blocks) : []),
      ...(/actions/.test(text) ? ACTIONS : []),
    ]);
    expect(keysOf(schema).filter((key) => !known.has(key))).toEqual([]);
  });

  it("says what its actions do when they are left out", () => {
    if (!keysOf(schema).includes("tap_action")) return;
    const text = section(components, `## ${HEADING[type]}`);
    expect(text, "its actions' defaults, linked to Actions").toContain(
      "([defaults](common.md#actions))",
    );
  });

  it("can be started in the Studio", () => {
    expect(schema.safeParse(starter(type, "light.a")).error?.issues).toBeUndefined();
  });
});

it.each([
  ["slider", sliderOptionsSchema],
  ["menu", menuOptionsSchema],
  ["stepper", stepperOptionsSchema],
  ["commands", commandsOptionsSchema],
] as const)("documents every %s option", (_, schema) => {
  const known = new Set(["enabled", ...named(blocks)]);
  expect(keysOf(schema).filter((key) => !known.has(key))).toEqual([]);
});

it("documents every command", () => {
  const paragraph = /\*\*`commands`\*\*[\s\S]*?(?:\n\n|$)/.exec(blocks)?.[0] ?? "";
  const documented = named(paragraph);
  const missing = Object.entries(COMMANDS).flatMap(([domain, commands]) =>
    Object.keys(commands)
      .filter((name) => !documented.has(name))
      .map((name) => `${domain}.${name}`),
  );
  expect(missing).toEqual([]);
});

it("describes every standard tangram, for the card picker and the Studio's list", () => {
  const dir = join(shipped, "tangrams");
  const undescribed = names(dir).filter((name) => {
    const { description } = parse(readFileSync(join(dir, `${name}.yaml`), "utf8"), {
      merge: true,
    }) as { description?: string };
    return !description;
  });
  expect(undescribed).toEqual([]);
});

it("draws every standard tangram in dev/screens", () => {
  const screens = new Set(readdirSync(join(root, "dev", "screens")));
  expect(names(join(shipped, "tangrams")).filter((name) => !screens.has(name))).toEqual([]);
});

it("lists every shipped theme in docs/theming.md", () => {
  const table = section(theming, "## Themes");
  const ids = new Set([...table.matchAll(/^\|[^|]*\| `([a-z_]+)` \|/gm)].map((m) => m[1]!));
  expect(names(join(shipped, "themes")).filter((id) => !ids.has(id))).toEqual([]);
});

it.each([
  ["icon.png", 256],
  ["icon@2x.png", 512],
])("has the brand image %s, %i px square, made from brand/icon.svg", (name, size) => {
  const png = readFileSync(join(root, "custom_components", "tangram_studio", "brand", name));
  // A PNG's width and height are in its header, at bytes 16 and 20.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size]);
});
