import { describe, expect, test } from "vitest";
import type { Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { perEntity } from "./draft";
import { grown, leadsTo } from "./grow";
import { canSave, inOrder, isChanged, isFresh, textOf, withWork, type Work } from "./work";

const use = (tangram: string): Node => ({ type: "tangram", tangram });
const registry: Tangrams = Object.fromEntries(
  Object.entries({
    room: { type: "section", cards: [use("pair")] },
    pair: { type: "group", cards: [use("one"), { type: "button" }] },
    one: { type: "button", name: "One" },
  }).map(([id, render]) => [
    id,
    { file: "", origin: "studio", definition: { tangram: id, render } },
  ]),
);
const work = (id: string, draft?: Node): Work => ({
  base: registry[id],
  draft: draft ?? (registry[id]!.definition as Node),
  past: [],
  future: [],
  selection: undefined as unknown as Work["selection"],
  samples: {},
  mocks: {} as Work["mocks"],
  variant: undefined,
  baseText: undefined,
  text: undefined,
  goodText: undefined,
  textError: undefined,
});
const renamed = { tangram: "one", render: { type: "button", name: "Changed" } };

describe("the tangrams open at once", () => {
  test("are saved with what is used before what uses it", () => {
    expect(inOrder(["room", "one", "pair"], registry)).toEqual(["one", "pair", "room"]);
    expect(inOrder(["pair", "one"], registry)).toEqual(["one", "pair"]);
  });

  test("one leads to another at any depth, and to itself", () => {
    expect(leadsTo("room", "one", registry)).toBe(true);
    expect(leadsTo("one", "room", registry)).toBe(false);
    expect(leadsTo("one", "one", registry)).toBe(true);
  });

  test("changes to one show in the others", () => {
    const open = new Map([
      ["one", work("one", renamed)],
      ["pair", work("pair")],
    ]);
    expect(isChanged(open.get("one")!)).toBe(true);
    expect(isChanged(open.get("pair")!)).toBe(false);
    expect(withWork(registry, open, "room").one!.definition).toEqual(renamed);
    // Its own is not among them, and nothing else is touched.
    expect(withWork(registry, open, "one")).toBe(registry);
  });

  test("one not saved yet has nothing it started from", () => {
    const fresh: Work = {
      ...work("one"),
      base: { file: "", origin: "studio", definition: undefined },
    };
    expect(isFresh(fresh)).toBe(true);
    expect(isChanged(fresh)).toBe(true);
    expect(canSave(fresh)).toBe(true);
    expect(isFresh(work("one"))).toBe(false);
  });

  test("a file only some may write is not saved", () => {
    const file = (writable: boolean): Work => ({
      ...work("one"),
      base: { file: "one.yaml", origin: "file", writable, definition: {} } as Work["base"],
    });
    expect(canSave(file(true))).toBe(true);
    expect(canSave(file(false))).toBe(false);
  });

  test("a file's text keeps its comments", () => {
    const text = "# Mine\ntangram: one\nrender: { type: button, name: One }\n";
    const out = textOf({ text, draft: renamed }, registry);
    expect(out).toContain("# Mine");
    expect(out).toContain("Changed");
  });
});

describe("a saved one in the next", () => {
  test("takes the entity it had as its parameter", () => {
    const made = perEntity({ tangram: "one", render: { type: "button", entity: "light.a" } })!;
    expect(made.entity).toBe("light.a");
    expect(made.draft).toMatchObject({
      params: { entity: { type: "entity", required: true, domain: "light" } },
      render: { type: "button", entity: { $param: "entity" } },
    });
    expect(perEntity({ tangram: "one", render: { type: "button" } })).toBeUndefined();
    expect(perEntity(made.draft)).toBeUndefined();
  });

  test("a heading above the outermost part is held with it, above", () => {
    const step = { how: "before", item: { type: "heading", heading: "Hi" } } as const;
    const made = grown({ tangram: "t", render: use("one") }, [], step, registry)!;
    expect(made.draft.render).toMatchObject({
      type: "group",
      cards: [{ type: "heading", heading: "Hi" }, use("one")],
    });
  });
});
