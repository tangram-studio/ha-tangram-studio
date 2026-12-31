import { ALIASES } from "../tangram/resolve";
import { merge } from "../tangram/extend";
import { describe, expect, test } from "vitest";
import { definitionSchema } from "../schema/tangram";
import { resolveInstance, type Tangrams } from "../tangram/resolve";
import * as d from "./draft";
import { mentions } from "./named";
import { breaks, rootsOf, usagesOf } from "./usage";

const draft = {
  tangram: "lamp",
  level: "card",
  render: {
    type: "button",
    entity: "light.a",
    slider: {},
    style: { padding: 4 },
    sub_buttons: [{ icon: "mdi:a" }, { icon: "mdi:b" }],
  },
};
const entry = (definition: unknown) => ({ file: "f", definition });

describe("options as parameters", () => {
  test("exposing keeps every existing place as it is", () => {
    const { draft: out, name } = d.expose(draft, ["style", "padding"], { type: "number", min: 0 });
    expect(name).toBe("padding");
    expect(out.params).toEqual({ padding: { type: "number", min: 0, default: 4 } });
    const before = resolveInstance({ tangram: "lamp" }, { lamp: entry(draft) });
    expect(resolveInstance({ tangram: "lamp" }, { lamp: entry(out) })).toEqual(before);
  });

  test("an exposed entity is required, of the same domain", () => {
    const { draft: out, sample } = d.expose(draft, ["entity"], { type: "entity" });
    expect(out.params).toEqual({ entity: { type: "entity", domain: "light", required: true } });
    expect(sample).toBe("light.a");
  });

  test("names do not collide, and blocks are part of them", () => {
    let out = d.expose(draft, ["sub_buttons", 0, "icon"], { type: "icon" }).draft;
    out = d.expose(out, ["sub_buttons", 1, "icon"], { type: "icon" }).draft;
    out = d.expose(out, ["slider", "control"], { type: "string" }).draft;
    expect(Object.keys(out.params as object)).toEqual(["icon", "icon_2", "slider_control"]);
    expect(definitionSchema.safeParse(out).success).toBe(true);
  });

  test("unbinding gives the value back", () => {
    const out = d.expose(draft, ["style", "padding"], { type: "number" }).draft;
    expect(d.unbind(out, ["style", "padding"]).render).toEqual(draft.render);
    const entity = d.expose(draft, ["entity"], { type: "entity" }).draft;
    expect(d.unbind(entity, ["entity"], "light.a").render).toEqual(draft.render);
  });

  test("removing a parameter unbinds all its uses, inside lists too", () => {
    let out = d.expose(draft, ["style", "padding"], { type: "number" }).draft;
    out = d.bind(out, ["style", "icon_size"], "padding");
    expect(d.usesOfParam(out, "padding")).toEqual([
      ["style", "padding"],
      ["style", "icon_size"],
    ]);
    const gone = d.removeParam(out, "padding");
    expect((gone.render as typeof draft.render).style).toEqual({ padding: 4, icon_size: 4 });
    expect(gone).not.toHaveProperty("params");
  });

  test("renaming renames every reference, never onto another", () => {
    const out = d.expose(draft, ["entity"], { type: "entity" }).draft;
    const renamed = d.renameParam(out, "entity", "light");
    expect((renamed.render as typeof draft.render).entity).toEqual({ $param: "light" });
    expect(d.setParam(out, "light", { type: "string" })).toSatisfy(
      (both: d.Draft) => d.renameParam(both, "entity", "light") === both,
    );
    const opens = (area: string) => ({ action: "popup", params: { area: { $param: area } } });
    const tap = d.setParam(out, "tap", { type: "action", default: opens("entity") });
    expect(d.renameParam(tap, "entity", "light").params).toMatchObject({
      tap: { default: opens("light") },
    });
  });
});

