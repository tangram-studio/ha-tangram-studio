import { describe, expect, test } from "vitest";
import type { Node } from "../schema/check";
import { resolveInstance, type Tangrams } from "../tangram/resolve";
import { definitionOf, getAt, type Draft } from "./draft";
import {
  addBeside,
  besideOf,
  grown,
  holderFor,
  holdersOf,
  inList,
  passedOn,
  pathAfter,
  replaced,
  separate,
  wrapIn,
} from "./grow";

const entry = (definition: Node) => ({ file: "t.yaml", definition });
const button = { type: "button", entity: "light.a" };
const drawn = (draft: Draft, tangrams: Tangrams, params: Node = {}) => {
  const result = resolveInstance(
    { type: "custom:tangram-card", tangram: "t", params },
    { ...tangrams, t: entry({ ...draft, tangram: "t" }) },
  );
  return result.ok ? result.config : result.errors;
};

describe("growing outwards", () => {
  test("every part but a section can be put in something", () => {
    expect(holdersOf("button")).toEqual(["group", "stack", "canvas", "section", "tabs", "popup"]);
    expect(holdersOf("row")).toEqual(["list", "stack", "canvas"]);
    expect(holdersOf("sub_button")).toEqual(["button", "stack", "canvas"]);
    expect(holdersOf("tab")).toEqual(["tabs"]);
    expect(holdersOf("popup")).toEqual(["section"]);
    expect(holdersOf("section")).toEqual([]);
    // Inside a section, not another one.
    expect(holdersOf("button", ["button", "group", "stack", "tabs", "popup"])).toEqual([
      "group",
      "stack",
      "tabs",
      "popup",
    ]);
  });

  test("what holds two parts is the likeliest for both", () => {
    expect(holderFor("button", "heading")).toBe("group");
    expect(holderFor("row", "row")).toBe("list");
    expect(holderFor("row", "heading")).toBe("stack");
    expect(holderFor("button", "divider")).toBe("stack");
    expect(holderFor("ha_card", "ha_card")).toBe("group");
    expect(holderFor("ha_card", "divider")).toBe("stack");
    expect(holderFor("ha_card", "row")).toBe("list");
    expect(holderFor("ha_card", "sub_button")).toBe("button");
    expect(holdersOf("ha_card").slice(-2)).toEqual(["list", "button"]);
    expect(holderFor("button", "nav_bar")).toBe("section");
    expect(holderFor("section", "button")).toBeUndefined();
    expect(besideOf("section")).toEqual([]);
    expect(besideOf("button")).toEqual(expect.arrayContaining(["heading", "list", "divider"]));
  });

  test("everything a part is put in is valid, and the part is where it says", () => {
    for (const type of ["button", "row", "sub_button", "badge", "tab", "heading", "slider"]) {
      const part: Node =
        type === "tab" ? { type, name: "A", cards: [] } : { type, entity: "light.a" };
      if (type === "heading") delete part.entity;
      for (const holder of holdersOf(type)) {
        const made = wrapIn({ render: part }, [], holder, type)!;
        expect(getAt(made.draft.render, made.path)).toEqual(part);
        expect([holder, type, drawn(made.draft, {})]).toEqual([
          holder,
          type,
          expect.objectContaining({ type: holder }),
        ]);
      }
    }
  });

  test("the outermost part goes in a group, and a header goes above it", () => {
    const made = wrapIn({ render: button }, [], "group", "button")!;
    const out = addBeside(made.draft, made.path, { type: "heading" }, false);
    expect(out.draft.render).toEqual({ type: "group", cards: [{ type: "heading" }, button] });
    expect(out.path).toEqual(["cards", 0]);
  });

  test("its size in the section goes to what is around it", () => {
    const render = { type: "section", cards: [{ ...button, grid_options: { columns: 6 } }] };
    const made = wrapIn({ render }, ["cards", 0], "stack", "button")!;
    expect(made.draft.render).toEqual({
      type: "section",
      cards: [{ type: "stack", parts: [button], grid_options: { columns: 6 } }],
    });
  });

  test("a part goes beside a repeat, or beside the part in it", () => {
    const each = { $each: "lights", as: "light", render: button };
    const draft = { render: { type: "group", cards: [each] } };
    expect(inList(draft.render, ["cards", 0, "render"])).toEqual(["cards", 0, "render"]);
    expect(inList(each, ["render"])).toEqual([]);
    const heading = { type: "heading" };
    const out = addBeside(draft, ["cards", 0], heading, true);
    expect(out.draft.render).toEqual({ type: "group", cards: [each, heading] });
    const within = addBeside(draft, ["cards", 0, "render"], heading, false);
    expect(within.path).toEqual(["cards", 0, "render", 0]);
    expect(within.draft.render).toEqual({
      type: "group",
      cards: [{ ...each, render: [heading, button] }],
    });
  });
});

