import { tabKey } from "./tabs-model";
import { describe, expect, it } from "vitest";
import {
  nextShown,
  shownTab,
  slugOf,
  storageKey,
  swipeOf,
  tabInHash,
  tabsOnPath,
} from "./tabs-model";

describe("tabs", () => {
  const names = ["Lights", "Living room", "Climate"];

  it("names a tab in the address", () => {
    expect(slugOf("Lights")).toBe("lights");
    expect(slugOf(" Living room ")).toBe("living-room");
    expect(slugOf("Été / hiver")).toBe("été-hiver");
  });

  it("shows the tab picked, then the default, then the first that shows", () => {
    expect(shownTab(names, [true, true, true], undefined, undefined)).toBe(0);
    expect(shownTab(names, [true, true, true], undefined, "Climate")).toBe(2);
    expect(shownTab(names, [true, true, true], "Living room", "Climate")).toBe(1);
    expect(shownTab(names, [true, false, true], "Living room", "Climate")).toBe(2);
    expect(shownTab(names, [false, false, true], "Nowhere", "Lights")).toBe(2);
    expect(shownTab(names, [false, false, false], undefined, undefined)).toBe(-1);
  });

  it("finds the tab the address names", () => {
    expect(tabInHash(names, "#living-room")).toBe("Living room");
    expect(tabInHash(names, "#climate")).toBe("Climate");
    expect(tabInHash(names, "#popup")).toBeUndefined();
    expect(tabInHash(names, "")).toBeUndefined();
  });

  it("goes round to the next tab that shows", () => {
    expect(nextShown([true, true, true], 2, 1)).toBe(0);
    expect(nextShown([true, false, true], 0, 1)).toBe(2);
    expect(nextShown([true, false, true], 0, -1)).toBe(2);
    expect(nextShown([true, false, false], 0, 1)).toBe(0);
  });

  it("keeps a page's tabs apart from another's", () => {
    expect(storageKey("/a", names)).not.toBe(storageKey("/b", names));
    expect(storageKey("/a", names)).not.toBe(storageKey("/a", ["Lights"]));
  });

  it("takes a quick sideways move for a swipe", () => {
    expect(swipeOf(-80, 10)).toBe(1);
    expect(swipeOf(80, 10)).toBe(-1);
    expect(swipeOf(30, 0)).toBe(0);
    expect(swipeOf(80, 70)).toBe(0);
  });
});

it("finds the tabs a part is in", () => {
  const render = {
    type: "tabs",
    tabs: [
      { name: "A", cards: [] },
      {
        name: "B",
        cards: [{ type: "tabs", tabs: [{ name: "Inner", cards: [{ type: "button" }] }] }],
      },
    ],
  };
  expect(tabsOnPath(render, ["tabs", 1, "cards", 0, "tabs", 0, "cards", 0])).toEqual([
    "B",
    "Inner",
  ]);
  expect(tabsOnPath(render, ["tabs", 0])).toEqual(["A"]);
  expect(tabsOnPath(render, [])).toEqual([]);
  expect(tabsOnPath({ tabs: [{ name: { $param: "n" } }] }, ["tabs", 0])).toEqual([]);
});

it("a tab is known by its id, or else its name", () => {
  expect(tabKey({ id: "one", name: "First" })).toBe("one");
  expect(tabKey({ name: "First" })).toBe("First");
});