describe("structure", () => {
  test("slots are declared and placed, and removed from both", () => {
    const out = d.addSlot(draft, ["sub_buttons"], "sub_button");
    expect(out.slots).toEqual({ extra: { accepts: "sub_button" } });
    expect(d.usesOfSlot(out, "extra")).toEqual([["sub_buttons", 2]]);
    expect(d.removeSlot(out, "extra")).toEqual(draft);
  });

  test("moving stays inside the list", () => {
    const render = d.move(draft, ["sub_buttons", 0], 1).render as typeof draft.render;
    expect(render.sub_buttons.map((s) => s.icon)).toEqual(["mdi:b", "mdi:a"]);
    expect(d.move(draft, ["sub_buttons", 0], -1)).toBe(draft);
  });

  test("removing the last sub-button removes the list, but a list keeps its rows", () => {
    const once = d.remove(draft, ["sub_buttons", 0]);
    expect(d.remove(once, ["sub_buttons", 0]).render).not.toHaveProperty("sub_buttons");
    const list = { render: { type: "list", rows: [{ entity: "a.b" }] } };
    expect(d.remove(list, ["rows", 0]).render).toEqual({ type: "list", rows: [] });
  });

  test("an empty slider stays, an empty style goes", () => {
    expect(d.setAt({ slider: { live: true } }, ["slider", "live"], undefined)).toEqual({
      slider: {},
    });
    expect(d.setAt({ style: { padding: 1 } }, ["style", "padding"], undefined)).toEqual({});
  });

  test("the outline names children without a type, slots and tangrams with slots", () => {
    const tangrams: Tangrams = {
      inner: entry({ tangram: "inner", slots: { more: { accepts: "row" } }, render: {} }),
    };
    const tree = d.outline(
      {
        type: "section",
        cards: [
          { type: "button", sub_buttons: [{ icon: "mdi:a" }, { $slot: "x" }] },
          { type: "tangram", tangram: "inner", slots: { more: [{ entity: "a.b" }] } },
        ],
      },
      tangrams,
    );
    const [button, inner] = tree.groups[0]!.items;
    expect(button!.groups[0]!.items.map((i) => [i.kind, i.type])).toEqual([
      ["component", "sub_button"],
      ["slot", "x"],
    ]);
    expect(inner!.groups[0]!.items[0]).toMatchObject({
      type: "row",
      path: ["cards", 1, "slots", "more", 0],
    });
  });

  test("a part made a tangram of its own looks the same", () => {
    const given = { tangram: "lamp", params: { icon: "mdi:z", padding: 9 } };
    let out = d.expose(draft, ["sub_buttons", 0, "icon"], { type: "icon" }).draft;
    out = d.expose(out, ["style", "padding"], { type: "number" }).draft;
    const before = resolveInstance(given, { lamp: entry(out) });
    const parts = d.extract(out, ["sub_buttons", 0], "dot", "sub_button")!;
    expect(Object.keys(parts.definition.params as object)).toEqual(["icon"]);
    const after = { lamp: entry(parts.draft), dot: entry(parts.definition) };
    expect(resolveInstance(given, after)).toEqual(before);
    // Every way of using a parameter goes along: in a text, a loop, a condition and a template.
    const users: Record<string, unknown> = {
      room: { icon: "mdi:a", title: { text: "In ${room}" } },
      unit: { icon: "mdi:a", title: { template: "{{ 1 }} {{ params['unit'] }}" } },
      extra: { icon: "mdi:a", tap_action: { action: "none" }, title: { template: "{{ params }}" } },
    };
    for (const [name, part] of Object.entries(users)) {
      const from = {
        ...draft,
        params: {
          room: { type: "string", default: "Hall" },
          unit: { type: "string", default: "W" },
          extra: { type: "string" },
        },
        render: { ...draft.render, sub_buttons: [part] },
      };
      const made = d.extract(from, ["sub_buttons", 0], "dot", "sub_button")!;
      const wanted = name === "extra" ? ["room", "unit", "extra"] : [name];
      expect(Object.keys(made.definition.params as object)).toEqual(wanted);
      expect(
        resolveInstance(
          { tangram: "lamp" },
          { lamp: entry(made.draft), dot: entry(made.definition) },
        ).ok,
      ).toBe(true);
    }
    const slotted = d.addSlot(draft, ["sub_buttons"], "sub_button");
    expect(d.extract(slotted, [], "x", "button")).toBeUndefined();
  });

  test("a part made for each item of a list cannot be taken out", () => {
    const looped = {
      tangram: "strip",
      level: "card",
      params: { plugs: { type: "list", of: { type: "entity" } } },
      render: {
        type: "button",
        sub_buttons: [{ $each: "plugs", as: "plug", render: { entity: { $item: "plug" } } }],
      },
    };
    const at = ["sub_buttons", 0, "render"];
    expect(d.extract(looped, at, "x", "sub_button")).toBeUndefined();
    const free = d.setAt(looped, ["render", ...at, "entity"], "switch.a");
    expect(d.extract(free, at, "x", "sub_button")).toBeDefined();
  });

  test("a renamed parameter is renamed in templates, loops and variants", () => {
    const from = {
      tangram: "lamp",
      level: "card",
      params: { room: { type: "string" }, rooms: { type: "list", of: { type: "string" } } },
      slots: { more: { accepts: "sub_button" } },
      render: {
        type: "button",
        title: { template: "{{ params.room }} {{ params['room'] }} {{ params.rooms }} {{ room }}" },
        sub_buttons: [
          { $each: "rooms", as: "room", render: { title: { text: "${room}" } } },
          { title: { text: "params.room ${room}" } },
        ],
      },
      variants: { a: { params: { room: "Hall", rooms: [] }, slots: { more: [] } }, b: {} },
    };
    const to = d.renameSlot(d.renameParam(from, "room", "place"), "more", "extra");
    expect(to.render).toEqual({
      type: "button",
      title: {
        template: "{{ params.place }} {{ params['place'] }} {{ params.rooms }} {{ room }}",
      },
      sub_buttons: [
        { $each: "rooms", as: "room", render: { title: { text: "${room}" } } },
        { title: { text: "params.room ${place}" } },
      ],
    });
    expect(to.variants).toEqual({
      a: { params: { place: "Hall", rooms: [] }, slots: { extra: [] } },
      b: {},
    });
    const gone = d.removeParam(from, "room", "Hall");
    expect(gone.variants).toEqual({ a: { params: { rooms: [] }, slots: { more: [] } }, b: {} });
    expect((gone.render as { title: unknown }).title).toEqual({
      template: '{{ ("Hall") }} {{ ("Hall") }} {{ params.rooms }} {{ room }}',
    });
  });

  test("a broken draft has an outline too", () => {
    for (const bad of [
      undefined,
      null,
      5,
      [],
      {},
      { type: 5 },
      { type: "button", sub_buttons: 1 },
    ]) {
      expect(() => d.outline(bad, {})).not.toThrow();
    }
  });

  test("every starter is valid", () => {
    for (const type of [
      "button",
      "list",
      "section",
      "ha_card",
      "sub_button",
      "icon",
      "text",
      "slider",
      "stepper",
      "row",
      "badge",
    ]) {
      const render = d.starter(type, "light.a");
      const definition = { tangram: "t", render };
      const result = resolveInstance({ tangram: "t" }, { t: entry(definition) });
      expect(result, type).toMatchObject({ ok: true });
    }
  });

  test("ids from names", () => {
    expect(d.slug(" Kitchen – Light 2 ")).toBe("kitchen_light_2");
    expect(d.slug("2 lamps")).toBe("lamps");
    expect(d.unique("a", ["a", "a_2"])).toBe("a_3");
  });
});

