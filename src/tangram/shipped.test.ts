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
  // The development instance has no entity that Home Assistant files as a setting, such as a
  // socket's child lock, so no picture would show one that is listed or switched with the rest.
  it("leave a device's settings out wherever they gather what can be switched", () => {
    const switched = ["light", "switch", "fan", "cover", "valve", "siren", "number", "select"];
    // A device that is away is listed by its own name, whichever entity says so.
    const meant = (tangram: string, filter: Record<string, unknown>) =>
      tangram === "std_needs_attention" &&
      (filter.state === "unavailable" || filter.device_class !== undefined);
    const wrong: string[] = [];
    let seen = 0;
    const walk = (tangram: string, value: unknown): void => {
      if (!value || typeof value !== "object") return;
      for (const [key, inner] of Object.entries(value)) {
        walk(tangram, inner);
        if (!["filter", "count", "with"].includes(key) || !inner?.domain) continue;
        const domains = [inner.domain].flat();
        // One given by an input can be any.
        if (!domains.some((one) => typeof one !== "string" || switched.includes(one))) continue;
        // Doors and windows, by what they are.
        if (Array.isArray(inner.device_class) && inner.device_class.includes("door")) continue;
        seen += 1;
        if (![inner.exclude_category].flat().includes("config") && !meant(tangram, inner))
          wrong.push(`${tangram}: ${JSON.stringify(inner)}`);
      }
    };
    for (const [name, definition] of Object.entries(tangrams)) walk(name, definition);
    expect(seen).toBeGreaterThan(10);
    expect(wrong).toEqual([]);
  });

  // Home Assistant's own energy settings have it so; a sensor that counts the other way says it.
  it("draw power out of the battery and from the grid above zero, unless inverted", () => {
    const sensors = { solar: "sensor.a", grid: "sensor.b", home: "sensor.c", battery: "sensor.d" };
    /** On which side of zero the lines of the battery and of the grid run back. */
    const back = (more: Record<string, unknown>) => {
      const drawn = JSON.stringify(
        resolveInstance({ tangram: "std_power_flow", params: { ...sensors, ...more } }, tangrams),
      );
      return [
        /"(above|below)":0},"set":{"path":"M100 0H0"/,
        /"(above|below)":0},"set":{"path":"M100 0H24/,
      ].map((one) => one.exec(drawn)?.[1]);
    };
    expect(back({})).toEqual(["below", "below"]);
    expect(back({ grid_inverted: true })).toEqual(["above", "below"]);
    expect(back({ battery_inverted: true })).toEqual(["below", "above"]);
  });

  // A tap that opens a tangram gives it inputs, which nothing else resolves before that tap.
  it("open with a tap only what takes what it is given", () => {
    let seen = 0;
    const walk = (value: unknown): void => {
      if (!value || typeof value !== "object") return;
      const { action, tangram, params, slots } = value as Record<string, unknown>;
      if (action === "popup" && tangram) {
        seen += 1;
        const opened = resolveInstance({ tangram, params, slots }, tangrams);
        expect(opened.ok ? [] : opened.errors, String(tangram)).toEqual([]);
      }
      Object.values(value).forEach(walk);
    };
    for (const [id, { definition }] of Object.entries(tangrams)) {
      const { variants = {} } = definitionSchema.parse(definition);
      for (const variant of Object.values(variants)) {
        const { params, slots } = variant as Record<string, unknown>;
        const resolved = resolveInstance({ tangram: id, params, slots }, tangrams);
        if (resolved.ok) walk(resolved.config);
      }
    }
    expect(seen).toBeGreaterThan(5);
  });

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

  // An animation says that something is happening: set for every state, a fan that is off spins. What
  // has a visibility is there only while something is so, as rain is.
  it.each(files)("%s moves nothing without a condition", (file) => {
    const moving = (node: unknown, path: string): string[] =>
      node && typeof node === "object"
        ? Object.entries(node).flatMap(([key, value]) =>
            key === "when"
              ? []
              : "visibility" in node
                ? []
                : /(^|_)animation$/.test(key)
                  ? [`${path}.${key}`]
                  : moving(value, `${path}.${key}`),
          )
        : [];
    expect(moving(read(file).render, "render")).toEqual([]);
  });
});
