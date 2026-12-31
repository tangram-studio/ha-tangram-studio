// From 1.0, nothing that a dashboard, a theme or somebody's own tangram can name stops working before
// the next major version. Every such name is written in dev/names.txt, kept as it is now by the first
// test here, and compared with the one of the last release by the second. A library tangram, input,
// slot or variant that gets a new name keeps the old one in shipped/history.yaml, which counts; an
// option of a component does in RENAMED (src/schema/deprecated.ts).
//
// Two more things are written there. What a library tangram draws at its root ("draws button") may not
// change either: somebody's changed copy lays options over it, which another part may not have. And what
// an input or an option is when left out ("default ..."): a component's option may not change it either
// before the next major version; an input of a library tangram may, as who uses that keeps the earlier one.
//
// After a change of names: `npx vitest run src/names.test.ts -u`, and read the difference.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { parse } from "yaml";
import { z } from "zod";
import { PIECES } from "./components/custom-css";
import { isNode, type Node } from "./schema/check";
import { RENAMED } from "./schema/deprecated";
import { BLOCK_HELP, COMMON_HELP, COMPONENT_HELP, type Help } from "./schema/help";
import { localSchema } from "./schema/conditions";
import { CARDS, named, tangramFile } from "./schema/publish";
import { impliedType, type SlotAccepts } from "./schema/tangram";
import { complete } from "./tangram/extend";
import type { History } from "./tangram/history";
import type { Tangrams } from "./tangram/resolve";
import { MAJOR } from "./major";
import { THEME_GROUPS, themeSchema } from "./tangram/themes";

const ROOT = join(__dirname, "..");
const SHIPPED = join(ROOT, "custom_components/tangram_studio/shipped");
const FILE = "dev/names.txt";
const read = (path: string): unknown => parse(readFileSync(path, "utf8"), { merge: true });
const idsIn = (folder: string): string[] =>
  readdirSync(join(SHIPPED, folder)).map((file) => file.replace(/\.yaml$/, ""));
const history = (read(join(SHIPPED, "history.yaml")) ?? {}) as History;
const shipped: Tangrams = complete(
  Object.fromEntries(
    idsIn("tangrams").map((id) => [
      id,
      { file: id, origin: "shipped", definition: read(join(SHIPPED, "tangrams", `${id}.yaml`)) },
    ]),
  ),
);
const plain = Object.keys(shipped).filter((id) => shipped[id]!.origin === "standard");
const mapping = (value: unknown): Node => (isNode(value) ? value : {});

/** What can be given to an input, or to a field of a list's items. */
function ofInput(at: string, param: Node): string[] {
  const { type, options, domain, required, of } = param;
  const fields = isNode(of) && typeof of.type !== "string" ? of : undefined;
  return [
    `${at} (${String(type)})`,
    ...(required ? [] : [`${at} may be left out`]),
    ...(Array.isArray(options) ? options.map((option) => `${at}: ${String(option)}`) : []),
    ...(type === "entity" ? [domain ?? "any"].flat().map((one) => `${at} takes ${one}`) : []),
    ...(fields
      ? Object.entries(fields).flatMap(([name, field]) => ofInput(`${at}.${name}`, mapping(field)))
      : isNode(of)
        ? ofInput(`${at} item`, of)
        : []),
  ];
}

/** What a tangram draws, which the options of a copy that extends it are laid over. */
function rootOf(id: string): string {
  const { type, tangram } = mapping(mapping(shipped[id]!.definition).render);
  return type === "tangram" ? `tangram ${String(tangram)}` : String(type);
}

/** What the inputs of one tangram are when left out, and the fields of a list's items. */
const defaultsOf = (at: string, params: Node): string[] =>
  Object.entries(params).flatMap(([name, param]) => {
    const { default: left, of } = mapping(param);
    return [
      ...(left === undefined ? [] : [`${at}${name} = ${JSON.stringify(left)}`]),
      ...(isNode(of) && typeof of.type !== "string" ? defaultsOf(`${at}${name}.`, of) : []),
    ];
  });

/** What the options are when left out, as the documentation says it. */
const helpDefaults = (at: string, help: Record<string, Help>): string[] =>
  Object.entries(help).flatMap(([name, one]) =>
    one.default === undefined ? [] : [`default option ${at}.${name} = ${one.default}`],
  );