describe("usage", () => {
  const before: Tangrams = {
    lamp: entry({
      ...draft,
      params: { entity: { type: "entity", required: true } },
      render: { type: "button", entity: { $param: "entity" } },
    }),
    pair: entry({
      tangram: "pair",
      level: "section",
      render: {
        type: "section",
        cards: [{ type: "tangram", tangram: "lamp", params: { entity: "light.b" } }],
      },
    }),
  };
  const roots = rootsOf([
    {
      title: "Home",
      url: "/home",
      config: {
        views: [
          {
            title: "First",
            path: "first",
            badges: [{ type: "custom:tangram-badge", tangram: "other" }],
            sections: [
              {
                cards: [
                  {
                    type: "vertical-stack",
                    cards: [
                      {
                        type: "custom:tangram-card",
                        tangram: "lamp",
                        params: { entity: "light.a" },
                        visibility: [],
                      },
                    ],
                  },
                ],
              },
              { strategy: { type: "custom:tangram", tangram: "pair" } },
            ],
          },
        ],
      },
    },
    { title: "Generated", url: "/map", config: { strategy: { type: "map" } } },
  ]);

  test("found in stacks, badges and section strategies", () => {
    expect(roots.map((r) => r.config.tangram)).toEqual(["other", "lamp", "pair"]);
    expect(usagesOf("lamp", roots, before).map((u) => u.where)).toEqual([
      "Home › First",
      "Tangram pair",
    ]);
    expect([
      ...mentions({
        type: "tangram",
        tangram: "x",
        slots: { a: [{ type: "tangram", tangram: "y" }] },
      }),
    ]).toEqual(["x", "y"]);
  });

  test("a change that breaks places names each, and only those", () => {
    const lamp = { ...(before.lamp!.definition as object) } as d.Draft;
    const after = { ...before, lamp: entry(d.renameParam(lamp, "entity", "light")) };
    expect(breaks(roots, before, after, []).map((b) => b.where)).toEqual([
      "Home › First",
      "Home › First",
      "Tangram pair",
    ]);
    expect(breaks(roots, before, { ...before }, [])).toEqual([]);
  });
});

test("a use by an old name counts, and says so", () => {
  const tangrams = {
    new_name: { file: "a.yaml", definition: { tangram: "new_name" } },
    [ALIASES]: { old_name: "new_name" },
  };
  const card = { type: "custom:tangram-card", tangram: "old_name" };
  const roots = [{ where: "Home", url: "/home", config: card, fixed: true }];
  expect(usagesOf("new_name", roots, tangrams)).toEqual([
    { where: "Home", url: "/home", fixed: true, as: "old_name" },
  ]);
});

describe("inputs that do nothing", () => {
  const light = {
    tangram: "std_light",
    params: {
      entity: { type: "entity", required: true },
      name: { type: "string" },
      slider: { type: "slider", default: { show_value: "always" } },
      area: { type: "area" },
      press: { type: "action", default: { target: { area_id: { $param: "area" } } } },
    },
    slots: { more: { accepts: "sub_button" } },
    render: {
      type: "button",
      entity: { $param: "entity" },
      name: "${name}, dimmed",
      slider: { $param: "slider" },
      tap_action: { $param: "press" },
      sub_buttons: [{ $slot: "more" }],
    },
  };

  test("has none where each is used, in a text or another's default too", () => {
    expect(d.idle(light)).toEqual({ params: [], slots: [] });
  });

  test("has those that one that extends it wrote over, but not one that has to be given", () => {
    const steps = merge(light, {
      tangram: "steps",
      extends: "std_light",
      render: { slider: { step: 20 }, sub_buttons: [], entity: "light.demo" },
    });
    expect(d.idle(steps)).toEqual({ params: ["slider"], slots: ["more"] });
  });
});

describe("list parameters in a draft", () => {
  const draft: d.Draft = {
    tangram: "socket",
    level: "card",
    params: { gangs: { type: "list", of: { type: "entity" } }, name: { type: "string" } },
    render: {
      type: "button",
      sub_buttons: [
        {
          $each: "gangs",
          render: { type: "sub_button", entity: { $item: "gangs" }, name: { $param: "name" } },
        },
      ],
    },
  };

  test("counts a loop as a use of its list", () => {
    expect(d.usesOfParam(draft, "gangs")).toEqual([["sub_buttons", 0]]);
    expect(d.usesOfParam(draft, "name")).toEqual([["sub_buttons", 0, "render", "name"]]);
    expect(d.hasReference(draft.render)).toBe(true);
  });

  test("renames the loop with its list, keeping the items' name and what is inside", () => {
    const renamed = d.renameParam(d.renameParam(draft, "gangs", "outlets"), "name", "title");
    expect((renamed.render as { sub_buttons: unknown[] }).sub_buttons[0]).toEqual({
      $each: "outlets",
      as: "gangs",
      render: { type: "sub_button", entity: { $item: "gangs" }, name: { $param: "title" } },
    });
  });

  test("removes the loop with its list", () => {
    expect(d.removeParam(draft, "gangs").render).toEqual({ type: "button", sub_buttons: [] });
  });
});

