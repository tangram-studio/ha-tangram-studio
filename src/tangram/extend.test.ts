import { describe, expect, it, vi } from "vitest";
import {
  baseOf,
  changesOf,
  complete,
  difference,
  isOriginal,
  merge,
  offeredIn,
  putBack,
  rebased,
  withChanged,
  withoutOwn,
  written,
} from "./extend";
import { wholeSnapshot } from "./registry-client";
import { ALIASES, resolveInstance, type RegistryEntry, type Tangrams } from "./resolve";

vi.mock("../version", async (original) => {
  const real = await original<typeof import("../version")>();
  return { ...real, tooNew: (one: unknown) => real.tooNew(one, "1.2.3") };
});

type Node = Record<string, unknown>;
const entry = (definition: Node, origin: RegistryEntry["origin"] = "studio"): RegistryEntry => ({
  file: `Studio: ${String(definition.tangram)}`,
  origin,
  definition,
});
const LIGHT = {
  tangram: "std_light",
  level: "card",
  description: "A light",
  params: { entity: { type: "entity", required: true }, name: { type: "string" } },
  slots: { more: { accepts: "sub_button" } },
  render: { type: "button", entity: { $param: "entity" }, tint: true, slider: { step: 5 } },
  variants: { On: { params: { entity: "light.a" } } },
};
const ROOM = {
  tangram: "std_room",
  level: "section",
  render: {
    type: "section",
    cards: [{ type: "tangram", tangram: "std_light", params: { entity: "light.a" } }],
  },
};
const SHIPPED: Tangrams = {
  std_light: entry(LIGHT, "shipped"),
  std_room: entry(ROOM, "shipped"),
};
const definitionOf = (tangrams: Tangrams, id: string) => tangrams[id]!.definition as Node;

describe("merge and difference", () => {
  const own = {
    tangram: "light",
    extends: "std_light",
    description: "Mine",
    params: { name: null, icon: { type: "icon" } },
    render: { tint: null, slider: { step: 10 }, icon: { $param: "icon" } },
  };

  it("lays parameters over by name and options one by one, and null takes one away", () => {
    expect(merge(LIGHT, own)).toEqual({
      ...LIGHT,
      tangram: "light",
      extends: "std_light",
      description: "Mine",
      params: { entity: LIGHT.params.entity, icon: { type: "icon" } },
      render: {
        type: "button",
        entity: { $param: "entity" },
        slider: { step: 10 },
        icon: { $param: "icon" },
      },
    });
  });

  it("takes apart what it put together", () => {
    expect(difference(merge(LIGHT, own), LIGHT)).toEqual(own);
    expect(difference(merge(LIGHT, { tangram: "a", extends: "b" }), LIGHT)).toEqual({
      tangram: "a",
      extends: "b",
    });
  });

  it("lays a block over option by option, but not over a parameter's value", () => {
    const base = {
      ...LIGHT,
      render: { type: "button", slider: { step: 5, live: true }, menu: { $param: "menu" } },
    };
    const some = {
      tangram: "light",
      extends: "std_light",
      render: { slider: { step: 10, live: null, min: 1 }, menu: { list: "effect_list" } },
    };
    const whole = merge(base, some);
    expect(whole.render).toEqual({
      type: "button",
      slider: { step: 10, min: 1 },
      menu: { list: "effect_list" },
    });
    expect(difference(whole, base)).toEqual(some);
    expect(difference(whole, base, some)).toEqual(some);
    expect(changesOf(whole, base).map(({ name, how }) => [name, how])).toEqual([
      ["slider", "changed"],
      ["menu", "changed"],
    ]);
  });

  it("replaces the component whole when it is another one", () => {
    const other = {
      tangram: "light",
      extends: "std_light",
      render: { type: "list", rows: [] },
    };
    const whole = merge(LIGHT, other);
    expect(whole.render).toEqual(other.render);
    expect(difference(whole, LIGHT)).toEqual(other);
  });

  it("removes the last of a kind, and says so again", () => {
    const none = { tangram: "light", extends: "std_light", slots: { more: null } };
    const whole = merge(LIGHT, none);
    expect(whole).not.toHaveProperty("slots");
    expect(difference(whole, LIGHT)).toEqual(none);
  });

  it("keeps a line someone wrote though it changes nothing", () => {
    const said = { tangram: "light", extends: "std_light", level: "card", render: { tint: true } };
    expect(difference(merge(LIGHT, said), LIGHT, said)).toEqual(said);
  });
});

