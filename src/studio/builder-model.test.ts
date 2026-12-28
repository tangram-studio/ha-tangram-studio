import { describe, expect, it } from "vitest";
import {
  AT,
  annotate,
  columnsAt,
  draftPathOf,
  partOf,
  edgeStep,
  trail,
  indexAmong,
  lineAt,
  listFor,
  placeAmong,
  pressed,
  standing,
} from "./builder-model";
import { outline, type Group } from "./draft";

const section = {
  type: "section",
  cards: [
    { type: "button", entity: "light.a", sub_buttons: [{ icon: "mdi:a" }, { icon: "mdi:b" }] },
    { type: "ha_card", card: { type: "tile", entity: "light.a" } },
    { type: "list", rows: [{ entity: "sensor.a" }] },
  ],
};

describe("annotate", () => {
  it("marks every component with its path, typed or implied by its list", () => {
    const marked = annotate(section) as typeof section & Record<string, unknown>;
    const cards = marked.cards as Record<string, unknown>[];
    expect(marked[AT]).toBe("[]");
    expect(cards[0]![AT]).toBe('["cards",0]');
    const subs = cards[0]!.sub_buttons as Record<string, unknown>[];
    expect(subs[1]![AT]).toBe('["cards",0,"sub_buttons",1]');
    const rows = cards[2]!.rows as Record<string, unknown>[];
    expect(rows[0]![AT]).toBe('["cards",2,"rows",0]');
  });

  it("leaves other cards' configuration and plain objects alone, and does not change the original", () => {
    const marked = annotate(section) as { cards: Record<string, Record<string, unknown>>[] };
    expect(marked.cards[1]!.card).toBe(section.cards[1]!.card);
    expect(AT in section).toBe(false);
    const tap = annotate({ type: "button", tap_action: { action: "toggle" } }) as {
      tap_action: object;
    };
    expect(AT in tap.tap_action).toBe(false);
  });
});

describe("draftPathOf", () => {
  it("is the same path while nothing expands", () => {
    expect(draftPathOf(section, ["cards", 0, "sub_buttons", 1])).toEqual([
      "cards",
      0,
      "sub_buttons",
      1,
    ]);
  });

  it("stops at a nested tangram, a parameter, a slot or a list that expands", () => {
    const render = {
      type: "section",
      cards: [
        { type: "tangram", tangram: "room" },
        { type: "button", sub_buttons: { $param: "subs" } },
      ],
    };
    expect(draftPathOf(render, ["cards", 0, "cards", 2])).toEqual(["cards", 0]);
    expect(draftPathOf(render, ["cards", 1, "sub_buttons", 0])).toEqual(["cards", 1]);
    const each = { type: "section", cards: [{ $each: "lights", card: {} }, { type: "button" }] };
    // Where the list expands, its items are not where they are drawn.
    expect(draftPathOf(each, ["cards", 1])).toEqual([]);
  });

  it("with where each item is from, goes on past a repeat, a condition or a slot", () => {
    const render = {
      type: "section",
      cards: [
        { $each: "lights", as: "light", render: { type: "button" } },
        { $if: "climate", render: { type: "climate" } },
        { $slot: "extra" },
        { type: "button", sub_buttons: [{ icon: "mdi:a" }] },
      ],
    };
    // Two lights, no climate, nothing in the slot. What a repeat draws is the part in it.
    const part = ["cards", 0, "render"];
    const from = new Map([
      ["render.cards", [0, 0, 3]],
      ["render.cards.3.sub_buttons", [0]],
    ]);
    expect(draftPathOf(render, ["cards", 1], from)).toEqual(part);
    expect(draftPathOf(render, ["cards", 1, "sub_buttons", 0], from)).toEqual(part);
    expect(draftPathOf(render, ["cards", 2], from)).toEqual(["cards", 3]);
    expect(draftPathOf(render, ["cards", 2, "sub_buttons", 0], from)).toEqual([
      "cards",
      3,
      "sub_buttons",
      0,
    ]);
  });

  it("goes into what is repeated or shown on a condition", () => {
    const card = { type: "button", sub_buttons: [{ icon: "mdi:a" }, { icon: "mdi:b" }] };
    const render = {
      type: "section",
      cards: [
        { $if: "one", render: card },
        { $each: "lights", render: card },
        { $each: "lights", render: [card, card] },
      ],
    };
    const from = new Map([
      ["render.cards", [0, 1, 1, 2, 2]],
      ["render.cards.0.sub_buttons", [0, 1]],
    ]);
    const inside = (n: number) => partOf(render, ["cards", n, "sub_buttons", 1], from);
    expect(inside(0).path).toEqual(["cards", 0, "render", "sub_buttons", 1]);
    expect(inside(2)).toEqual({ path: ["cards", 1, "render", "sub_buttons", 1], whole: true });
    // Which of the two parts was drawn is not known.
    expect(partOf(render, ["cards", 4], from)).toEqual({ path: ["cards", 2], whole: true });
    expect(inside(4)).toEqual({ path: ["cards", 2], whole: false });
  });

  it("goes back to the nearest component from a path past it", () => {
    expect(draftPathOf(section, ["cards", 9])).toEqual([]);
  });
});