describe("each item of a list among the values of an option", () => {
  const action = (target?: unknown) => ({
    tangram: "t",
    level: "card",
    params: {
      lights: { type: "list", of: { type: "entity" } },
      strips: { type: "list", of: { name: { type: "string" }, switch: { type: "entity" } } },
      words: { type: "list", of: { type: "string" } },
    },
    render: {
      type: "button",
      tap_action: { action: "perform-action", perform_action: "light.turn_off", target },
    },
  });
  const at = ["tap_action", "target", "entity_id"];

  test("only lists with such a value are offered", () => {
    expect(d.listsOf(action(), at, "entity")).toEqual(["lights", "strips"]);
    expect(d.listsOf(action(), at, "string")).toEqual(["strips", "words"]);
  });

  test("they come after what is there, by the field that fits, and reach the action", () => {
    const one = d.addEach(action({ entity_id: "light.own" }), at, "lights", "entity");
    const both = d.addEach(one, at, "strips", "entity");
    expect(d.getAt(both.render, at)).toEqual([
      "light.own",
      { $each: "lights", as: "light", render: { $item: "light" } },
      { $each: "strips", as: "strip", render: { $item: "strip.switch" } },
    ]);
    const params = { lights: ["light.a", "light.b"], strips: [{ name: "S", switch: "switch.s" }] };
    const made = resolveInstance({ tangram: "t", params }, { t: { file: "t", definition: both } });
    expect(made.ok && d.getAt(made.config, at)).toEqual([
      "light.own",
      "light.a",
      "light.b",
      "switch.s",
    ]);
  });
});

describe("$if in a draft", () => {
  const draft: d.Draft = {
    tangram: "socket",
    level: "card",
    params: { right: { type: "entity" } },
    render: {
      type: "button",
      sub_buttons: [{ $if: "right", render: { type: "sub_button", entity: { $param: "right" } } }],
    },
  };
  const subs = (one: d.Draft) => (one.render as { sub_buttons: unknown[] }).sub_buttons;

  test("is a use of its parameter, renamed with it", () => {
    expect(d.usesOfParam(draft, "right")).toEqual([["sub_buttons", 0]]);
    expect(subs(d.renameParam(draft, "right", "second"))[0]).toEqual({
      $if: "second",
      render: { type: "sub_button", entity: { $param: "second" } },
    });
  });

  test("removing the parameter removes the part, or keeps it with the value put in", () => {
    expect(subs(d.removeParam(draft, "right"))).toEqual([]);
    expect(subs(d.removeParam(draft, "right", "switch.b"))).toEqual([
      { type: "sub_button", entity: "switch.b" },
    ]);
  });
});

describe("tangrams in Home Assistant's dashboard editor", () => {
  const section = (tangram: string, params: unknown) =>
    entry({ tangram, level: "section", params, render: { type: "section", cards: [] } });
  const std = section("room", { name: { type: "string" } });
  const hall = section("hall", { area: { type: "string", required: true } });

  test("a section tangram's own entry adds a section of it, with what it needs filled in", () => {
    const tangrams = { room: std, lamp: entry(draft), hall } as Tangrams;
    expect(d.sectionStub(tangrams, ["light.a"], "hall")).toEqual({
      type: "custom:tangram",
      tangram: "hall",
      params: { area: "Area" },
    });
  });

  test("a section starts from the tangram named; from one that is gone, an empty one", () => {
    expect(d.sectionStub({ room: std, hall } as Tangrams, [], "room")).toMatchObject({
      type: "custom:tangram",
      tangram: "room",
    });
    expect(d.sectionStub({ lamp: entry(draft) } as Tangrams, [], "room")).toEqual({
      type: "custom:tangram",
      tangram: "",
    });
  });

  test("a card tangram's own entry adds a Tangram card of it, with what it needs filled in", () => {
    const tangrams = {
      lamp: entry({ ...draft, params: { name: { type: "string", required: true } } }),
    };
    expect(d.cardStub(tangrams as Tangrams, [], "lamp")).toEqual({
      type: "custom:tangram-card",
      tangram: "lamp",
      params: { name: "Name" },
    });
  });

  test("starts as the first use does, a section without that use's cards", () => {
    const tangrams = {
      lamp: entry({
        ...draft,
        params: { light: { type: "entity", required: true } },
        slots: { extra: { accepts: "sub_button" } },
      }),
      hall,
    } as Tangrams;
    const use = { params: { light: "light.b" }, slots: { extra: [{ icon: "mdi:star" }] } };
    const card = d.cardStub(tangrams, ["light.a"], "lamp", use);
    expect(card).toEqual({ type: "custom:tangram-card", tangram: "lamp", ...use });
    expect((card.slots as typeof use.slots).extra).not.toBe(use.slots.extra);
    expect(
      d.sectionStub(tangrams, [], "hall", { params: { area: "Hall" }, slots: { cards: [{}] } }),
    ).toEqual({ type: "custom:tangram", tangram: "hall", params: { area: "Hall" } });
  });

  test("picks an entity only of a kind the tangram names, in lists too", () => {
    const required = { type: "entity", required: true };
    const tangrams = {
      lamp: entry({
        ...draft,
        params: {
          any: required,
          light: { ...required, domain: "light" },
          rows: { type: "list", min: 1, required: true, of: { entity: required } },
        },
      }),
    } as Tangrams;
    expect(d.cardStub(tangrams, ["button.restart", "light.a"], "lamp").params).toEqual({
      light: "light.a",
      rows: [{}],
    });
  });

  test("a card starts from the tangram named; one that is gone gives an empty one", () => {
    const tangrams = { light: entry({ ...draft, tangram: "light" }) } as Tangrams;
    expect(d.cardStub(tangrams, [], "light")).toMatchObject({ tangram: "light" });
    expect(d.cardStub({} as Tangrams, [], "lamp")).toEqual({
      type: "custom:tangram-card",
      tangram: "",
    });
  });
});

