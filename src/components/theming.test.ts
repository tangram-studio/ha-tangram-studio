import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { styleSchema } from "../schema/components";

// docs/theme-variables.md lists every --tangram-* variable the components read, and no others.

const root = join(__dirname, "..", "..");
const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? sources(join(dir, entry.name))
      : entry.name.endsWith(".ts") && !entry.name.includes(".test.")
        ? [join(dir, entry.name)]
        : [],
  );
const read = (file: string) => readFileSync(file, "utf8");

/** Set by a theme for its other variables to refer to, read by no part itself. */
const FOR_THEMES = ["--tangram-accent-color"];
const used = new Set([
  ...sources(join(root, "src")).flatMap((file) =>
    [...read(file).matchAll(/var\(\s*(--tangram-[a-z0-9-]+)/g)].map((m) => m[1]!),
  ),
  ...FOR_THEMES,
]);
const doc = read(join(root, "docs", "theme-variables.md"));
const listed = new Set([...doc.matchAll(/^\| `(--tangram-[a-z0-9-]+)` \|/gm)].map((m) => m[1]!));

it("documents every variable the components read, and only those", () => {
  expect([...listed].sort()).toEqual([...used].sort());
});

it("takes every variable in a style block, and only those", () => {
  const untyped = [...listed]
    .map((name) => name.slice("--tangram-".length).replaceAll("-", "_"))
    .filter((key) => !(key in styleSchema.shape));
  const refused = untyped.filter((key) => !styleSchema.safeParse({ [key]: "1px" }).success);
  expect(refused).toEqual([]);
  expect(styleSchema.safeParse({ no_such_size: 4 }).success).toBe(false);
  expect(styleSchema.safeParse({ "title-size": 4 }).success).toBe(false);
});