describe("listFor", () => {
  const tree = outline(section, {});
  const cards = (group: { accepts: unknown }) => group.accepts === "card";
  const subs = (group: { accepts: unknown }) => [group.accepts].flat().includes("sub_button");

  it("takes the part's own list first", () => {
    expect(listFor(tree, ["cards", 0], subs)?.key).toEqual(["cards", 0, "sub_buttons"]);
  });

  it("then the list the part is in, then upwards", () => {
    expect(listFor(tree, ["cards", 0, "sub_buttons", 1], subs)?.key).toEqual([
      "cards",
      0,
      "sub_buttons",
    ]);
    expect(listFor(tree, ["cards", 0, "sub_buttons", 1], cards)?.key).toEqual(["cards"]);
    expect(listFor(tree, ["cards", 2, "rows", 0], (g) => g.accepts === "badge")).toBeUndefined();
  });

  it("takes a list around a repeat, and a repeat where it may", () => {
    const render = { type: "section", cards: [{ $each: "x", render: { type: "button" } }] };
    const each = outline(render, {});
    const outside = (g: Group) => cards(g) && g.key.at(-1) !== "render";
    const inside = ["cards", 0, "render"];
    expect(listFor(each, [], cards)?.key).toEqual(["cards"]);
    expect(listFor(each, inside, outside)?.key).toEqual(["cards"]);
    expect(listFor(each, inside, cards)?.key).toEqual(inside);
    expect(standing(render, inside)).toEqual(["cards", 0]);
    expect(standing(render, ["cards", 0])).toEqual(["cards", 0]);
    // A condition around the repeat goes with it; one on several parts is a list of theirs.
    const conditional = { type: "section", cards: [{ $if: "a", render: render.cards[0] }] };
    expect(standing(conditional, ["cards", 0, "render", "render"])).toEqual(["cards", 0]);
    const several = { type: "section", cards: [{ $if: "a", render: [{}, {}] }] };
    expect(standing(several, ["cards", 0, "render", 1])).toEqual(["cards", 0, "render", 1]);
    expect(pressed(each, inside, undefined)).toEqual(inside);
  });
});

describe("trail", () => {
  it("goes from the top down to the part, through each list", () => {
    const tree = outline(
      { type: "section", cards: [{ type: "button", sub_buttons: [{}, { icon: "mdi:x" }] }] },
      {},
    );
    expect(trail(tree, ["cards", 0, "sub_buttons", 1]).map((node) => node.path)).toEqual([
      [],
      ["cards", 0],
      ["cards", 0, "sub_buttons", 1],
    ]);
    expect(trail(tree, ["cards", 3])).toEqual([]);
  });
});

describe("indexAmong", () => {
  const box = (left: number, top: number) => ({
    left,
    top,
    right: left + 100,
    bottom: top + 50,
  });
  // Two on a line, then one below.
  const boxes = [box(0, 0), box(100, 0), box(0, 50)];

  it("goes in reading order", () => {
    expect(indexAmong(boxes, 10, 10)).toBe(0);
    expect(indexAmong(boxes, 60, 10)).toBe(1);
    expect(indexAmong(boxes, 160, 10)).toBe(2);
    expect(indexAmong(boxes, 10, 60)).toBe(2);
    // The one below is alone on its line: half its height decides, wherever across it, or beside it.
    expect(indexAmong(boxes, 60, 60)).toBe(2);
    expect(indexAmong(boxes, 10, 90)).toBe(3);
    expect(indexAmong(boxes, 150, 60)).toBe(3);
    expect(indexAmong(boxes, 10, 200)).toBe(3);
  });

  it("right to left", () => {
    const rtl = [box(100, 0), box(0, 0)];
    expect(indexAmong(rtl, 160, 10, true)).toBe(0);
    expect(indexAmong(rtl, 110, 10, true)).toBe(1);
    expect(indexAmong(rtl, 10, 10, true)).toBe(2);
  });

  it("goes after the only one from its lower or far half", () => {
    const only = [box(0, 0)];
    expect(indexAmong(only, 20, 10)).toBe(0);
    expect(indexAmong(only, 20, 45)).toBe(1);
    expect(indexAmong(only, 80, 25)).toBe(1);
  });

  it("has its line between lines, or beside a box on the pointer's line", () => {
    expect(lineAt(boxes, 1, 90, 10)).toEqual({ box: 0, end: true, across: false });
    expect(lineAt(boxes, 0, 10, 10)).toEqual({ box: 0, end: false, across: false });
    expect(lineAt(boxes, 2, 190, 10)).toEqual({ box: 1, end: true, across: false });
    expect(lineAt(boxes, 2, 10, 60)).toEqual({ box: 2, end: false, across: true });
    expect(lineAt(boxes, 3, 10, 90)).toEqual({ box: 2, end: true, across: true });
    expect(lineAt(boxes, 3, 150, 60)).toEqual({ box: 2, end: true, across: false });
  });
});