describe("whether the card picker lists one", () => {
  const base = { tangram: "a", picker: false, description: "A", render: { type: "button" } };
  it("is for each tangram to say, not for those that extend it", () => {
    const own = { tangram: "b", extends: "a" };
    expect(merge(base, own)).not.toHaveProperty("picker");
    expect(difference(merge(base, own), base)).toEqual(own);
    const said = { ...own, picker: true };
    expect(merge(base, said).picker).toBe(true);
    expect(difference(merge(base, said), base)).toEqual(said);
    expect(changesOf(merge(base, said), base)).toEqual([]);
  });
});

describe("what is changed, one by one", () => {
  const whole = merge(LIGHT, {
    tangram: "light",
    extends: "std_light",
    description: "Mine",
    params: { name: null, icon: { type: "icon" } },
    render: { tint: false },
    slots: { more: null },
  });

  it("names each", () => {
    expect(changesOf(whole, LIGHT)).toEqual([
      { in: "render", name: "tint", how: "changed" },
      { in: "params", name: "icon", how: "added" },
      { in: "params", name: "name", how: "removed" },
      { in: "slots", name: "more", how: "removed" },
      { in: "top", name: "description", how: "changed" },
    ]);
  });

  it("puts each back, until nothing is left", () => {
    let now = whole;
    for (const change of changesOf(whole, LIGHT)) now = putBack(now, LIGHT, change);
    expect(changesOf(now, LIGHT)).toEqual([]);
    expect(now).toEqual({ ...LIGHT, tangram: "light", extends: "std_light" });
  });

  it("is one change when the component is another", () => {
    const list = { ...whole, render: { type: "list", rows: [] } };
    expect(changesOf(list, LIGHT)).toContainEqual({ in: "top", name: "render", how: "changed" });
    expect(putBack(list, LIGHT, { in: "top", name: "render" }).render).toBe(LIGHT.render);
  });
});

