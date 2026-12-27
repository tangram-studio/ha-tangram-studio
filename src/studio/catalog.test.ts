import { describe, expect, it } from "vitest";
import { marked, rank, slip, type Texts } from "./catalog";

const all: Texts[] = [
  {
    id: "cooker",
    texts: [
      { kind: "name", text: "cooker" },
      { kind: "about", text: "An appliance beside a light." },
    ],
  },
  {
    id: "light",
    texts: [
      { kind: "name", text: "light" },
      { kind: "entity", text: "Kitchen Ceiling" },
      { kind: "input", text: "brightness" },
      { kind: "place", text: "Home › Upstairs" },
    ],
  },
  { id: "light_row", texts: [{ kind: "name", text: "light_row" }] },
  {
    id: "climate",
    texts: [
      { kind: "name", text: "climate" },
      { kind: "file", text: "light.yaml" },
    ],
  },
];
const ids = (typed: string, loose = false) => rank(typed, all, loose).map(({ id }) => id);

describe("rank", () => {
  it("puts the name first, whole before its start, then what it is about, then its file", () => {
    expect(ids("light")).toEqual(["light", "light_row", "cooker", "climate"]);
    expect(ids("light row")).toEqual(["light_row"]);
  });
  it("finds what is in it and where it is, and says so", () => {
    expect(rank("kitchen", all)).toEqual([{ id: "light", why: "Entity: Kitchen Ceiling" }]);
    expect(rank("upst", all)).toEqual([{ id: "light", why: "Used in: Home › Upstairs" }]);
    expect(rank("light", all)[0]).toEqual({ id: "light" });
  });
  it("takes words from different places, and all of them", () => {
    expect(ids("kitchen light")).toEqual(["light"]);
    expect(ids("kitchen climate")).toEqual([]);
  });
  it("finds a kind of entity by what people call it", () => {
    expect(ids("thermostat")).toEqual(["climate"]);
    expect(ids("lamp")).toContain("light_row");
  });
  it("takes a slip only when asked to", () => {
    expect(ids("ligth")).toEqual([]);
    expect(ids("ligth", true)[0]).toBe("light");
    expect(ids("climte", true)).toEqual(["climate"]);
    expect(ids("zzzz", true)).toEqual([]);
  });
});

it("knows a slip", () => {
  expect(slip("light", "ligth")).toBe(true);
  expect(slip("light", "lght")).toBe(true);
  expect(slip("light", "lightt")).toBe(true);
  expect(slip("light", "night")).toBe(true);
  expect(slip("light", "nigth")).toBe(false);
});

it("marks what was found at the start of a word", () => {
  expect(marked("light_row", "row")).toEqual([
    { text: "light_", found: false },
    { text: "row", found: true },
  ]);
  expect(marked("Delight", "light")).toEqual([{ text: "Delight", found: false }]);
  expect(marked("a", "")).toEqual([{ text: "a", found: false }]);
});
