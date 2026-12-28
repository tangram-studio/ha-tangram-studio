import { describe, expect, it } from "vitest";
import { indexAt, landing, transfer } from "./drag";

describe("drag", () => {
  const rows = [
    { top: 0, height: 40 },
    { top: 40, height: 40 },
    { top: 80, height: 40 },
  ];

  it("goes before the item whose middle is below the pointer", () => {
    expect(indexAt(rows, 5)).toBe(0);
    expect(indexAt(rows, 25)).toBe(1);
    expect(indexAt(rows, 119)).toBe(3);
    expect(indexAt([], 10)).toBe(0);
  });

  it("counts places after the item without it", () => {
    expect(landing(["subs", 0], ["subs"], 3)).toEqual(["subs", 2]);
    expect(landing(["subs", 2], ["subs"], 0)).toEqual(["subs", 0]);
    expect(landing(["subs", 0], ["bottom"], 1)).toEqual(["bottom", 1]);
    // Into a list inside a later card of the same list.
    expect(landing(["cards", 0], ["cards", 2, "subs"], 0)).toEqual(["cards", 1, "subs", 0]);
    expect(landing(["cards", 3], ["cards", 2, "subs"], 0)).toEqual(["cards", 2, "subs", 0]);
  });

  it("moves within a list and between lists in one change", () => {
    const config = { subs: ["a", "b", "c"], bottom: ["x"] };
    expect(transfer(config, ["subs", 0], landing(["subs", 0], ["subs"], 3))).toEqual({
      subs: ["b", "c", "a"],
      bottom: ["x"],
    });
    expect(transfer(config, ["subs", 1], ["bottom", 0])).toEqual({
      subs: ["a", "c"],
      bottom: ["b", "x"],
    });
    expect(transfer(config, ["subs", 1], ["none", 0])).toEqual({
      subs: ["a", "c"],
      bottom: ["x"],
      none: ["b"],
    });
    expect(config.subs).toEqual(["a", "b", "c"]);
    const cards = { cards: [{ subs: [] }, "y", { subs: ["z"] }] };
    const from = ["cards", 1];
    expect(transfer(cards, from, landing(from, ["cards", 2, "subs"], 1))).toEqual({
      cards: [{ subs: [] }, { subs: ["z", "y"] }],
    });
    // The one item of a list written without one, as a condition around a single part has it.
    const alone = { cards: [{ $if: "x", render: { a: 1 } }] };
    expect(transfer(alone, ["cards", 0, "render", 0], ["cards", 0])).toEqual({
      cards: [{ a: 1 }, { $if: "x", render: [] }],
    });
    expect(transfer(alone, ["cards", 5], ["cards", 0])).toBe(alone);
  });
});
