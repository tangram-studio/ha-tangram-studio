// From 1.0 (until then they are just changed): who uses a tangram or theme of the library keeps it as it was after an update, until they take the
// new one (custom_components/tangram_studio/kept.py). So whoever changes one says which it is:
//
// - It looks or works another way: `node dev/keep.mjs std_light "What changed"` keeps the last
//   release's, once for each release.
// - It is a fix, which everyone should have at once: a line in dev/fixes.txt says what it fixes. Earlier versions of it that are
//   kept (shipped/before/) have the fault too: fix it in their files as well.
//
// Then `npx vitest run src/kept.test.ts -u` writes dev/shipped.txt again. It holds each one's version
// and a fingerprint of what it draws, so that none changes without this having been asked.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { isNode, type Node } from "./schema/check";
import { MAJOR } from "./major";
import { definitionSchema } from "./schema/tangram";
import { complete } from "./tangram/extend";
import { resolveInstance, type Tangrams } from "./tangram/resolve";
import { themeSchema } from "./tangram/themes";

const ROOT = join(__dirname, "..");
const SHIPPED = join(ROOT, "custom_components/tangram_studio/shipped");
const FILE = "dev/shipped.txt";
const FIXES = "dev/fixes.txt";
const KINDS = ["tangrams", "themes"] as const;
type Kind = (typeof KINDS)[number];

const read = (path: string): unknown =>
  parse(readFileSync(join(SHIPPED, path), "utf8"), { merge: true });
const filesIn = (folder: string): string[] =>
  existsSync(join(SHIPPED, folder)) ? readdirSync(join(SHIPPED, folder)).sort() : [];
const idsIn = (folder: string): string[] =>
  filesIn(folder).map((file) => file.replace(/\.yaml$/, ""));

const changed = (read("before/changed.yaml") ?? {}) as Partial<
  Record<Kind, Record<string, string[]>>
>;

/** What does not change a card: what is read of it in the Studio, and its examples. */
const TOLD = new Set(["description", "variants", "variant_order", "thumbnail"]);
const drawn = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(drawn)
    : isNode(value)
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => !TOLD.has(key))
            .map(([key, child]) => [key, drawn(child)]),
        )
      : value;
const fingerprint = (value: unknown): string =>
  createHash("sha256")
    .update(JSON.stringify(drawn(value)))
    .digest("hex")
    .slice(0, 12);

const text = (): string =>
  [
    "# The library's tangrams and themes: the version of each, and a fingerprint of what it draws.",
    "# From 1.0, one that changed is kept as it was for those who use it, or is a fix: see src/kept.test.ts.",
    ...KINDS.flatMap((kind) =>
      idsIn(kind).map(
        (id) =>
          `${kind}/${id} ${(changed[kind]?.[id]?.length ?? 0) + 1} ${fingerprint(read(`${kind}/${id}.yaml`))}`,
      ),
    ),
    ...KINDS.flatMap((kind) =>
      idsIn(`before/${kind}`).map(
        (id) => `before/${kind}/${id} kept ${fingerprint(read(`before/${kind}/${id}.yaml`))}`,
      ),
    ),
    "",
  ].join("\n");

it("has every change of the library written down, as one to keep or as a fix", async () => {
  const file = join(ROOT, FILE);
  const fixed = atOnce(existsSync(file) ? readFileSync(file, "utf8") : "", text());
  const also = unfixed(fixed, text());
  await expect(
    text(),
    "one of the library's changed: from 1.0, keep the one before (node dev/keep.mjs) unless it is a fix; then -u" +
      (also.length ? `. A fix goes here too, where the fault is: ${also.join(", ")}` : ""),
  ).toMatchFileSnapshot(join(ROOT, FILE));
});

/** What draws another way than in an earlier list, without a version of its own. */
export function atOnce(before: string, after: string): string[] {
  const linesOf = (list: string) =>
    list
      .split("\n")
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split(" ") as [string, string, string]);
  const old = new Map(linesOf(before).map(([id, ...rest]) => [id, rest]));
  return linesOf(after).flatMap(([id, version, print]) => {
    const was = old.get(id);
    return was && was[0] === version && was[1] !== print ? [id] : [];
  });
}

/** The earlier versions, still as they were, of what was fixed. */
export function unfixed(fixed: string[], list: string): string[] {
  return list.split("\n").flatMap((line) => {
    const [, kept, id] = /^(before\/(\S+)\.\d+) /.exec(line) ?? [];
    return id && fixed.includes(id) && !fixed.includes(kept!) ? [`${kept}.yaml`] : [];
  });
}

it("names the earlier versions that a fix was not made in", () => {
  const list = "tangrams/a 3 x\nbefore/tangrams/a.1 kept x\nbefore/tangrams/a.2 kept x\n";
  expect(unfixed(["tangrams/a", "before/tangrams/a.2"], list)).toEqual([
    "before/tangrams/a.1.yaml",
  ]);
  expect(unfixed(["tangrams/b"], list)).toEqual([]);
});