describe("the registry made whole", () => {
  it("has each standard tangram under its plain name, changing nothing", () => {
    const all = complete(SHIPPED);
    expect(all.light).toMatchObject({ origin: "standard" });
    expect(definitionOf(all, "light")).toEqual({
      ...LIGHT,
      tangram: "light",
      extends: "std_light",
    });
    expect(offeredIn(all)).toEqual(["light", "room"]);
    expect(definitionOf(all, "std_light")).toBe(LIGHT);
  });

  it("leaves a plain name to whoever has it", () => {
    const mine = { tangram: "light", level: "card", render: { type: "list", rows: [] } };
    const all = complete({ ...SHIPPED, light: entry(mine) });
    expect(definitionOf(all, "light")).toBe(mine);
    expect(isOriginal("std_light", all)).toBe(false);
    expect(offeredIn(all)).toEqual(["light", "room", "std_light"]);
    // A room does not take a light that may have nothing in common with the standard one.
    expect(JSON.stringify(definitionOf(all, "room"))).toContain('"std_light"');
  });

  it("does not put the standard one in place of a file that cannot be read", () => {
    const unread = { file: "light.yaml", message: "no closing bracket", tangram: "light" };
    const all = complete(SHIPPED, {}, [unread, { ...unread, tangram: "porch" }]);
    const shown = resolveInstance({ tangram: "light", params: { entity: "light.a" } }, all);
    expect(shown).toEqual({ ok: false, errors: ["light.yaml: no closing bracket"] });
    expect(all).not.toHaveProperty("porch");
    expect(definitionOf(all, "room")).toBeTruthy();
    // Its error is told once.
    const whole = wholeSnapshot({ tangrams: SHIPPED, errors: [unread] });
    expect(whole.errors).toEqual([unread]);
  });

  it("knows which standard tangram comes back once someone's own is deleted", () => {
    const mine = { tangram: "light", level: "card", render: { type: "list", rows: [] } };
    const all = complete({ ...SHIPPED, light: entry(mine), porch: entry(mine) });
    expect(definitionOf(withoutOwn("light", all)!, "light")).toEqual(
      definitionOf(complete(SHIPPED), "light"),
    );
    expect(withoutOwn("porch", all)).toBeUndefined();
  });

  it("leaves a plain name that is an old name of another", () => {
    const all = complete(
      { ...SHIPPED, lamp: entry({ ...LIGHT, tangram: "lamp" }) },
      { light: "lamp" },
    );
    expect(all).not.toHaveProperty("light");
    expect(all[ALIASES]).toEqual({ light: "lamp" });
  });

  it("puts a changed light in the room, and not in the original room", () => {
    const changed = { tangram: "light", extends: "std_light", render: { tint: false } };
    const all = complete({ ...SHIPPED, light: entry(changed) });
    const tint = (tangram: string) => {
      const resolved = resolveInstance({ tangram }, all);
      return resolved.ok && resolved.config.type === "section"
        ? (resolved.config.cards[0] as { tint?: boolean }).tint
        : resolved;
    };
    expect(tint("room")).toBe(false);
    expect(tint("std_room")).toBe(true);
  });

  it("follows one that extends another, by its old name too", () => {
    const all = complete(
      {
        ...SHIPPED,
        reading: entry({ tangram: "reading", extends: "old", render: { icon: "mdi:book" } }),
        lamp: entry({ tangram: "lamp", extends: "light", render: { tint: false } }),
      },
      { old: "lamp" },
    );
    expect(definitionOf(all, "reading").render).toEqual({
      ...LIGHT.render,
      tint: false,
      icon: "mdi:book",
    });
  });

  it("says why one cannot be put together", () => {
    const all = complete({
      a: entry({ tangram: "a", extends: "b" }),
      b: entry({ tangram: "b", extends: "a" }),
      c: entry({ tangram: "c", extends: "gone" }),
      d: entry({ tangram: "d", extends: "c" }),
      e: entry({ tangram: "e", extends: "e" }),
    });
    expect(all.b!.problem ?? all.a!.problem).toMatch(/extends itself, through/);
    expect(all.a!.problem).toBeTruthy();
    expect(all.b!.problem).toBeTruthy();
    expect(all.c!.problem).toMatch(/there is no such tangram/);
    expect(all.d!.problem).toMatch(/an error of its own/);
    expect(all.e!.problem).toMatch(/extends itself/);
    const resolved = resolveInstance({ tangram: "c" }, all);
    expect(resolved.ok ? [] : resolved.errors).toEqual([
      "Studio: c: it extends gone, and there is no such tangram",
    ]);
  });
});

describe("a change of one that others extend", () => {
  it("reaches them, except where they say otherwise", () => {
    const all = complete({
      ...SHIPPED,
      lamp: entry({ tangram: "lamp", extends: "light", render: { slider: { step: 1 } } }),
    });
    const light = definitionOf(all, "light");
    const next = withChanged(all, "light", {
      ...all.light!,
      definition: { ...light, render: { ...(light.render as Node), tint: false, slider: {} } },
    });
    expect(definitionOf(next, "lamp").render).toEqual({
      ...LIGHT.render,
      tint: false,
      slider: { step: 1 },
    });
    expect(next.std_light).toBe(all.std_light);
  });

  it("keeps an unsaved change over what a new release brings, and not what the old one said", () => {
    const before = complete(SHIPPED);
    const released = {
      ...LIGHT,
      render: { ...LIGHT.render, slider: { step: 10 }, icon: "mdi:new" },
    };
    const now = complete({ ...SHIPPED, std_light: entry(released, "shipped") });
    const light = definitionOf(before, "light");
    const draft = { ...light, render: { ...(light.render as Node), tint: false } };
    const over = rebased(draft, before, now);
    expect(over.render).toEqual({ ...released.render, tint: false });
    expect(written(over, now).render).toEqual({ tint: false });
    expect(rebased(LIGHT, before, now)).toBe(LIGHT);
  });

  it("is written as the difference alone", () => {
    const all = complete(SHIPPED);
    const room = definitionOf(all, "room");
    expect(written(room, all)).toEqual({ tangram: "room", extends: "std_room" });
    expect(written(LIGHT, all)).toBe(LIGHT);
    expect(baseOf("std_room", all)).toEqual({ ...room, tangram: "std_room", extends: undefined });
  });
});

