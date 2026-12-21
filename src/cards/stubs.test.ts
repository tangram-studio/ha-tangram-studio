import { describe, expect, it } from "vitest";
import { resolveComponent } from "../tangram/resolve";
import { BUTTON_STUB, STUBS } from "./stubs";

describe("the card picker's starting configurations", () => {
  const all: [string, Record<string, unknown>][] = [
    ...Object.entries(STUBS),
    ["button", BUTTON_STUB],
  ];
  it.each(all)("%s is valid", (type, stub) => {
    const result = resolveComponent({ ...stub, type }, {});
    expect(result.ok ? [] : result.errors).toEqual([]);
  });
});
