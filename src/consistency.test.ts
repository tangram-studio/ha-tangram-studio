// What every component, option, command, standard tangram and theme must have, checked together.
// docs/consistency.md lists these with the checks that live elsewhere; add a rule here when a new
// consistency requirement is found.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { COMMANDS } from "./schema/commands";
import { COMPONENT_SCHEMA } from "./schema/components";
import { PARAM_TYPE_NAMES } from "./schema/tangram";
import { optionTables } from "./schema/tables";
import { starter } from "./studio/draft";
import { SHELVES } from "./tangram/shelves";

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

it("tells every type of input, by its name", () => {
  const table = read("docs", "tangrams.md");
  const told = [...table.matchAll(/^\| ((?:`[a-z_]+`(?:, )?)+) \|/gm)].flatMap((row) =>
    [...row[1]!.matchAll(/`([a-z_]+)`/g)].map((name) => name[1]!),
  );
  expect(PARAM_TYPE_NAMES.filter((type) => !told.includes(type))).toEqual([]);
});

const HEADING: Record<string, string> = {
  icon: "Icon",
  text: "Text",
  shape: "Shape",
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
  canvas: "Canvas",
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
const blocks = section(components, "### Sliders, menus, steppers and commands");

describe.each(Object.keys(COMPONENT_SCHEMA))("%s", (type) => {
  const schema = COMPONENT_SCHEMA[type as keyof typeof COMPONENT_SCHEMA];

  it("has a section in docs/components.md with its table of options", () => {
    expect(HEADING[type], "a heading for it in this test").toBeDefined();
    expect(section(components, `## ${HEADING[type]}`)).toContain(`<!-- options: ${type} -->`);
  });

  it("can be started in the Studio", () => {
    expect(schema.safeParse(starter(type, "light.a")).error?.issues).toBeUndefined();
  });
});

it("has every table of options in the docs, and no mark without one", () => {
  const marks = [...components.matchAll(/<!-- options: (.+?) -->/g)].map((mark) => mark[1]!);
  expect([...new Set(marks)].sort()).toEqual(Object.keys(optionTables()).sort());
});

it("documents every command", () => {
  const documented = named(section(blocks, "#### Command options"));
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

it("has every shipped tangram on one shelf of the library", () => {
  const { retired = {} } = (parse(readFileSync(join(shipped, "history.yaml"), "utf8")) ?? {}) as {
    retired?: Record<string, unknown>;
  };
  const ids = names(join(shipped, "tangrams"))
    .map((name) => name.replace(/^std_/, ""))
    // Offered no more, so in none.
    .filter((name) => !Object.hasOwn(retired, name));
  expect(SHELVES.flatMap((shelf) => shelf.ids).toSorted()).toEqual(ids.toSorted());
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

describe("elements", () => {
  // A tab that was open before an update has the last version's: see src/define.ts.
  it("are defined only where the page does not have them", () => {
    const direct = readdirSync(__dirname, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.ts$/.test(file) && !/\.test\.ts$|^define\.ts$/.test(file))
      .filter((file) =>
        read("src", file)
          .split("\n")
          .some(
            (line, at, lines) =>
              /customElements\.define\(/.test(line) &&
              !/customElements\.get\(/.test(`${lines[at - 1]}${line}`),
          ),
      );
    expect(direct).toEqual([]);
  });
});