describe("another part in its place", () => {
  const tangrams: Tangrams = {
    lamp: entry({
      tangram: "lamp",
      params: {
        light: { type: "entity", domain: "light", required: true },
        icon: { type: "icon" },
        size: { type: "number" },
      },
      slots: { more: { accepts: "sub_button" } },
      render: { type: "button", entity: { $param: "light" }, icon: { $param: "icon" } },
    }),
  };

  test("a button becomes a saved tangram on the same entity", () => {
    const old = { ...button, icon: "mdi:x", grid_options: { columns: 6 }, title: { text: "A" } };
    const next = { type: "tangram", tangram: "lamp", params: { light: "light.other" } };
    expect(replaced(old, next, tangrams)).toEqual({
      type: "tangram",
      tangram: "lamp",
      params: { light: "light.a", icon: "mdi:x" },
      grid_options: { columns: 6 },
    });
    // Not one it cannot take.
    expect(replaced({ type: "button", entity: "sensor.a" }, next, tangrams).params).toEqual({
      light: "light.other",
    });
  });

  test("a use of a tangram becomes a part on its entity, or a use of another", () => {
    const old = {
      type: "tangram",
      tangram: "lamp",
      params: { light: "light.a", icon: "mdi:x", size: 3 },
    };
    expect(replaced(old, { type: "row", entity: "sun.sun" }, tangrams)).toEqual({
      type: "row",
      entity: "light.a",
      icon: "mdi:x",
    });
    const other = { ...tangrams, two: { ...tangrams.lamp! } };
    expect(replaced(old, { type: "tangram", tangram: "two" }, other).params).toEqual(old.params);
  });

  test("another type keeps what is inside where it can", () => {
    const cards = [{ type: "heading", title: { text: "A" } }, button];
    const group = { type: "group", cards };
    const starter = (type: string): Node =>
      type === "tabs"
        ? {
            type,
            tabs: [
              { name: "First", cards: [] },
              { name: "Second", cards: [] },
            ],
          }
        : type === "stack"
          ? { type, parts: [{ type: "divider" }] }
          : { type, cards: [{ type: "heading" }] };
    expect(replaced(group, starter("section"), {})).toEqual({ type: "section", cards });
    expect(replaced(group, starter("stack"), {})).toEqual({ type: "stack", parts: cards });
    const tabs = replaced(group, starter("tabs"), {});
    expect(tabs).toEqual({ type: "tabs", tabs: [{ name: "First", cards }] });
    expect(replaced(tabs, starter("group"), {})).toEqual(group);
    // A pop-up's cards, not its header.
    expect(
      replaced(group, { type: "popup", hash: "a", header: [button], cards: [] }, {}),
    ).toMatchObject({ header: [button], cards });
    // Rows keep saying what they are where a list no longer does.
    expect(replaced({ type: "list", rows: [{ entity: "sun.sun" }] }, starter("stack"), {})).toEqual(
      { type: "stack", parts: [{ type: "row", entity: "sun.sun" }] },
    );
  });
});

describe("a tangram taken apart", () => {
  const lamp = {
    tangram: "lamp",
    params: {
      entity: { type: "entity", required: true },
      name: { type: "string" },
      extra: { type: "string" },
      lights: { type: "list", of: { type: "entity" } },
    },
    slots: { more: { accepts: "sub_button" } },
    render: {
      type: "button",
      entity: { $param: "entity" },
      title: { text: "The ${name}" },
      sub_buttons: [
        { icon: "mdi:a" },
        { $slot: "more" },
        { $if: "extra", render: { icon: "mdi:b" } },
        { $each: "lights", as: "light", render: { entity: { $item: "light" } } },
      ],
    },
  };
  const tangrams: Tangrams = { lamp: entry(lamp) };
  const taken = (use: Node, params?: Node, given: Node = {}) => {
    const draft: Draft = {
      ...(params && { params }),
      render: { type: "group", cards: [{ type: "tangram", tangram: "lamp", ...use }] },
    };
    const show = (one: Draft) => drawn(one, tangrams, given);
    const out = separate(draft, ["cards", 0], tangrams, show);
    if (out) expect(show(out)).toEqual(show(draft));
    return out && (getAt(out.render, ["cards", 0]) as Node);
  };

  test("draws the same, with what the use gave it written in", () => {
    const out = taken({
      params: { entity: "light.a", name: "Lamp" },
      slots: { more: [{ icon: "mdi:s" }] },
      style: { padding: 4 },
      grid_options: { columns: 6 },
    });
    expect(out).toMatchObject({
      type: "button",
      entity: "light.a",
      title: { text: "The Lamp" },
      style: { padding: 4 },
      grid_options: { columns: 6 },
    });
    expect(JSON.stringify(out)).not.toMatch(/\$param|\$slot|\$if|\$each|own_/);
  });

  test("keeps the links to the parameters outside, whatever their names", () => {
    const params = {
      name: { type: "entity", required: true },
      room: { type: "string" },
      all: { type: "list", of: { type: "entity" } },
    };
    const use = {
      params: {
        entity: { $param: "name" },
        name: { $param: "room" },
        extra: { $param: "room" },
        lights: { $param: "all" },
      },
    };
    const given = { name: "light.a", room: "Hall", all: ["light.b", "light.c"] };
    expect(taken(use, params, given)).toMatchObject({
      entity: { $param: "name" },
      title: { text: "The ${room}" },
      sub_buttons: [{ icon: "mdi:a" }, { $if: "room" }, { $each: "all", as: "light" }],
    });
  });

  test("a list written in the use comes out item by item", () => {
    const out = taken({ params: { entity: "light.a", name: "x", lights: ["light.b", "light.c"] } });
    expect((out!.sub_buttons as Node[]).map(({ entity }) => entity)).toEqual([
      undefined,
      "light.b",
      "light.c",
    ]);
  });

  test("not where the links would be lost", () => {
    const params = { room: { type: "entity", required: true } };
    const use = { params: { entity: { $param: "room" }, name: "x", lights: ["light.b"] } };
    expect(taken(use, params, { room: "light.a" })).toBeUndefined();
    expect(definitionOf(tangrams, "lamp")).toBe(lamp);
  });
});