describe("the parameters an instance lacks", () => {
  test("names each required one with no default and no value", () => {
    const params = {
      entity: { type: "entity", domain: "lock", required: true },
      name: { type: "string" },
      icon: { type: "icon", required: true, default: "mdi:lock" },
    } as const;
    expect(d.lacking({ params }, { params: { name: "Door" } })).toEqual(["entity"]);
    expect(d.lacking({ params }, { params: { entity: "lock.front" } })).toEqual([]);
    const here = { "lock.front": {} };
    expect(d.unusable({ params }, { params: { entity: "lock.front" } }, here)).toBe(false);
    expect(d.unusable({ params }, { params: { entity: "lock.gone" } }, here)).toBe(true);
    expect(d.unusable({ params }, { params: {} }, here)).toBe(true);
  });
});

describe("a sample entity for a parameter with no domain", () => {
  const entities = ["light.lamp", "sun.sun", "number.volume", "input_number.target"];
  const definition = {
    params: { entity: { type: "entity", required: true } },
    variants: {
      Low: { params: { entity: "input_number.demo" } },
      High: { params: { entity: "number.demo" } },
    },
  } as const;

  test("is of a kind its variants use, in their order", () => {
    expect(d.sampleInstance(definition, "std_number", {}, entities).params).toEqual({
      entity: "input_number.target",
    });
  });

  test("else a light, a switch or a sensor, as before", () => {
    expect(
      d.sampleInstance({ params: definition.params }, "std_number", {}, entities).params,
    ).toEqual({
      entity: "light.lamp",
    });
  });
});

test("a list that needs items gets them, each filled in", () => {
  const definition = {
    params: {
      devices: {
        type: "list",
        min: 1,
        of: {
          switch: { type: "entity", domain: "switch", required: true },
          name: { type: "string" },
        },
      },
    },
  } as const;
  expect(
    d.sampleInstance(definition, "std_devices", {}, ["light.lamp", "switch.kettle"]).params,
  ).toEqual({ devices: [{ switch: "switch.kettle" }] });
});

test.each([
  ["pill", "Pill", [], "my_pill", "My Pill"],
  ["pill", "Pill", ["my_pill"], "my_pill_2", "My Pill 2"],
  ["my_pill", "My Pill", ["my_pill"], "my_pill_2", "My Pill 2"],
  ["my_pill_2", "My Pill 2", ["my_pill", "my_pill_2"], "my_pill_3", "My Pill 3"],
  ["my_theme", "Evening", ["my_theme"], "my_theme_2", "My Evening 2"],
])("a copy of the theme %s, %s, with %j there", (from, name, taken, id, called) => {
  expect(d.copyName(from, name, taken)).toEqual({ id, name: called });
});

