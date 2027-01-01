import { describe, expect, test } from "vitest";
import type { Node } from "../schema/check";
import { COMPONENT_LEVEL, STILL } from "../schema/components";
import { TABS, optionGroups } from "./component-form";
import {
  JOINED,
  amongSubs,
  blockLayout,
  blockSays,
  layoutOf,
  needOf,
  usualOf,
} from "./option-layout";

const types = Object.keys(COMPONENT_LEVEL);
/** Asked by the line itself, which can say nothing. */
const BY_LINE = ["show_subtitle", "show_value_line", "show_title"];
/** In a box of its own, after a theme's values (`cssBox`). */
const LAST = "css";

const inTab = (type: string, tab: string) =>
  optionGroups(type).filter((group) => group.tab === tab && group.block !== "style");

describe("the groups of a part's options", () => {
  test.each(types)("%s: has every option once", (type) => {
    for (const tab of TABS) {
      const groups = inTab(type, tab);
      if (tab === "look")
        expect(
          groups
            .at(-1)
            ?.fields.map(({ name }) => name)
            .includes(LAST),
        ).toBe(!STILL.has(type));
      const items = layoutOf(type, tab, groups, { type }).flatMap(({ items, rare }) => [
        ...items,
        ...rare,
      ]);
      const got = items.flatMap((item) =>
        item.kind === "field" ? (JOINED[item.field.name]?.parts ?? [item.field.name]) : [],
      );
      const own = groups.filter(({ block }) => !block).flatMap(({ fields }) => fields);
      const wanted = own
        .map(({ name }) => name)
        .filter((name) => !BY_LINE.includes(name) && name !== LAST);
      expect([...new Set(got)].filter((name) => wanted.includes(name)).sort()).toEqual(
        [...new Set(wanted)].sort(),
      );
      // The address of a picture is a line of its own under the choice of one.
      const twice = got.filter((name, at) => got.indexOf(name) !== at);
      expect(twice.filter((name) => name !== "picture")).toEqual([]);
      const blocks = items.flatMap((item) => (item.kind === "block" ? [item.group.block] : []));
      expect(blocks).toEqual(groups.flatMap(({ block }) => (block ? [block] : [])));
    }
  });

  test("a block has every option once, the most used first", () => {
    for (const type of types)
      for (const group of inTab(type, "general").filter(({ block }) => block)) {
        const { items, more } = blockLayout(group);
        const names = [...items, ...more].flatMap((item) =>
          item.kind === "field" ? [item.field.name] : [],
        );
        const wanted = group.fields.map(({ name }) => name).filter((name) => name !== "enabled");
        expect(names.sort()).toEqual(wanted.sort());
      }
  });

  test("asks apart what an input gives", () => {
    const names = (node: Node) =>
      layoutOf("button", "look", inTab("button", "look"), node)
        .flatMap(({ items, rare }) => [...items, ...rare])
        .flatMap((item) => (item.kind === "field" ? [item.field.name] : []));
    expect(names({ type: "button" })).toContain("long_text");
    expect(names({ type: "button", overflow: { $param: "overflow" } })).toContain("overflow");
    const icon = (node: Node) =>
      layoutOf("button", "general", inTab("button", "general"), node)
        .flatMap(({ items, rare }) => [...items, ...rare])
        .flatMap((item) => (item.kind === "field" ? [item.field.name] : []));
    expect(icon({ type: "button" })).toContain("shows");
    expect(icon({ type: "button", show_icon: { $param: "icon" } })).toEqual(
      expect.arrayContaining(["show_icon", "picture"]),
    );
  });
});

describe("options asked as one", () => {
  test("the icon's place", () => {
    const { read, write } = JOINED.shows!;
    for (const value of ["none", "picture", "icon"])
      expect(read(write({ type: "button" }, value))).toBe(value);
    // A picture's own address is not lost by a press on what is already chosen.
    const own = { type: "button", picture: "/local/a.png" };
    expect(write(own, "picture")).toEqual(own);
    expect(write(own, "icon")).toEqual({ type: "button" });
  });
  test("long text", () => {
    const { read, write } = JOINED.long_text!;
    for (const value of ["cut", "wrap", "scroll"])
      expect(read(write({ overflow: "wrap" }, value))).toBe(value);
    expect(write({ overflow: "scroll" }, "cut")).toEqual({});
  });
});

test("an option says what it needs", () => {
  const met = (node: Node, name: string, block?: string, entity?: string) =>
    needOf(node, name, block, { entity })?.met;
  const ring = { type: "shape", shape: "ring" };
  expect(met(ring, "size")).not.toBe(false);
  expect(met({ ...ring, place: { width: "50%" } }, "size")).toBe(false);
  const button = { type: "button" };
  expect(met(button, "icon")).toBe(true);
  expect(met({ ...button, show_icon: false }, "icon")).toBe(false);
  expect(met(button, "picture")).toBe(false);
  expect(met(button, "contrast")).toBe(false);
  expect(met({ ...button, tint: true }, "contrast")).toBe(true);
  expect(met(button, "contrast", undefined, "light.a")).toBe(true);
  expect(met({ ...button, tint: false }, "contrast", undefined, "light.a")).toBe(false);
  expect(met(button, "contrast", undefined, "sensor.a")).toBe(false);
  expect(met({ ...button, slider: { activation: "hold" } }, "hold_time", "slider")).toBe(true);
  expect(met({ ...button, slider: {} }, "hold_time", "slider")).toBe(false);
  expect(met(button, "use_light_color", undefined, "switch.a")).toBe(false);
  expect(met(button, "name")).toBeUndefined();
});

test("a closed block says what it has", () => {
  const slider = inTab("button", "general").find(({ block }) => block === "slider")!;
  expect(blockSays({ slider: {} }, slider, "light.a")).toBe("Brightness");
  expect(blockSays({ slider: { control: "hue", min: 1 } }, slider)).toBe("Hue, 1 set");
  expect(blockSays({}, slider)).toBe("");
});

test("an option left out says what it is then", () => {
  expect(usualOf("button", "shows")).toEqual({ words: "Icon", value: "icon" });
  expect(usualOf("button", "activation", "slider").value).toBe("swipe");
  expect(usualOf("button", "name").words).toBe("The entity's name");
});

test("every part has its groups in the same order", () => {
  const order = [
    "Text",
    "Icon",
    "own",
    "Controls",
    "When pressed",
    "Opens by itself",
    "Shown when",
    "Changes when",
  ];
  for (const type of types) {
    const sections = layoutOf(type, "general", inTab(type, "general"), { type });
    const known = sections.map(({ title }) => (order.includes(title) ? title : "own"));
    expect(known, type).toEqual(order.filter((title) => known.includes(title)));
  }
});

test("the width of another card is asked only among small buttons", () => {
  expect(amongSubs(["parts", 0, "sub_buttons", 1])).toBe(true);
  expect(amongSubs(["bottom", 0, "render"])).toBe(true);
  expect(amongSubs(["rows", 0])).toBe(false);
  expect(amongSubs([])).toBeUndefined();
  // What takes a slot's parts is not known there.
  expect(amongSubs(["sub_buttons", 0, "slots", "more", 0])).toBeUndefined();
  const width = (small?: boolean) =>
    needOf({ type: "ha_card" }, "width", undefined, { small })?.met;
  expect([width(false), width(true), width()]).toEqual([false, undefined, undefined]);
});
