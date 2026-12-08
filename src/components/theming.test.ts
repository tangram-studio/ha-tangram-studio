import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { styleSchema } from "../schema/components";

// docs/theming.md lists every --tangram-* variable the components read, and no others.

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
const doc = read(join(root, "docs", "theming.md"));
const listed = new Map(
  [...doc.matchAll(/^\| `(--tangram-[a-z0-9-]+)` \|.*\|\s*(yes)?\s*\|$/gm)].map((m) => [
    m[1]!,
    m[2] === "yes",
  ]),
);

it("documents every variable the components read, and only those", () => {
  expect([...listed.keys()].sort()).toEqual([...used].sort());
});

it("marks exactly the variables a style block sets", () => {
  const styled = Object.keys(styleSchema.shape).map(
    (key) => `--tangram-${key.replaceAll("_", "-")}`,
  );
  const marked = [...listed].filter(([, style]) => style).map(([name]) => name);
  expect(marked.sort()).toEqual(styled.sort());
});
