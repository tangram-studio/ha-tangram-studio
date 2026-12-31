import { describe, expect, it } from "vitest";
import type { Node } from "../schema/check";
import { resolveInstance, type Tangrams } from "../tangram/resolve";
import { asTangrams, mentions, namesOfTangram, namesWithVariants } from "./named";
import { bundleOf, prepare, saveOrder } from "./share";
import { breaks, firstUse, instancesOf, rootsOf, usagesOf, type Root } from "./usage";

const part = (tangram: string): Node => ({
  tangram,
  level: "part",
  params: { entity: { type: "entity" } },
  render: { type: "sub_button", entity: { $param: "entity" } },
});
/** A card whose part is chosen where it is used. */
const card: Node = {
  tangram: "card",
  level: "card",
  params: {
    entity: { type: "entity", required: true },
    open: { type: "enum", options: ["press", "ask"], default: "press" },
    // Not a tangram's name, though one is called the same.
    kind: { type: "enum", options: ["spare"], default: "spare" },
  },
  render: {
    type: "button",
    title: { text: { $param: "kind" } },
    sub_buttons: [
      { type: "tangram", tangram: { $param: "open" }, params: { entity: { $param: "entity" } } },
    ],
  },
};
/** One that passes its own parameter on. */
const outer: Node = {
  tangram: "outer",
  level: "card",
  params: { with: { type: "string" } },
  render: {
    type: "tangram",
    tangram: "card",
    params: { entity: "switch.a", open: { $param: "with" } },
  },
};
/** A list whose items name the part of each. */
const listed: Node = {
  tangram: "listed",
  level: "card",
  params: {
    items: {
      type: "list",
      of: {
        entity: { type: "entity" },
        part: { type: "enum", options: ["press", "ask"], default: "ask" },
        label: { type: "enum", options: ["spare"] },
      },
      default: [{ entity: "switch.a", part: "press", label: "spare" }],
    },
  },
  render: {
    type: "button",
    entity: "switch.a",
    sub_buttons: [
      {
        $each: "items",
        as: "one",
        render: {
          type: "tangram",
          tangram: { $item: "one.part" },
          params: { entity: { $item: "one.entity" } },
        },
      },
    ],
  },
};
const tangrams: Tangrams = asTangrams([
  card,
  outer,
  listed,
  ...["press", "ask", "spare"].map(part),
]);
const use = (tangram: string, params: Node): Root => ({
  where: "Home",
  url: "/home",
  config: { type: "custom:tangram-card", tangram, params },
});

describe("names given through a parameter", () => {
  it("are what the parameter offers, whether chosen or not", () => {
    expect([...namesOfTangram("card", tangrams)].sort()).toEqual(["ask", "press"]);
    expect([...namesOfTangram("listed", tangrams)].sort()).toEqual(["ask", "press"]);
    expect([...namesOfTangram("outer", tangrams)]).toEqual(["card"]);
  });

  it("are what is given to it, also through a card in between and in a list", () => {
    const given = (tangram: string, params: Node) => [
      ...mentions({ type: "custom:tangram-card", tangram, params }, tangrams),
    ];
    expect(given("card", { open: "ask", kind: "spare" })).toEqual(["card", "ask"]);
    expect(given("outer", { with: "ask" })).toEqual(["outer", "ask"]);
    expect(given("listed", { items: [{ part: "ask", label: "spare" }] })).toEqual([
      "listed",
      "ask",
    ]);
    // Without the registry, only what is written out.
    expect([...mentions({ type: "tangram", tangram: "card", params: { open: "ask" } })]).toEqual([
      "card",
    ]);
  });

  it("are drawn by the resolver from the same places", () => {
    const drawn = (id: string, params: Node) =>
      resolveInstance({ type: "tangram", tangram: id, params }, tangrams);
    expect(drawn("listed", {}).ok).toBe(true);
    expect(drawn("outer", { with: "ask" }).ok).toBe(true);
    const without = asTangrams([card, outer, listed, part("press")]);
    const missing = resolveInstance(
      { type: "tangram", tangram: "outer", params: { with: "ask" } },
      without,
    );
    expect(missing.ok ? [] : missing.errors.join()).toContain('no tangram "ask"');
  });

  it("count as uses, once for each place", () => {
    const roots = [use("outer", { with: "ask" })];
    expect(usagesOf("ask", roots, tangrams).map(({ where }) => where)).toEqual([
      "Home",
      "Tangram card",
      "Tangram listed",
    ]);
    expect(instancesOf("ask", roots, tangrams)).toEqual([
      { where: "Home", url: "/home", params: {}, slots: {}, through: true },
      ...["card", "listed"].map((id) => ({
        where: `Tangram ${id}`,
        url: `/tangram-studio/${id}`,
        params: {},
        slots: {},
        through: true,
      })),
    ]);
    expect(usagesOf("spare", roots, tangrams)).toEqual([]);
  });

  it("start a preview from what the part gets there", () => {
    const roots = [use("card", { entity: "switch.b", open: "ask" })];
    expect(firstUse("ask", roots, tangrams)?.params).toEqual({ entity: "switch.b" });
  });

  it("are missed when the tangram goes", () => {
    const without = { ...tangrams };
    delete without.press;
    const broken = breaks([], tangrams, without, ["switch.a"]);
    expect(broken.map(({ where }) => where)).toContain("Tangram card");
  });
});