describe("the variants in another order than what is extended", () => {
  const base = { ...LIGHT, variants: { A: {}, B: {}, C: { description: "c" } } };
  const own = { tangram: "light", extends: "std_light" };
  const names = (whole: Node) => Object.keys(whole.variants as Node);
  const ordered = (whole: Node, order: string[]): Node => ({
    ...whole,
    variants: Object.fromEntries(order.map((name) => [name, (whole.variants as Node)[name] ?? {}])),
  });

  it("is written as names alone, and read back", () => {
    const whole = ordered(merge(base, own), ["C", "A", "B"]);
    const file = difference(whole, base);
    expect(file).toEqual({ ...own, variant_order: ["C", "A", "B"] });
    expect(names(merge(base, file))).toEqual(["C", "A", "B"]);
    expect(merge(base, file)).not.toHaveProperty("variant_order");
  });
  it("puts one of its own among the others, and needs no order at their end", () => {
    const among = ordered(merge(base, own), ["A", "Mine", "B", "C"]);
    expect(names(merge(base, difference(among, base)))).toEqual(["A", "Mine", "B", "C"]);
    const last = ordered(merge(base, own), ["A", "B", "C", "Mine"]);
    expect(difference(last, base)).toEqual({ ...own, variants: { Mine: {} } });
  });
  it("keeps the order as someone wrote it, passes over what is gone and adds what is new", () => {
    const file = { ...own, variant_order: ["C", "Gone"] };
    const whole = merge(base, file);
    expect(names(whole)).toEqual(["C", "A", "B"]);
    expect(difference(whole, base, file)).toEqual(file);
    const later = { ...base, variants: { ...base.variants, D: {} } };
    expect(names(merge(later, file))).toEqual(["C", "A", "B", "D"]);
  });
  it("is one change, which can be taken back", () => {
    const whole = ordered(merge(base, own), ["B", "A", "C"]);
    expect(changesOf(whole, base)).toEqual([{ in: "top", name: "variant_order", how: "changed" }]);
    expect(names(putBack(whole, base, { in: "top", name: "variant_order" }))).toEqual([
      "A",
      "B",
      "C",
    ]);
  });
});

describe("a tangram that needs a later Tangram Studio", () => {
  it("says so before anything of it that is unknown here, and so does one built on it", () => {
    const wheel = {
      tangram: "wheel",
      min_version: "2.0",
      sparkle: true,
      render: { type: "wheel" },
    };
    const all = complete({
      wheel: entry(wheel),
      mine: entry({ tangram: "mine", extends: "wheel" }),
      fine: entry({ tangram: "fine", min_version: "1.1", render: { type: "button" } }),
    });
    const errors = (tangram: string) => {
      const resolved = resolveInstance({ tangram }, all);
      return resolved.ok ? [] : resolved.errors;
    };
    expect(errors("wheel")).toEqual([
      "Studio: wheel: it needs Tangram Studio 2.0 or later, and this is 1.2.3",
    ]);
    expect(errors("mine")[0]).toContain("it extends wheel, which has an error of its own");
    expect(errors("fine")).toEqual([]);
  });
});
