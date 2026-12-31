import { describe, expect, test } from "vitest";
import type { Node } from "../schema/check";
import { addRule, drawnBy, dropRule, ruleText, rulesOf, setIn, viewOf } from "./rules";

const width = (below: number) => ({ condition: "width", below });
const on = { condition: "state", state: "on" };
const given: Record<string, unknown> = { name: "Lamp", slider: { show_value: "always" } };
const resolve = (value: unknown) => given[(value as { $param: string }).$param];
const row: Node = {
  type: "button",
  entity: { $param: "light" },
  name: { $param: "name" },
  style: { padding: 8, icon_size: 24 },
  slider: { $param: "slider" },
  when: [
    { if: width(160), set: { layout: "vertical", slider: { direction: "up" } } },
    { if: width(60), set: { layout: "icon" } },
  ],
};
const at = (node: Node, index: number) => rulesOf(node)[index]!.set;

describe("a part's rules", () => {
  test("say when they apply", () => {
    const say = (conditions: unknown) => ruleText(conditions, (id) => id);
    expect(say(width(160))).toBe("Narrower than 160 px");
    expect(say([on, { condition: "width", above: 300 }])).toBe(
      "Its entity is on, and wider than 300 px",
    );
    expect(say([])).toBe("No condition");
    expect(say({ condition: "width" })).toBe("Card width not set");
  });

  test("leave out what is not a rule of options", () => {
    const when = [{ $param: "rule" }, { if: on, set: { $param: "set" } }, { if: on, set: {} }];
    expect(rulesOf({ when }).map(({ index }) => index)).toEqual([2]);
    expect(rulesOf({ when: { $param: "rules" } })).toEqual([]);
  });

  test("are found inside what leaves them out or in, and changed there", () => {
    const upright = { layout: "vertical" };
    const asked = (is: unknown, below: number, set: Node) => ({
      $if: "direction",
      is,
      render: { if: width(below), set },
    });
    const node: Node = {
      type: "button",
      when: [
        asked("best_fit", 160, upright),
        asked("vertical", 9000, { layout: "bar" }),
        asked(["best_fit"], 60, { layout: "icon" }),
      ],
    };
    const [first, , last] = rulesOf(node);
    expect(first).toEqual({
      index: 0,
      at: ["when", 0, "render"],
      asks: [{ $if: "direction", is: "best_fit" }],
      if: width(160),
      set: upright,
    });
    // Another choice's rule is never there with it.
    expect(drawnBy(node, last!.index).when).toEqual([
      { if: [], set: upright },
      { if: [], set: { layout: "icon" } },
    ]);
    const changed = setIn(node, 0, "columns", 6, resolve);
    expect((changed.when as Node[])[0]).toEqual(
      asked("best_fit", 160, { layout: "vertical", columns: 6 }),
    );
    expect(dropRule(node, 1).when).toHaveLength(2);
  });

  test("show the part as it is then, with the rules that hold wherever they do", () => {
    expect(viewOf(row, 0, resolve)).toMatchObject({
      entity: { $param: "light" },
      name: "Lamp",
      layout: "vertical",
      slider: { show_value: "always", direction: "up" },
    });
    expect(viewOf(row, 1, resolve)).toMatchObject({ layout: "icon", slider: { direction: "up" } });
  });

  test("keep only what they change, compared with the part without them", () => {
    const padded = setIn(row, 0, "style", { padding: 16, icon_size: 24 }, resolve);
    expect(at(padded, 0).style).toEqual({ padding: 16 });
    expect(padded.style).toEqual(row.style);
    // Back to what the part has: not changed any more. The rule stays.
    const back = setIn(padded, 0, "style", { padding: 8, icon_size: 24 }, resolve);
    expect("style" in at(back, 0)).toBe(false);
    expect(at(setIn(row, 1, "layout", undefined, resolve), 1)).toEqual({});
    // What a wider rule changed can be changed back in a narrower one.
    const side = setIn(row, 1, "slider", { show_value: "always", direction: "right" }, resolve);
    expect(at(side, 1).slider).toEqual({ direction: "right" });
    // An action replaces the whole, so it is kept whole.
    const tap = { action: "more-info", confirmation: true };
    const start = { ...row, tap_action: { action: "toggle", confirmation: true } };
    expect(at(setIn(start, 0, "tap_action", tap, resolve), 0).tap_action).toEqual(tap);
  });

  test("are added last, but before those for narrower cards", () => {
    expect(addRule(row, on).index).toBe(2);
    expect(addRule(row, width(100)).index).toBe(1);
    expect(addRule(row, width(40)).index).toBe(2);
    expect(addRule({ type: "button" }, on)).toEqual({
      node: { type: "button", when: [{ if: on, set: {} }] },
      index: 0,
    });
  });

  test("go, and the list with the last", () => {
    expect(rulesOf(dropRule(row, 0))).toHaveLength(1);
    expect("when" in dropRule(dropRule(row, 0), 0)).toBe(false);
  });

  test("are drawn as if they held, without the rules that need not hold with them", () => {
    const mixed = { ...row, when: [...(row.when as unknown[]), { if: on, set: { color: "red" } }] };
    expect(drawnBy(mixed, 1).when).toEqual([
      { if: [], set: at(row, 0) },
      { if: [], set: { layout: "icon" } },
    ]);
    expect(drawnBy(mixed, 2).when).toEqual([{ if: [], set: { color: "red" } }]);
  });
});