describe("sharing one whose parts are chosen", () => {
  it("takes the parts along, and saves them first", () => {
    const bundle = bundleOf("card", tangrams);
    expect(bundle.map(({ tangram }) => tangram)).toEqual(["card", "press", "ask"]);
    expect(saveOrder(bundle).map(({ tangram }) => tangram)).toEqual(["press", "ask", "card"]);
  });

  it("gives a renamed part its new name where it is offered and given", () => {
    const variants = { One: { params: { open: "ask", kind: "ask" } } };
    const fixed = { ...outer, render: { ...(outer.render as Node), params: { open: "ask" } } };
    const bundle = [{ ...card, variants }, fixed, listed, part("ask"), part("press")];
    const renamed = (at: number) => prepare(bundle[at]!, {}, { ask: "ask_2" }, bundle);
    const { params, variants: shown } = renamed(0) as { params: Node; variants: Node };
    expect(params.open).toEqual({ type: "enum", options: ["press", "ask_2"], default: "press" });
    expect(params.kind).toEqual((card.params as Node).kind);
    expect(shown).toEqual({ One: { params: { open: "ask_2", kind: "ask" } } });
    expect((renamed(1).render as Node).params).toEqual({ open: "ask_2" });
    expect((renamed(2).params as { items: { of: Node } }).items.of.part).toEqual({
      type: "enum",
      options: ["press", "ask_2"],
      default: "ask_2",
    });
  });

  it("counts what a variant gives", () => {
    const made = asTangrams([
      { ...outer, variants: { One: { params: { with: "ask" } } } },
      card,
      part("ask"),
    ]);
    expect([...namesWithVariants("outer", made)].sort()).toEqual(["ask", "card"]);
  });
});

describe("one that a tap opens as a pop-up", () => {
  const opens = { type: "button", tap_action: { action: "popup", tangram: "room", params: {} } };
  const made = asTangrams([
    { tangram: "room", level: "card", render: { ...opens, hold_action: undefined } },
    { tangram: "door", level: "card", render: opens },
    {
      tangram: "by_input",
      level: "card",
      params: { tap: { type: "action", default: opens.tap_action } },
      render: { type: "button", tap_action: { $param: "tap" } },
    },
  ]);
  const tile = {
    type: "tile",
    tap_action: { action: "fire-dom-event", tangram_popup: { tangram: "room" } },
  };
  const roots = rootsOf([
    { title: "Home", url: "/home", config: { views: [{ cards: [tile, { type: "tile" }] }] } },
  ]);

  it("is used, by a tangram, by what an input is when left out and by any other card", () => {
    expect([...namesOfTangram("door", made)]).toEqual(["room"]);
    expect([...namesOfTangram("by_input", made)]).toEqual(["room"]);
    expect(usagesOf("room", roots, made).map(({ where }) => where)).toEqual([
      "Home › view 1",
      "Tangram door",
      "Tangram by_input",
    ]);
    expect(instancesOf("room", roots, made)).toHaveLength(3);
  });

  it("is given its new name", () => {
    const renamed = prepare(made.door!.definition as Node, {}, { room: "den" }, [
      made.door!.definition as Node,
      made.room!.definition as Node,
    ]);
    expect((renamed.render as Node).tap_action).toMatchObject({ tangram: "den" });
  });

  it("is shared along, also where two open each other", () => {
    const both = asTangrams([
      {
        tangram: "a",
        level: "card",
        render: { ...opens, tap_action: { action: "popup", tangram: "b" } },
      },
      {
        tangram: "b",
        level: "card",
        render: { ...opens, tap_action: { action: "popup", tangram: "a" } },
      },
    ]);
    const bundle = bundleOf("a", both);
    expect(bundle.map(({ tangram }) => tangram)).toEqual(["a", "b"]);
    expect(saveOrder(bundle)).toHaveLength(2);
  });
});
