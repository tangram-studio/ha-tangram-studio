import { describe, expect, test } from "vitest";
import { outline } from "./draft";
import { cardsIn, isSide, listToAddTo, mainLists, markedFor, partOf, sideLists } from "./parts";

const button = { type: "button", entity: "light.a", sub_buttons: [{ icon: "mdi:x" }] };
const room = {
  type: "section",
  cards: [
    { type: "heading" },
    { $each: "lights", as: "light", render: button },
    { $if: "more", render: { $each: "fans", as: "fan", render: { type: "button" } } },
    { $slot: "extra" },
  ],
};

describe("the list of parts", () => {
  test("a repeat is a part that holds others, one or several, and a condition a label", () => {
    const [, light, fans] = outline(room, {}).groups[0]!.items;
    const inside = (node: typeof light) => mainLists(partOf(node!).item)[0]!.items;
    expect([light!.kind, inside(light)[0]!.path]).toEqual(["each", ["cards", 1, "render"]]);
    const repeat = partOf(fans!);
    expect([repeat.around[0]!.kind, repeat.item.kind]).toEqual(["if", "each"]);
    expect(inside(repeat.item)[0]!.path).toEqual(["cards", 2, "render", "render"]);
    const several = { $each: "lights", as: "light", render: [button, button] };
    const tree = outline({ type: "section", cards: [several] }, {});
    expect(inside(tree.groups[0]!.items[0]).map(({ path }) => path.at(-1))).toEqual([0, 1]);
  });

  test("a condition on several is a group of them, added to as one", () => {
    const render = { type: "section", cards: [{ $if: "more", render: [button, button] }] };
    const tree = outline(render, {});
    const [group] = mainLists(tree)[0]!.items;
    expect([group!.kind, mainLists(group!)[0]!.items.length]).toEqual(["if", 2]);
    expect(listToAddTo(tree, ["cards", 0, "render", 1])?.key).toEqual(["cards", 0, "render"]);
  });

  test("what finds the one item of a part is a label on it", () => {
    const find = { $find: "lights", where: { id: "a" }, as: "light", render: button };
    const part = partOf(outline({ type: "section", cards: [find] }, {}).groups[0]!.items[0]!);
    expect([part.item.path, part.around[0]!.kind]).toEqual([["cards", 0, "render"], "find"]);
  });

  test("another card in a button stands under it, unlike its sub-buttons", () => {
    const card = { type: "ha_card", card: { type: "gauge" } };
    const tree = outline({ ...button, bottom: [{ icon: "mdi:x" }, card] }, {});
    expect(cardsIn(tree).map(({ path }) => path)).toEqual([["bottom", 1]]);
    expect(markedFor(tree, ["bottom", 1])).toEqual(["bottom", 1]);
    expect(markedFor(tree, ["bottom", 0])).toEqual([]);
  });

  test("sub-buttons and a pop-up's header are options of what has them", () => {
    const [subs, bottom] = outline(button, {}).groups;
    expect([subs, bottom].map((one) => isSide(one!))).toEqual([true, true]);
    const popup = outline({ type: "popup", hash: "a", header: [], cards: [] }, {});
    expect(sideLists(popup).map(({ label }) => label)).toEqual(["Header"]);
    expect(mainLists(popup).map(({ label }) => label)).toEqual(["Cards"]);
  });

  test("a selected sub-button marks its button", () => {
    const tree = outline(room, {});
    expect(markedFor(tree, ["cards", 1, "render", "sub_buttons", 0])).toEqual([
      "cards",
      1,
      "render",
    ]);
    expect(markedFor(tree, ["cards", 3])).toEqual(["cards", 3]);
    expect(markedFor(tree, [])).toEqual([]);
  });

  test("what is added goes into the part selected, or the list it is in", () => {
    const stack = { type: "stack", parts: [button] };
    const holding = outline({ type: "section", cards: [stack, button] }, {});
    const to = (...path: (string | number)[]) => listToAddTo(holding, path)?.key;
    expect(to()).toEqual(["cards"]);
    expect(to("cards", 1)).toEqual(["cards"]);
    expect(to("cards", 0)).toEqual(["cards", 0, "parts"]);
    expect(to("cards", 0, "parts", 0)).toEqual(["cards", 0, "parts"]);

    expect(listToAddTo(outline(room, {}), [])?.key).toEqual(["cards"]);
    const group = { type: "group", cards: [button] };
    const loop = { $each: "lights", as: "light", render: [button, group] };
    const looping = outline({ type: "section", cards: [loop] }, {});
    const inLoop = (...path: (string | number)[]) =>
      listToAddTo(looping, ["cards", 0, ...path])?.key;
    expect(inLoop()).toEqual(["cards", 0, "render"]);
    expect(inLoop("render", 0)).toEqual(["cards"]);
    expect(inLoop("render", 1, "cards", 0)).toEqual(["cards", 0, "render", 1, "cards"]);
    expect(listToAddTo(outline(button, {}), [])).toBeUndefined();
    const tabs = {
      type: "tabs",
      tabs: [
        { name: "A", cards: [] },
        { name: "B", cards: [button] },
      ],
    };
    const tree = outline(tabs, {});
    expect(listToAddTo(tree, [])?.key).toEqual(["tabs", 0, "cards"]);
    expect(listToAddTo(tree, ["tabs", 1, "cards", 0])?.key).toEqual(["tabs", 1, "cards"]);
  });
});
