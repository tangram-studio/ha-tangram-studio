import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, test } from "vitest";
import type { Node } from "../schema/check";
import { expose, insert, move, remove, setAt, type Draft } from "./draft";
import { diffLines, parseText, patchText, same } from "./yaml-text";

const FOLDER = new URL("../../dev/config/tangram/", import.meta.url);
const files = readdirSync(FOLDER)
  .filter((name) => name.endsWith(".yaml"))
  .map((name) => [name, readFileSync(new URL(name, FOLDER), "utf8")] as const);
const read = (text: string): Node => {
  const parsed = parseText(text);
  if ("error" in parsed) throw new Error(parsed.error);
  return parsed.value;
};
const comments = (text: string) => text.match(/(?<=^|\s)#.*$/gm) ?? [];

describe.each(files)("%s", (_name, text) => {
  const draft = read(text) as Draft;

  test("says nothing new: not a character changes", () => {
    expect(patchText(text, draft)).toBe(text);
  });

  test("one value: only its line changes", () => {
    const changed = { ...draft, tangram: "another" };
    const out = patchText(text, changed)!;
    expect(read(out)).toEqual(changed);
    const lines = diffLines(text, out, 0).filter((l) => l !== "gap" && l.kind === "added");
    expect(lines.length).toBeLessThanOrEqual(1);
  });

  test.each<[string, (d: Draft) => Draft]>([
    ["describe", (d) => ({ ...d, description: "New: with, {odd} # text" })],
    ["option", (d) => ({ ...d, render: setAt(d.render, ["style", "padding"], 7) })],
    ["expose", (d) => expose(d, ["name"], { type: "string" }).draft],
    ["add", (d) => insert(d, ["sub_buttons"], { type: "sub_button", icon: "mdi:a" })],
    ["add first", (d) => insert(d, ["sub_buttons"], { type: "sub_button", icon: "mdi:a" }, 0)],
    ["remove", (d) => remove(d, ["sub_buttons", 0])],
    ["move", (d) => move(d, ["sub_buttons", 0], 1)],
    [
      "no params",
      (d) => Object.fromEntries(Object.entries(d).filter(([key]) => key !== "params")) as Draft,
    ],
  ])("%s: says exactly that and keeps the comments at the top", (_what, change) => {
    const changed = change(draft);
    const out = patchText(text, changed)!;
    expect(read(out)).toEqual(changed);
    for (const comment of comments(text.split("\ntangram:")[0]!)) expect(out).toContain(comment);
  });
});

test("a line added leaves the others as they are, spaces too", () => {
  const text = "a: { b: [1, 2], c: {d: 1} }  # why\ne:\n  - {f: 1}\n";
  expect(patchText(text, { a: { b: [1, 2], c: { d: 1 } }, e: [{ f: 1 }], g: true })).toBe(
    `${text}g: true\n`,
  );
});

test("values are written so that Home Assistant reads them back", () => {
  const text = "a: 1 # one\nb: { c: x, d: y }\n";
  for (const value of [
    "on",
    "yes",
    "null",
    "1",
    "a, b",
    "}",
    "# x",
    "",
    "x: y",
    "012",
    "1:30",
    "~",
    true,
    2.5,
    null,
  ]) {
    const to = { a: value, b: { c: value, d: "y" } };
    const out = patchText(text, to)!;
    expect(read(out), out).toEqual(to);
    expect(out).toContain("# one");
  }
});

test("YAML 1.1, as Home Assistant reads it", () => {
  expect(read("a: on\nb: no\nc: 'on'\nd: 0x10\n")).toEqual({ a: true, b: false, c: "on", d: 16 });
});

test("changing a shared value is done right or not at all", () => {
  const text = "a: &x { v: 1 }\nb: *x\n";
  const to = { a: { v: 1 }, b: { v: 2 } };
  const out = patchText(text, to);
  if (out !== undefined) expect(read(out)).toEqual(to);
  const both = patchText(text, { a: { v: 2 }, b: { v: 2 } });
  if (both !== undefined) expect(read(both)).toEqual({ a: { v: 2 }, b: { v: 2 } });
});

test("line endings stay, and broken text is refused", () => {
  const out = patchText("a: 1\r\nb:\r\n  - 1\r\n", { a: 1, b: [1, 2] })!;
  expect(out).toBe("a: 1\r\nb:\r\n  - 1\r\n  - 2\r\n");
  expect(patchText("a: [", { a: 1 })).toBeUndefined();
  expect(patchText("- 1\n", { a: 1 })).toBeUndefined();
});

test("the diff shows the change and its surroundings", () => {
  const from = "a\nb\nc\nd\ne\nf\ng\n";
  expect(diffLines(from, from)).toEqual([]);
  expect(
    diffLines(from, from.replace("d", "D"), 1).map((l) => (l === "gap" ? l : l.kind[0] + l.text)),
  ).toEqual(["sc", "rd", "aD", "se"]);
  expect(same({ a: 1, b: [1] }, { b: [1], a: 1 })).toBe(true);
});

test("variants take another order, each with its comment", () => {
  const text = "tangram: a\nvariants:\n  One: { params: { x: 1 } }\n  # The second\n  Two: {}\n";
  const { variants, ...rest } = read(text) as { variants: Node };
  const to = { ...rest, variants: { Two: variants.Two, One: variants.One } };
  const out = patchText(text, to)!;
  expect(Object.keys(read(out).variants as Node)).toEqual(["Two", "One"]);
  expect(out).toContain("  # The second\n  Two: {}\n");
  expect(out).toContain("  One: { params: { x: 1 } }\n");
  expect(patchText(out, read(out))).toBe(out);
});

describe("what a file says is what the integration reads", () => {
  const cases = JSON.parse(
    readFileSync(new URL("../../tests/states_as_text.json", import.meta.url), "utf8"),
  ) as { what: string; yaml: string; read: Node }[];
  test.each(cases)("$what", ({ yaml, read: expected }) => {
    expect(read(yaml)).toEqual(expected);
    expect(patchText(yaml, expected)).toBe(yaml);
  });

  test("a line added beside one keeps what it says", () => {
    const text = "tangram: a\nwhen:\n  state: on\n  map: { off: x }\n";
    const to = { ...read(text), description: "b" };
    expect(read(patchText(text, to)!)).toEqual(to);
  });
});