describe("repeats and conditions as parts", () => {
  const room = {
    tangram: "room",
    level: "section",
    params: {
      lights: { type: "list", of: { type: "entity", domain: "light" } },
      strips: {
        type: "list",
        of: { name: { type: "string" }, outlets: { type: "list", of: { type: "entity" } } },
      },
      climate: { type: "entity" },
      name: { type: "string", required: true },
      on: { type: "boolean", default: true },
    },
    render: {
      type: "section",
      cards: [
        {
          $each: "lights",
          as: "light",
          render: { type: "button", entity: { $item: "light" }, name: "${light} in ${name}" },
        },
        { $if: "climate", render: { type: "button", sub_buttons: [{ icon: "mdi:a" }] } },
        { type: "button", entity: "light.a" },
      ],
    },
  };
  const cards = (draft: d.Draft): unknown[] => d.getAt(draft.render, ["cards"]) as unknown[];

  test("the outline has the part inside, with its own lists", () => {
    const tree = d.outline(room.render, {});
    const [each, given] = tree.groups[0]!.items;
    const [repeated] = each!.groups[0]!.items;
    expect([each!.kind, repeated!.type, repeated!.path]).toEqual([
      "each",
      "button",
      ["cards", 0, "render"],
    ]);
    expect([given!.kind, given!.groups]).toEqual(["if", []]);
    expect(given!.inner!.groups[0]!.items[0]!.path).toEqual([
      "cards",
      1,
      "render",
      "sub_buttons",
      0,
    ]);
    // Several parts each time are a list of their own, of what the list around it takes.
    const two = { type: "button", sub_buttons: [{ $each: "a", render: [{}, {}] }] };
    const group = d.outline(two, {}).groups[0]!.items[0]!.groups[0]!;
    expect(group.items.map((item) => item.type)).toEqual(["sub_button", "sub_button"]);
    expect(group.key).toEqual(["sub_buttons", 0, "render"]);
    expect(d.listOf([...group.key, 1])).toEqual(["sub_buttons"]);
  });

  test("a part goes in and out of a repeat, written as a list only once it is one", () => {
    const list = ["cards", 0, "render"];
    const heading = { type: "heading" };
    const one = d.getAt(room.render, list);
    const added = d.insert(room, list, heading);
    expect(d.getAt(added.render, list)).toEqual([one, heading]);
    expect(d.getAt(d.move(added, [...list, 1], -1).render, list)).toEqual([heading, one]);
    expect(d.getAt(d.remove(room, list).render, list)).toEqual([]);
    expect(d.placeIn(list)).toEqual({ list, index: 0 });
    expect(d.standsInList(room.render, list)).toBe(true);
    expect(d.standsInList(d.getAt(room.render, ["cards", 0]), ["render"])).toBe(false);
  });

  test("a condition is on one part, or holds several as a group does", () => {
    const part = { type: "button" };
    const loop = { $each: "fans", render: { $if: "on", render: part } };
    const render = {
      type: "section",
      cards: [
        { $if: "a", render: loop },
        { $if: "a", render: [part, part] },
        { $if: "a", render: [part] },
      ],
    };
    const [one, two] = d.outline(render, {}).groups[0]!.items;
    expect([one!.inner!.kind, one!.groups]).toEqual(["each", []]);
    const [inLoop] = one!.inner!.groups[0]!.items;
    expect([inLoop!.kind, inLoop!.inner!.type]).toEqual(["if", "button"]);
    expect([two!.inner, two!.groups[0]!.items.length]).toEqual([undefined, 2]);

    // The repeat with a condition stands in the list, and what it repeats in the repeat.
    const each = ["cards", 0, "render"];
    const inside = [...each, "render"];
    expect(d.standsInList(render, each)).toBe(false);
    expect(d.standsInList(render, inside)).toBe(true);
    expect(d.standsInList(render, [...inside, "render"])).toBe(false);

    // Out of its list, a part takes a condition along that is on nothing else.
    expect(d.withCondition(render, inside)).toEqual(inside);
    expect(d.withCondition(render, ["cards", 1, "render", 0])).toEqual(["cards", 1, "render", 0]);
    expect(d.withCondition(render, ["cards", 2, "render", 0])).toEqual(["cards", 2]);
  });

  test("a part in a slot can take the item of the repeat the slot stands in", () => {
    const used = {
      tangram: "each_light",
      params: { lights: { type: "list", of: { type: "entity" } } },
      slots: { card: { accepts: "card" } },
      render: {
        type: "group",
        cards: [{ $each: "lights", as: "light", render: { $slot: "card" } }],
      },
    };
    const tangrams = { each_light: { file: "", origin: "studio", definition: used } } as never;
    const draft = {
      render: {
        type: "tangram",
        tangram: "each_light",
        slots: { card: [{ type: "button", entity: "light.a" }] },
      },
    };
    const at = ["slots", "card", 0];
    expect(d.itemsAt(draft, at, tangrams).map(({ item }) => item)).toEqual(["light"]);
    expect(d.itemsAt(draft, at)).toEqual([]);
    expect(d.getAt(d.ofItsLoop(draft, at, tangrams).render, at)).toEqual({
      type: "button",
      entity: { $item: "light" },
    });
    expect(d.leavesLoop(d.ofItsLoop(draft, at, tangrams), at, [], tangrams)).toBe(true);
  });

  test("an option can take the item, or a field of it", () => {
    const at = ["cards", 0, "render", "entity"];
    expect(d.itemsAt(room, at)).toEqual([
      { item: "light", kind: { type: "entity", domain: "light" } },
    ]);
    expect(d.itemsAt(room, ["cards", 2, "entity"])).toEqual([]);
    const strips = d.showIf(room, ["cards", 2], { $if: "on" });
    const over = d.repeat(strips, ["cards", 2], "strips", {});
    expect(d.listsAt(over, ["cards", 2, "render"])).toEqual([
      "lights",
      "strips",
      { $item: "strip.outlets" },
    ]);
    expect(d.conditionsOf(room)).toEqual(["lights", "strips", "climate", "on"]);
  });

  test("repeating a part gives it each item's entity", () => {
    expect(cards(d.repeat(room, ["cards", 2], "lights", {}))[2]).toEqual({
      $each: "lights",
      as: "light",
      render: { type: "button", entity: { $item: "light" } },
    });
    const light = entry({ params: { entity: { type: "entity" } }, render: { type: "button" } });
    const nested = d.setAt(room, ["render", "cards", 2], {
      type: "tangram",
      tangram: "light",
      params: { entity: "light.a" },
    });
    expect(cards(d.repeat(nested, ["cards", 2], "lights", { light }))[2]).toMatchObject({
      render: { params: { entity: { $item: "light" } } },
    });
  });

  test("an input that gave a repeated part its one entity goes, with what else it gave", () => {
    const one: d.Draft = {
      params: { entity: { type: "entity" }, name: {}, tall: { type: "boolean" } },
      render: {
        type: "group",
        cards: [
          {
            type: "button",
            entity: { $param: "entity" },
            name: { $param: "name" },
            large: { $param: "tall" },
          },
        ],
      },
    };
    const over = d.repeat(one, ["cards", 0], { filter: { domain: "light" } }, {});
    expect(cards(over)[0]).toMatchObject({
      render: { type: "button", entity: { $item: expect.any(String) }, large: { $param: "tall" } },
    });
    expect(d.getAt(over.render, ["cards", 0, "render"])).not.toHaveProperty("name");
    expect(over.params).toEqual({ tall: { type: "boolean" } });
    // One that something else uses as well stays.
    const both = d.setAt(one, ["render", "name"], { $param: "entity" }) as d.Draft;
    expect(d.repeat(both, ["cards", 0], { filter: { domain: "light" } }, {}).params).toHaveProperty(
      "entity",
    );
  });

  test("the item can be renamed, in options and in texts", () => {
    expect(cards(d.renameItem(room, ["cards", 0], "lamp"))[0]).toEqual({
      $each: "lights",
      as: "lamp",
      render: { type: "button", entity: { $item: "lamp" }, name: "${lamp} in ${name}" },
    });
    // A loop inside whose items have the same name has its own.
    const inner = { $each: "strips", as: "light", render: { name: { $item: "light.name" } } };
    const shadowed = d.setAt(room, ["render", "cards", 0, "render"], {
      type: "button",
      name: { $index: "light" },
      sub_buttons: [inner],
    });
    expect(cards(d.renameItem(shadowed, ["cards", 0], "lamp"))[0]).toMatchObject({
      render: { name: { $index: "lamp" }, sub_buttons: [inner] },
    });
  });

  test("taking the repeat or the condition away leaves the part", () => {
    expect(cards(d.unwrap(room, ["cards", 0], "light.a"))[0]).toEqual({
      type: "button",
      entity: "light.a",
      name: "light.a in ${name}",
    });
    expect(cards(d.unwrap(room, ["cards", 0]))[0]).toEqual({ type: "button", name: " in ${name}" });
    expect(cards(d.unwrap(room, ["cards", 1]))[1]).toEqual({
      type: "button",
      sub_buttons: [{ icon: "mdi:a" }],
    });
    const several = d.setAt(room, ["render", "cards", 0, "render"], [{ type: "a" }, { type: "b" }]);
    expect(cards(d.unwrap(several, ["cards", 0]))).toHaveLength(4);
  });

  test("a part that uses the item stays inside the repeat", () => {
    const inside = d.setAt(room, ["render", "cards", 0, "render"], {
      type: "button",
      sub_buttons: [{ entity: { $item: "light" } }, { icon: "mdi:b" }],
    });
    const from = ["cards", 0, "render", "sub_buttons"];
    const other = ["cards", 1, "render", "sub_buttons"];
    expect(d.leavesLoop(inside, [...from, 0], other)).toBe(true);
    expect(d.leavesLoop(inside, [...from, 1], other)).toBe(false);
    expect(d.leavesLoop(inside, [...from, 0], from)).toBe(false);
    expect(d.leavesLoop(inside, ["cards", 0], other)).toBe(false);
  });

  test("a repeat without a list declares one", () => {
    const { draft: out, name } = d.addList({ render: {} }, "light");
    expect([name, out.params]).toEqual([
      "lights",
      { lights: { type: "list", of: { type: "entity", domain: "light" } } },
    ]);
    const made = d.addSwitch(out, "sub_button");
    expect(made.draft.params).toMatchObject({
      show_sub_button: { type: "boolean", default: true },
    });
  });
});