describe("no group around a group", () => {
  const heading = { type: "heading" };
  const group = { type: "group", cards: [heading, button] };

  test("what goes beside a group goes among its cards", () => {
    const put = grown({ render: group }, [], { how: "after", item: heading }, {})!;
    expect(put).toEqual({
      draft: { render: { type: "group", cards: [heading, button, heading] } },
      path: ["cards", 2],
    });
    const first = grown({ render: group }, [], { how: "before", item: heading }, {})!;
    expect(first.path).toEqual(["cards", 0]);
  });

  test("a group put in a section, a pop-up or a tab gives it its cards", () => {
    const section = grown({ render: group }, [], { how: "in", holder: "section" }, {})!;
    expect(section.draft.render).toEqual({ type: "section", cards: [heading, button] });
    const tabs = grown({ render: group }, [], { how: "in", holder: "tabs" }, {})!;
    expect(getAt(tabs.draft.render, ["tabs", 0, "cards"])).toEqual([heading, button]);
  });

  test("one with options of its own is kept", () => {
    const styled = { ...group, theme: "glass" };
    const section = grown({ render: styled }, [], { how: "in", holder: "section" }, {})!;
    expect(section.draft.render).toEqual({ type: "section", cards: [styled] });
  });
});

describe("a saved tangram in a new one around it", () => {
  const params = {
    entity: { type: "entity", required: true, domain: "light" },
    name: { type: "string" },
    size: { type: "number", default: 2 },
  };
  const slots = { extra: { accepts: "sub_button" } };
  const definition = {
    tangram: "lamp",
    params,
    slots,
    render: {
      type: "button",
      entity: { $param: "entity" },
      name: { $param: "name" },
      sub_buttons: [{ $slot: "extra" }],
    },
  };
  const given = { params: { entity: "light.a" }, slots: {} };

  test("keeps its inputs, which reach the one inside", () => {
    const tangrams = { lamp: entry(definition) };
    const made = passedOn("lamp", definition, given, true);
    expect(made.params).toEqual(params);
    expect(made.slots).toEqual(slots);
    expect(made.samples).toEqual({ entity: "light.a" });
    const heading = { type: "heading", title: { text: "Lamps" } };
    const out = grown(
      { params: made.params, slots: made.slots, render: made.use },
      [],
      { how: "before", item: heading },
      tangrams,
    )!;
    expect(drawn(out.draft, tangrams, { entity: "light.b", name: "Desk" })).toMatchObject({
      type: "group",
      cards: [heading, { type: "button", entity: "light.b", name: "Desk" }],
    });
    // One left out here is left out there.
    expect(drawn(out.draft, tangrams, { entity: "light.b" })).toMatchObject({
      cards: [heading, { entity: "light.b" }],
    });
  });

  test("of a standard one, those it needs or was given", () => {
    const made = passedOn("lamp", definition, given, false);
    expect(Object.keys(made.params)).toEqual(["entity"]);
    expect(made.slots).toEqual({});
    expect(made.use).toEqual({
      type: "tangram",
      tangram: "lamp",
      params: { entity: { $param: "entity" } },
    });
  });
});

describe("taking a part out of its list", () => {
  test("another one is where it was, or one place up", () => {
    const gone = ["cards", 1];
    expect(pathAfter(["cards", 0], gone)).toEqual(["cards", 0]);
    expect(pathAfter(["cards", 2, "render", "parts", 1], gone)).toEqual([
      "cards",
      1,
      "render",
      "parts",
      1,
    ]);
    expect(pathAfter([], gone)).toEqual([]);
    expect(pathAfter(["badges", 2], gone)).toEqual(["badges", 2]);
  });

  test("what is in it goes with it", () => {
    expect(pathAfter(["cards", 1], ["cards", 1])).toBeUndefined();
    expect(pathAfter(["cards", 1, "render"], ["cards", 1])).toBeUndefined();
  });
});
