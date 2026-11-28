import { describe, expect, test } from "vitest";
import { changesAt, rangeOf, rangeText, setAt, viewAt } from "./widths";

const half = rangeOf(180);
const section = rangeOf(370);
const wide = rangeOf(760);
const button = { type: "button", entity: "switch.a", style: { padding: 8, icon_size: 24 } };

describe("widths", () => {
  test("each preview width stands for the widths nearest to it", () => {
    expect(half).toEqual({ condition: "width", below: 275 });
    expect(section).toEqual({ condition: "width", above: 275, below: 565 });
    expect(wide).toEqual({ condition: "width", above: 565 });
    expect(rangeText(section)).toBe("wider than 275 px and narrower than 565 px");
  });

  test("a change at one width is a when entry of its own, read back at that width only", () => {
    const next = setAt(button, half, "sub_buttons_position", "bottom");
    expect(next.when).toEqual([{ if: half, set: { sub_buttons_position: "bottom" } }]);
    expect(viewAt(next, half).sub_buttons_position).toBe("bottom");
    expect(viewAt(next, section).sub_buttons_position).toBeUndefined();
    const both = setAt(next, half, "icon", "mdi:power");
    expect(both.when).toHaveLength(1);
    expect(changesAt(both, half)).toEqual({ sub_buttons_position: "bottom", icon: "mdi:power" });
  });

  test("in a block, only what differs is kept", () => {
    const next = setAt(button, wide, "style", { padding: 16, icon_size: 24 });
    expect(changesAt(next, wide)).toEqual({ style: { padding: 16 } });
    expect(viewAt(next, wide).style).toEqual({ padding: 16, icon_size: 24 });
  });

  test("an action is kept whole, since a when entry replaces it", () => {
    const start = { ...button, tap_action: { action: "toggle", confirmation: true } };
    const next = setAt(start, half, "tap_action", { action: "more-info", confirmation: true });
    expect(changesAt(next, half)).toEqual({
      tap_action: { action: "more-info", confirmation: true },
    });
  });

  test("set back to the value at every width, the change and then the entry go", () => {
    const other = { if: { condition: "state", state: "on" }, set: { color: "red" } };
    const start = { ...button, when: [other] };
    const next = setAt(start, half, "icon", "mdi:power");
    expect(next.when).toEqual([other, { if: half, set: { icon: "mdi:power" } }]);
    expect(setAt(next, half, "icon", undefined).when).toEqual([other]);
    expect("when" in setAt(setAt(button, half, "icon", "x"), half, "icon", undefined)).toBe(false);
    expect(setAt(button, half, "style", { padding: 8, icon_size: 24 }).when).toBeUndefined();
  });
});