describe("finding an item, and conditions on one", () => {
  const titles: d.Draft = {
    params: {
      titles: {
        type: "list",
        of: {
          id: { type: "string", required: true },
          title: { type: "string" },
          lights: { type: "list", of: { type: "entity" } },
        },
      },
      plain: { type: "list", of: { type: "string" } },
      word: { type: "string" },
    },
    render: { type: "button", name: "Lights" },
  } as unknown as d.Draft;
  const found = () => d.findIn(titles, [], "titles").draft;

  test("a list with fields can be looked in, and a parameter names the item", () => {
    expect(d.tablesAt(titles, [])).toEqual(["titles"]);
    const { draft, param } = d.findIn(titles, [], "titles");
    expect(param).toBe("id");
    expect((draft.params as Record<string, unknown>).id).toEqual({
      type: "string",
      required: true,
    });
    expect(draft.render).toEqual({
      $find: "titles",
      where: { id: { $param: "id" } },
      as: "title",
      render: { type: "button", name: "Lights" },
    });
  });

  test("the outline has the part inside, and its options can take the item", () => {
    const tree = d.outline(found().render, {});
    expect([tree.kind, tree.inner!.path]).toEqual(["find", ["render"]]);
    expect(d.itemsAt(found(), ["render", "name"]).map(({ item }) => item)).toContain("title.title");
    // Its own item is not known where it is still being looked for.
    expect(d.itemsAt(found(), ["where", "id"])).toEqual([]);
  });

  test("a parameter has its new name in where and default too", () => {
    const draft = d.setAt(found(), ["render", "default"], {
      type: "button",
      name: { $param: "id" },
    });
    const { render } = d.renameParam(draft, "id", "section");
    expect(render).toMatchObject({
      where: { id: { $param: "section" } },
      default: { name: { $param: "section" } },
    });
    expect(d.renameParam(draft, "titles", "all").render).toMatchObject({
      $find: "all",
      as: "title",
    });
  });

  test("a condition on a field of the item follows its name, and is settled without it", () => {
    const at = ["render"];
    const asks = d.itemConditionsAt(found(), at);
    expect(asks).toEqual([{ $item: "title.title" }, { $item: "title.lights" }]);
    const draft = d.showIf(found(), at, { $if: asks[1]! });
    const inside = d.getAt(draft.render, ["render"]);
    expect(inside).toMatchObject({ $if: { $item: "title.lights" }, render: { type: "button" } });
    expect(d.renameItem(draft, [], "one").render).toMatchObject({
      as: "one",
      render: { $if: { $item: "one.lights" } },
    });
    expect(d.unwrap(draft, [], { id: "a", lights: ["light.a"] }).render).toEqual({
      type: "button",
      name: "Lights",
    });
  });

  test("where can be set and taken away, and keeps the items that have it", () => {
    const node = found().render as Record<string, unknown>;
    expect(Object.keys(d.withWhere(node, { id: "a" }))).toEqual(["$find", "as", "where", "render"]);
    expect(d.withWhere(node, {})).not.toHaveProperty("where");
    const items = [{ id: "a", on: true }, { id: "b" }, "c"];
    expect(d.kept(items, { id: "a", on: true }, (value) => value)).toEqual([items[0]]);
    expect(d.kept(items, undefined, (value) => value)).toEqual(items);
  });
});

describe("a line that is one text", () => {
  const given = { $param: "name" };
  test("is found alone or as the only item", () => {
    expect(d.textIn({ text: "Hall" })).toEqual({ path: ["text"], value: "Hall" });
    expect(d.textIn([{ text: "Hall" }])).toEqual({ path: [0, "text"], value: "Hall" });
    for (const line of [
      "state",
      undefined,
      false,
      [{ text: "a" }, "state"],
      { text: "a", icon: "b" },
    ])
      expect(d.textIn(line)).toBeUndefined();
  });
  test("is given by what gives its text", () => {
    expect(d.givenLine({ text: given })).toEqual(given);
    expect(d.givenLine(given)).toEqual(given);
    expect(d.givenLine({ text: "Hall" })).toEqual({ text: "Hall" });
  });
  test("becomes an input called after the option", () => {
    const draft = { tangram: "a", render: { type: "heading", title: { text: "Hall" } } };
    const made = d.expose(draft, ["title", "text"], { type: "string" }, "title");
    expect(made.draft).toEqual({
      tangram: "a",
      params: { title: { type: "string", default: "Hall" } },
      render: { type: "heading", title: { text: { $param: "title" } } },
    });
  });
});