it("says what reaches everyone at once with the next release", () => {
  expect(atOnce("a 1 x\nb 1 x\nc 1 x\n", "# d\na 1 y\nb 2 y\nc 1 x\nd 1 x\n")).toEqual(["a"]);
  const git = (...args: string[]): string => {
    try {
      return execFileSync("git", ["-C", ROOT, ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      return "";
    }
  };
  const tag = git("tag", "--list", "[0-9]*", "--sort=-v:refname").split("\n")[0];
  const fixes = tag ? atOnce(git("show", `${tag}:${FILE}`), text()) : [];
  if (fixes.length) console.info(`For everyone at once since ${tag}:\n${fixes.join("\n")}`);
  if (MAJOR === 0) return;
  // Each says what it fixes, so that no other change reaches everyone unasked.
  expect(
    unsaid(fixes, readFileSync(join(ROOT, FIXES), "utf8")),
    `changed for everyone since ${tag}: keep the one before (node dev/keep.mjs), or say in ${FIXES} what it fixes`,
  ).toEqual([]);
});

/** The changes that have no line of their own in the list of fixes, `id: what it fixes`. */
export function unsaid(changes: string[], fixes: string): string[] {
  const said = new Set([...fixes.matchAll(/^([^#:\s][^:\s]*): *\S/gm)].map((match) => match[1]));
  return changes.filter((id) => !said.has(id));
}

it("knows a fix that is written down from one that is not", () => {
  const fixes = "# About\ntangrams/std_a: The menu opens again\ntangrams/std_b:\n";
  const changes = ["tangrams/std_a", "tangrams/std_b", "themes/c"];
  expect(unsaid(changes, fixes)).toEqual(["tangrams/std_b", "themes/c"]);
});

describe("what is kept", () => {
  it("is every version before, each with what changed, and nothing else", () => {
    for (const kind of KINDS) {
      const listed = Object.entries(changed[kind] ?? {}).flatMap(([id, lines]) => {
        expect(idsIn(kind), `${kind} in changed.yaml`).toContain(id);
        expect(lines.every((line) => typeof line === "string" && line)).toBe(true);
        return lines.map((_, index) => `${id}.${index + 1}.yaml`);
      });
      expect(filesIn(`before/${kind}`), `before/${kind}`).toEqual(listed.sort());
    }
    expect(Object.keys(changed).filter((kind) => !KINDS.includes(kind as Kind))).toEqual([]);
  });

  /** What does not draw while one is kept: a variant of its own, or of any other that uses it. */
  const brokenWith = (library: Tangrams, id: string, definition: unknown): string[] => {
    const all = complete({ ...library, [id]: { ...library[id]!, definition, earlier: true } });
    return Object.keys(library).flatMap((one) => {
      const { variants } = all[one]!.definition as { variants?: Node };
      return Object.entries(variants ?? {}).flatMap(([name, variant]) => {
        const { params, slots } = (variant ?? {}) as Node;
        const resolved = resolveInstance({ tangram: one, params, slots }, all);
        return resolved.ok ? [] : resolved.errors.map((error) => `${one}, ${name}: ${error}`);
      });
    });
  };

  it("is used by newer cards, without what only the new one takes", () => {
    const tangram = (id: string, render: Node, params: Node = {}) => ({
      file: id,
      origin: "shipped" as const,
      definition: { tangram: id, params, render, variants: { One: {} } },
    });
    const lamp = (name: Node) => ({ type: "button", name });
    const library: Tangrams = {
      std_lamp: tangram("std_lamp", lamp({ $param: "name" }), { name: { type: "string" } }),
      std_room: tangram("std_room", {
        type: "group",
        cards: [{ type: "tangram", tangram: "lamp", params: { name: "New" } }],
      }),
    };
    const before = { tangram: "std_lamp", render: { type: "button", name: "Old" } };
    expect(brokenWith(library, "std_lamp", before)).toEqual([]);
    // It could say no.
    expect(brokenWith(library, "std_lamp", { ...before, render: { type: "x" } })).not.toEqual([]);
  });

  it("takes what a newer card gives by a name that came later", () => {
    const one = (id: string, render: Node, params: Node = {}, earlier = false) => ({
      file: id,
      origin: "shipped" as const,
      definition: { tangram: id, params, render },
      ...(earlier && { earlier }),
    });
    const all = complete(
      {
        std_lamp: one(
          "std_lamp",
          { type: "button", title: { text: { $param: "name" } } },
          { name: { type: "string", required: true } },
          true,
        ),
        std_room: one("std_room", {
          type: "group",
          cards: [{ type: "tangram", tangram: "lamp", params: { heading: "Hall" } }],
        }),
      },
      {},
      [],
      { params: { lamp: { name: "heading" } } },
    );
    const resolved = resolveInstance({ tangram: "room" }, all);
    expect(resolved).toMatchObject({ ok: true, config: { cards: [{ title: { text: "Hall" } }] } });
  });

  // Nobody who keeps one may be left with an error, whatever became of the rest.
  it("still works with the library as it is now", () => {
    const library: Tangrams = Object.fromEntries(
      idsIn("tangrams").map((id) => [
        id,
        { file: id, origin: "shipped", definition: read(`tangrams/${id}.yaml`) },
      ]),
    );
    for (const file of filesIn("before/tangrams")) {
      const id = file.split(".")[0]!;
      const definition = definitionSchema.parse(read(`before/tangrams/${file}`));
      expect(brokenWith(library, id, definition), file).toEqual([]);
    }
    for (const file of filesIn("before/themes")) themeSchema.parse(read(`before/themes/${file}`));
  });
});