describe("edgeStep", () => {
  const view = { left: 0, right: 300, top: 100, bottom: 500 };

  it("scrolls near the top and bottom, faster at the edge, and nowhere else", () => {
    expect(edgeStep(view, 50, 300)).toBe(0);
    expect(edgeStep(view, 50, 100)).toBe(-12);
    expect(edgeStep(view, 50, 140)).toBe(-2);
    expect(edgeStep(view, 50, 500)).toBe(12);
    expect(edgeStep(view, 50, 460)).toBe(2);
    expect(edgeStep(view, 50, 501)).toBe(0);
    expect(edgeStep(view, 400, 500)).toBe(0);
  });
});

describe("placeAmong", () => {
  // The first item draws one box, the second three, the third none, the fourth one.
  const boxes = [0, 1, 1, 1, 3].map((index) => ({ index }));

  it("gives the item the point is before", () => {
    expect(placeAmong(boxes, 0, 4)).toEqual({ index: 0, before: 0 });
    expect(placeAmong(boxes, 1, 4)).toEqual({ index: 1, before: 1 });
    expect(placeAmong(boxes, 4, 4)).toEqual({ index: 3, before: 4 });
    expect(placeAmong(boxes, 5, 4)).toEqual({ index: 4, before: 5 });
  });

  it("does not split an item drawn as several", () => {
    expect(placeAmong(boxes, 2, 4)).toEqual({ index: 1, before: 1 });
    expect(placeAmong(boxes, 3, 4)).toEqual({ index: 2, before: 4 });
  });
});

describe("pressed", () => {
  const tree = outline(
    {
      type: "section",
      cards: [
        { type: "button", sub_buttons: [{ icon: "mdi:a" }, { icon: "mdi:b" }] },
        { type: "picture", elements: [{ type: "button" }] },
      ],
    },
    {},
  );
  const card = ["cards", 0];
  const [first, second] = [0, 1].map((i) => [...card, "sub_buttons", i]);

  it("is for the whole card, whatever is under it", () => {
    expect(pressed(tree, first!, undefined)).toEqual(card);
    expect(pressed(tree, first!, [])).toEqual(card);
    expect(pressed(tree, first!, ["cards", 1])).toEqual(card);
    expect(pressed(tree, first!, card)).toEqual(card);
    expect(pressed(tree, [], card)).toEqual([]);
  });

  it("goes in with a double press, and stays in the card", () => {
    expect(pressed(tree, first!, card, true)).toEqual(first);
    expect(pressed(tree, first!, first, true)).toEqual(first);
    expect(pressed(tree, second!, first)).toEqual(second);
    expect(pressed(tree, card, first)).toEqual(card);
  });

  it("is for the picture where a part of it is not in the structure", () => {
    const inside = ["cards", 1, "elements", 0];
    expect(pressed(tree, inside, undefined)).toEqual(["cards", 1]);
    expect(pressed(tree, inside, ["cards", 1], true)).toEqual(["cards", 1]);
  });
});

describe("columnsAt", () => {
  it("rounds to a column and stays between 1 and 12", () => {
    expect(columnsAt(0, 290, 1200)).toBe(3);
    expect(columnsAt(0, 5000, 1200)).toBe(12);
    expect(columnsAt(0, -50, 1200)).toBe(1);
    expect(columnsAt(1200, 600, 1200, true)).toBe(6);
  });
});

describe("a repeat over a filter", () => {
  const live = {
    $each: { filter: { domain: "light" } },
    as: "light",
    render: { type: "button", entity: { $item: "light" }, sub_buttons: [{ icon: "mdi:a" }] },
  };
  const draft = { type: "section", cards: [{ type: "heading" }, live] };

  it("is no part itself: the one in it is marked, and what it asks is left alone", () => {
    const { cards } = annotate(draft) as { cards: Record<string, Record<string, unknown>>[] };
    expect(AT in cards[1]!).toBe(false);
    expect(cards[1]!.render![AT]).toBe('["cards",1,"render"]');
    expect(cards[1]!.$each).toBe(live.$each);
  });

  it("is still there once resolved, so what it draws is the part in it", () => {
    expect(partOf(draft, ["cards", 1, "render"])).toMatchObject({
      path: ["cards", 1, "render"],
      whole: true,
    });
  });
});