describe("repeats over what Home Assistant has now", () => {
  const room: d.Draft = {
    tangram: "room",
    render: { type: "section", cards: [{ type: "button", entity: "light.a", name: "Lamp" }] },
  };
  const at = ["cards", 0];
  const over = d.repeat(room, at, d.filterFor(d.getAt(room.render, at)), {});

  test("start from the entity the part has, which each one then sets", () => {
    expect(d.getAt(over.render, at)).toEqual({
      $each: { filter: { domain: "light" } },
      as: "light",
      render: { type: "button", entity: { $item: "light" }, name: "Lamp" },
    });
    expect(d.liveKind(d.getAt(over.render, at))).toBe("filter");
    expect(d.loopsAt(over, [...at, "render"])).toMatchObject([
      { path: at, name: "light", of: { type: "entity" } },
    ]);
  });

  test("taken away, the part has the entity the preview had", () => {
    expect(d.unwrap(over, at, "light.a").render).toEqual(room.render);
  });

  test("over an attribute, the part stays as it was", () => {
    const source = { entity: "sensor.a", attribute: "x" };
    const items = d.repeat(room, at, source, {});
    expect(d.getAt(items.render, at)).toEqual({ $each: source, render: d.getAt(room.render, at) });
    expect(d.unwrap(items, at).render).toEqual(room.render);
  });

  test("over areas, a button is about the area instead of its entity", () => {
    const areas = d.repeat(room, at, { areas: {} }, {});
    expect(d.getAt(areas.render, at)).toEqual({
      $each: { areas: {} },
      as: "area",
      render: { type: "button", area: { $item: "area" }, name: "Lamp" },
    });
    expect(d.loopsAt(areas, [...at, "render"])).toMatchObject([
      { path: at, name: "area", of: { type: "area" } },
    ]);
  });

  test("over areas, a tangram takes the area where it asks for one", () => {
    const of = (type: string) => ({
      room_card: {
        file: "",
        origin: "file" as const,
        definition: { params: { where: { type } }, render: { type: "button" } },
      },
    });
    const uses = {
      tangram: "x",
      render: { type: "group", cards: [{ type: "tangram", tangram: "room_card" }] },
    };
    const over = (type: string) =>
      d.getAt(d.repeat(uses, ["cards", 0], { areas: {} }, of(type)).render, ["cards", 0, "render"]);
    expect(over("area")).toMatchObject({ params: { where: { $item: "area" } } });
    expect(over("string")).not.toHaveProperty("params");
  });
});

describe("a repeat so many at a time", () => {
  const params = { lights: { type: "list", of: { type: "entity" } } };
  const button = {
    type: "button",
    entity: { $item: "light" },
    tint: true,
    grid_options: { columns: 4 },
  };
  const one = { $each: "lights", as: "light", render: button };
  const draft = (each: unknown): d.Draft =>
    ({ params, render: { type: "group", cards: [each] } }) as unknown as d.Draft;
  const at = ["cards", 0];
  const inRow = {
    type: "stack",
    direction: "horizontal",
    parts: [{ $each: { $item: "row" }, as: "light", render: { ...button, frame: true } }],
  };

  test("puts its part in a row, and takes the row away again", () => {
    const four = d.splitBy(draft(one), at, 4);
    expect(d.getAt(four.render, at)).toEqual({
      $each: "lights",
      split: 4,
      as: "row",
      render: inRow,
    });
    const three = d.splitBy(four, at, 3).render;
    expect(d.getAt(three, [...at, "split"])).toBe(3);
    expect(d.splitBy(four, at, undefined)).toEqual(draft(one));
    const restFirst = {
      ...four,
      render: d.setAt(four.render, [...at, "rest_first"], true),
    } as d.Draft;
    expect(d.splitBy(restFirst, at, undefined)).toEqual(draft(one));
    expect(d.getAt(d.unwrap(four, at, ["light.a", "light.b"]).render, at)).toEqual({
      ...button,
      entity: "light.a",
    });
  });

  test("writes out the entity a filter gave by itself", () => {
    const live = { $each: { filter: { domain: "light" } }, render: { type: "button" } };
    const made = d.getAt(d.splitBy(draft(live), at, 2).render, [...at, "render", "parts", 0]);
    expect(made).toEqual({
      $each: { $item: "row" },
      as: "entity",
      render: { type: "button", frame: true, entity: { $item: "entity" } },
    });
  });

  test("gives a list to what is in it", () => {
    const four = d.splitBy(draft(one), at, 4);
    expect(d.itemsAt(four, [...at, "render", "gap"])).toEqual([
      { item: "row", kind: { type: "list", of: { type: "entity" } } },
    ]);
    expect(d.itemsAt(four, [...at, "render", "parts", 0, "render", "name"]).at(-1)).toEqual({
      item: "light",
      kind: { type: "entity" },
    });
  });
});

test("a tangram that draws a section goes where a group does, and is a section by itself", () => {
  const tangrams = {
    room: { file: "room.yaml", definition: { tangram: "room", render: { type: "section" } } },
  };
  expect(d.typeDrawn("room", tangrams)).toBe("section");
  expect(d.typeInside("room", tangrams)).toBe("group");
  expect(d.fits("room", "card", tangrams)).toBe(true);
  expect(d.fits("room", "row", tangrams)).toBe(false);
});
