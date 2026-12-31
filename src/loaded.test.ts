import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(file, "utf8");
const IMPORT =
  /(?:^|\n)\s*(?:import|export)\s+(?!type\s)(?:[^;"]*?from\s+)?"(\.[^"]+)"|import\("(\.[^"]+)"\)/g;

/** Every file that the integration's bundle takes in, from where it begins. */
function loaded(from: string): Set<string> {
  const found = new Set<string>();
  const left = [from];
  for (let file = left.pop(); file; file = left.pop()) {
    if (found.has(file)) continue;
    found.add(file);
    for (const [, one, later] of read(file).matchAll(IMPORT)) {
      const to = join(dirname(file), (one ?? later)!);
      left.push(...[`${to}.ts`, join(to, "index.ts")].filter((path) => existsSync(path)));
    }
  }
  return found;
}

// An element whose file nothing imports draws nothing, and says nothing about it.
it("loads the file of every element that is drawn", () => {
  const files = loaded("src/index.ts");
  const drawn = new Set([...files].flatMap((file) => read(file).match(/(?<=<)tgs-[\w-]+/g) ?? []));
  expect(drawn.size).toBeGreaterThan(40);
  const defined = (among: Iterable<string>) =>
    [...among].flatMap((file) => read(file).match(/(?<=define\(\s*")[\w-]+/g) ?? []);
  const known = new Set(defined(files));
  const all = globSync("src/**/*.ts").filter((file) => !file.endsWith(".test.ts"));
  expect(defined(all).filter((tag) => drawn.has(tag) && !known.has(tag))).toEqual([]);
});
