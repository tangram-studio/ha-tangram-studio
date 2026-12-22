import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { definitionSchema } from "../schema/tangram";
import { resolveInstance, type Tangrams } from "./resolve";

// The standard tangrams go to every user as they are, so each is checked here as the integration
// reads it, without the development Home Assistant: it parses, and every variant resolves.

const folder = join(__dirname, "../../custom_components/tangram_studio/shipped/tangrams");
const files = readdirSync(folder).filter((name) => name.endsWith(".yaml"));
/** As Home Assistant's loader reads it, merge keys (`<<: *name`) included. */
const read = (file: string) =>
  parse(readFileSync(join(folder, file), "utf8"), { merge: true }) as Record<string, unknown>;
const tangrams: Tangrams = Object.fromEntries(
  files.map((file) => {
    const definition = read(file);
    return [String(definition.tangram), { file, origin: "shipped", definition }];
  }),
);

describe("the standard tangrams", () => {
  it.each(files)("%s is named after its file, and is a valid tangram", (file) => {
    const definition = read(file);
    const parsed = definitionSchema.safeParse(definition);
    expect(parsed.success ? [] : parsed.error.issues).toEqual([]);
    expect(`${String(definition.tangram)}.yaml`).toBe(file);
  });

  const variants = Object.entries(tangrams).flatMap(([id, { definition }]) =>
    Object.entries((definition as { variants?: Record<string, unknown> }).variants ?? {}).map(
      ([name, variant]) => [id, name, variant as { params?: unknown; slots?: unknown }] as const,
    ),
  );

  it.each(variants)("%s, variant %s, resolves", (id, _name, { params, slots }) => {
    const resolved = resolveInstance({ tangram: id, params, slots }, tangrams);
    expect(resolved.ok ? [] : resolved.errors).toEqual([]);
  });

  // An animation says that something is happening: set for every state, a fan that is off spins.
  it.each(files)("%s moves nothing without a condition", (file) => {
    const moving = (node: unknown, path: string): string[] =>
      node && typeof node === "object"
        ? Object.entries(node).flatMap(([key, value]) =>
            key === "when"
              ? []
              : /(^|_)animation$/.test(key)
                ? [`${path}.${key}`]
                : moving(value, `${path}.${key}`),
          )
        : [];
    expect(moving(read(file).render, "render")).toEqual([]);
  });
});