/** Every name of one tangram, and what its inputs take. */
function ofTangram(id: string): string[] {
  const { params, slots, variants } = mapping(shipped[id]!.definition);
  const both = (names: Record<string, string> | undefined, now: string): string[] => [
    now,
    ...Object.entries(names ?? {}).flatMap(([old, to]) => (to === now ? [old] : [])),
  ];
  return [
    "",
    ` draws ${rootOf(id)}`,
    ...Object.entries(mapping(params)).flatMap(([name, param]) =>
      both(history.params?.[id], name).flatMap((one) => ofInput(` input ${one}`, mapping(param))),
    ),
    ...Object.entries(mapping(slots)).flatMap(([name, slot]) =>
      both(history.slots?.[id], name).flatMap((one) => [
        ` slot ${one}`,
        ...(mapping(slot).required ? [] : [` slot ${one} may be left out`]),
        // What takes more kinds of part than one no longer says which one an item without a type is.
        ...(impliedType(mapping(slot).accepts as SlotAccepts)
          ? [` slot ${one} takes items without a type`]
          : []),
        ...[mapping(slot).accepts].flat().map((type) => ` slot ${one} takes ${String(type)}`),
      ]),
    ),
    ...Object.keys(mapping(variants)).flatMap((name) =>
      both(history.variants?.[id], name).map((one) => ` variant ${one}`),
    ),
  ];
}

/** The options in a schema, at any depth, and the values each has to choose from. */
function ofOptions(schema: unknown, at: string): string[] {
  if (Array.isArray(schema)) return schema.flatMap((one) => ofOptions(one, at));
  if (!isNode(schema)) return [];
  const values = [...(Array.isArray(schema.enum) ? schema.enum : []), schema.const];
  return [
    ...values.filter((value) => typeof value === "string").map((value) => `${at}: ${value}`),
    ...Object.entries(mapping(schema.properties)).flatMap(([name, one]) => [
      `${at}.${name}`,
      ...ofOptions(one, `${at}.${name}`),
    ]),
    ...["anyOf", "oneOf", "allOf", "items"].flatMap((key) => ofOptions(schema[key], at)),
  ];
}

const now = (): string[] => {
  const tangrams = plain.flatMap((id) => {
    const old = Object.entries(history.tangrams ?? {}).flatMap(([from, to]) =>
      to === id ? [from] : [],
    );
    const names = ofTangram(id);
    return [id, ...old].flatMap((one) => names.map((name) => `tangram ${one}${name}`));
  });
  const options = Object.entries(named()).flatMap(([type, schema]) => {
    const all = ofOptions(schema, `option ${type}`);
    // Beside its place, a part on a canvas has the options it has anywhere.
    return type === "canvas_part" ? all.filter((one) => /_part\.(type|place)\b/.test(one)) : all;
  });
  return [
    ...new Set([
      ...tangrams,
      ...idsIn("themes").map((id) => `theme ${id}`),
      ...THEME_GROUPS.flatMap(({ variables }) => variables).map((name) => `variable ${name}`),
      ...options,
      ...ofOptions(
        z.toJSONSchema(localSchema, { io: "input", unrepresentable: "any" }),
        "condition",
      ),
      ...ofOptions(
        z.toJSONSchema(themeSchema, { io: "input", unrepresentable: "any" }),
        "theme file",
      ),
      // The words of a tangram's file and of a dashboard: `$each`, `split`, `map` and the rest.
      ...["filled", "live", "found", "computed"].flatMap((name) =>
        ofOptions(mapping(tangramFile().definitions)[name], "word"),
      ),
      "option definition.variant_order",
      ...Object.keys(CARDS).map((type) => `card ${type}`),
      // Not a part each: any tangram, a whole section, and one as a pop-up from any card's action.
      ...["custom:tangram-card", "custom:tangram-badge", "custom:tangram"].map((t) => `card ${t}`),
      "word tangram_popup",
      "address /tangram-studio/_import?yaml=",
      ...Object.entries(PIECES).flatMap(([type, pieces]) =>
        Object.keys(pieces).map((name) => `piece ${type}.${name}`),
      ),
      ...RENAMED.map(({ type, from }) => `option ${type}.${from}`),
      ...plain.flatMap((id) =>
        defaultsOf(
          `default tangram ${id} input `,
          mapping(mapping(shipped[id]!.definition).params),
        ),
      ),
      ...helpDefaults("(any)", COMMON_HELP),
      ...Object.entries(COMPONENT_HELP).flatMap(([type, help]) => helpDefaults(type, help)),
      ...Object.entries(BLOCK_HELP).flatMap(([block, help]) =>
        helpDefaults(`(${block} block)`, help),
      ),
    ]),
  ].sort();
};

