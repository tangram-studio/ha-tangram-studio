import { describe, expect, test } from "vitest";
import { outline } from "./draft";
import { isSide, listToAddTo, mainLists, markedFor, partOf, sideLists } from "./parts";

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
  test("a repeat or a condition is a label on its part", () => {
    const [, light, fan] = outline(room, {}).groups[0]!.items;
    expect(partOf(light!).item.path).toEqual(["cards", 1, "render"]);
    expect(partOf(light!).around.map(({ kind }) => kind)).toEqual(["each"]);
    expect(partOf(fan!).item.path).toEqual(["cards", 2, "render", "render"]);
    expect(partOf(fan!).around.map(({ kind }) => kind)).toEqual(["if", "each"]);
  });

  test("one around several parts at once stays a part", () => {
    const several = { $each: "lights", as: "light", render: [button, button] };
    const tree = outline({ type: "section", cards: [several] }, {});
    const part = partOf(tree.groups[0]!.items[0]!);
    expect([part.item.kind, part.around]).toEqual(["each", []]);
    expect(mainLists(part.item)).toHaveLength(1);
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
