import { describe, expect, it } from "vitest";
import type { AnyCondition } from "../schema/conditions";
import { mostShown, type Shown } from "./most-shown";

const when = (...visibility: object[]): Shown => ({ visibility: visibility as AnyCondition[] });
const is = (entity: string, state: string | string[]) => ({ condition: "state", entity, state });
const not = (entity: string, state_not: string) => ({ condition: "state", entity, state_not });

describe("mostShown", () => {
  it("counts all of those that nothing hides", () => {
    expect(mostShown([])).toBe(0);
    expect(mostShown([{}, {}, {}])).toBe(3);
  });

  it("counts two that exclude each other once", () => {
    const lock = "input_boolean.lock";
    expect(mostShown([when(is(lock, "on")), when(is(lock, "off"))])).toBe(1);
    expect(mostShown([when(is(lock, "on")), when(not(lock, "on"))])).toBe(1);
    expect(mostShown([{}, when(is(lock, "on")), when(is(lock, "off")), {}])).toBe(3);
    // Another state than any that is named.
    expect(mostShown([when(not(lock, "on")), when(not(lock, "off"))])).toBe(2);
  });

  it("counts together those of different entities, and those that share a state", () => {
    expect(mostShown([when(is("lock.a", "locked")), when(is("lock.b", "unlocked"))])).toBe(2);
    expect(mostShown([when(is("fan.a", ["on", "idle"])), when(is("fan.a", "idle"))])).toBe(2);
  });

  it("needs every condition of one, also inside an and", () => {
    const all = { condition: "and", conditions: [is("a.b", "on"), is("a.c", "on")] };
    expect(mostShown([when(all), when(is("a.c", "off"))])).toBe(1);
    expect(mostShown([when(is("a.b", "on"), is("a.b", "off"))])).toBe(0);
  });

  it("takes one to show when it cannot tell", () => {
    expect(mostShown([when({ condition: "numeric_state", entity: "a.b", above: 1 }), {}])).toBe(2);
    expect(mostShown([when({ condition: "or", conditions: [] }), when(is("a.b", "on"))])).toBe(2);
    // No entity named, and a state read from another entity.
    expect(mostShown([when({ condition: "state", state: "on" }), when(is("a.b", "c.d"))])).toBe(2);
    const many = Array.from({ length: 12 }, (_, i) => when(is(`a.x${i}`, "on")));
    expect(mostShown([...many, when(is("a.x0", "off"))])).toBe(13);
  });
});