const majorOf = (text: string): number => Number(/^# Major version (\d+)/.exec(text)?.[1]);

/** What worked before and does not now: no default. An input that takes any entity takes each. */
export function gone(before: string, after: string): string[] {
  const there = new Set(after.split("\n"));
  return before
    .split("\n")
    .filter((line) => line && !/^(#|default )/.test(line) && !there.has(line))
    .filter((line) => !there.has(line.replace(/( input .+ takes ).+$/, "$1any")));
}

/** What a component's option was when left out, and now is something else. Only plain values: words may be reworded. */
export function otherDefaults(before: string, after: string): string[] {
  const plainly = (list: string) =>
    new Map(
      list.split("\n").flatMap((line) => {
        const [, option, value] = /^default option (.+?) = (`[^`]*`)$/.exec(line) ?? [];
        return option && value ? [[option, value] as const] : [];
      }),
    );
  const now = plainly(after);
  return [...plainly(before)].flatMap(([option, value]) =>
    now.has(option) && now.get(option) !== value
      ? [`${option}: ${value} is ${now.get(option)}`]
      : [],
  );
}

const text = (): string => `# Major version ${MAJOR}\n${now().join("\n")}\n`;

it("has every name written down, to compare the next release with", async () => {
  await expect(text()).toMatchFileSnapshot(join(ROOT, FILE));
});

const git = (...args: string[]): string => {
  try {
    return execFileSync("git", ["-C", ROOT, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 1e8,
    });
  } catch {
    return "";
  }
};

it("takes no name away that the last release has, before a major version", () => {
  const tag = git("tag", "--list", "[0-9]*", "--sort=-v:refname").split("\n")[0];
  // CI fetches the tags; without them this would pass whatever is gone.
  if (process.env.NAMES_NEED_TAGS) expect(tag, "a release to compare with").toBeTruthy();
  const before = tag ? git("show", `${tag}:${FILE}`) : "";
  const lost = gone(before, text());
  if (majorOf(before) !== MAJOR || MAJOR === 0) {
    // Allowed here, and what the release's note has to say.
    if (lost.length) console.info(`Gone since ${tag}:\n${lost.join("\n")}`);
    return;
  }
  expect(lost, `gone since ${tag}: keep the old name in shipped/history.yaml`).toEqual([]);
  expect(otherDefaults(before, text()), "defaults that wait for the next major version").toEqual(
    [],
  );
});

it("tells a default that is another from one that is told in other words", () => {
  const before = "default option a.b = `1`\ndefault option a.c = the entity's\n";
  expect(otherDefaults(before, before.replace("the entity's", "its own"))).toEqual([]);
  expect(otherDefaults(before, before.replace("`1`", "`2`"))).toEqual(["a.b: `1` is `2`"]);
});

it("tells what is gone from what is only more", () => {
  const before = "# Major version 1\ntangram a input b takes light\ntangram a input c\n";
  expect(gone(before, "tangram a input b takes any\ntangram a input c\ntheme d")).toEqual([]);
  expect(gone(before, "tangram a input b takes fan\n")).toEqual([
    "tangram a input b takes light",
    "tangram a input c",
  ]);
});

it("holds a tangram to what it draws, and lets a default change", () => {
  const before = "tangram a draws button\ndefault tangram a input b = 1\n";
  expect(gone(before, "tangram a draws button\ndefault tangram a input b = 2\n")).toEqual([]);
  expect(gone(before, "tangram a draws stack\n")).toEqual(["tangram a draws button"]);
});

it("has a history that names what is there, and nothing old that is there too", () => {
  const wrong: string[] = [];
  const check = (names: Record<string, string>, there: Node, where: string): void => {
    for (const [old, to] of Object.entries(names)) {
      if (Object.hasOwn(there, old)) wrong.push(`${where}: ${old} is there still`);
      if (!Object.hasOwn(there, to)) wrong.push(`${where}: there is no ${to}`);
    }
  };
  check(history.tangrams ?? {}, Object.fromEntries(plain.map((id) => [id, id])), "tangrams");
  for (const [name, instead] of Object.entries(history.retired ?? {}))
    for (const one of [name, instead])
      if (one !== null && !plain.includes(one)) wrong.push(`retired: there is no ${one}`);
  for (const kind of ["params", "slots", "variants"] as const)
    for (const [id, names] of Object.entries(history[kind] ?? {}))
      check(names, mapping(mapping(shipped[id]?.definition)[kind]), `${kind} of ${id}`);
  const known = ["tangrams", "retired", "params", "slots", "variants"];
  wrong.push(...Object.keys(history).filter((key) => !known.includes(key)));
  expect(wrong).toEqual([]);
});
