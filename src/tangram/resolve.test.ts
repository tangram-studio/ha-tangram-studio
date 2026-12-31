import { asFields } from "../schema/tangram";
import { describe, expect, it } from "vitest";
import { ALIASES, resolveComponent, resolveInstance, sourcesIn, type Tangrams } from "./resolve";

const tangrams = (...definitions: Record<string, unknown>[]): Tangrams =>
  Object.fromEntries(
    definitions.map((d) => [
      d.tangram as string,
      { file: `${d.tangram as string}.yaml`, definition: d },
    ]),
  );

const roomLight = {
  tangram: "room_light",
  level: "card",
  params: {
    light: { type: "entity", domain: "light", required: true },
    name: { type: "string" },
    slide: { type: "boolean", default: true },
  },
  slots: { extra: { accepts: "sub_button", max: 2 } },
  render: {
    type: "button",
    entity: { $param: "light" },
    name: { $param: "name" },
    slider: { enabled: { $param: "slide" } },
    sub_buttons: [{ type: "sub_button", icon: "mdi:star" }, { $slot: "extra" }],
  },
};

const errors = (instance: unknown, registry: Tangrams): string => {
  const result = resolveInstance(instance, registry);
  return result.ok ? "" : result.errors.join("\n");
};
const config = (instance: unknown, registry: Tangrams): unknown => {
  const result = resolveInstance(instance, registry);
  if (!result.ok) throw new Error(result.errors.join("\n"));
  return result.config;
};
const light = (extra = {}) => ({ tangram: "room_light", params: { light: "light.a", ...extra } });

describe("parameters", () => {
  it("fills in values, defaults, and leaves unset optional keys out", () => {
    expect(config(light(), tangrams(roomLight))).toEqual({
      type: "button",
      entity: "light.a",
      slider: { enabled: true },
      sub_buttons: [{ type: "sub_button", icon: "mdi:star" }],
    });
  });

  it("takes false for a line, as no line, where the option takes it", () => {
    const guarded = {
      tangram: "guarded",
      level: "card",
      params: { status: { type: "line", default: "state" } },
      render: { type: "button", entity: "switch.x", subtitle: { $param: "status" } },
    };
    const card = (params: Record<string, unknown>) => ({ tangram: "guarded", params });
    expect(config(card({ status: false }), tangrams(guarded))).toMatchObject({ subtitle: false });
    expect(config(card({ status: [] }), tangrams(guarded))).toMatchObject({ subtitle: [] });
    expect(errors(card({ status: 3 }), tangrams(guarded))).toContain(
      'input "status" must be a line of text, or false for none',
    );
  });

  it("keeps types: a false stays a boolean", () => {
    expect(config(light({ slide: false }), tangrams(roomLight))).toMatchObject({
      slider: { enabled: false },
    });
  });

  it.each([
    [{ colour: "red" }, 'unknown input "colour" (declared: light, name, slide)'],
    [{ constructor: 1 }, 'unknown input "constructor"'],
    [{ slide: "yes" }, 'input "slide" must be true or false'],
    [{ light: "switch.a" }, 'input "light" must be a light entity'],
    [{ light: "nonsense" }, 'input "light" must be an entity id'],
  ])("rejects %j", (params, message) => {
    expect(errors(light(params), tangrams(roomLight))).toContain(message);
  });

  it("requires required ones", () => {
    expect(errors({ tangram: "room_light" }, tangrams(roomLight))).toContain(
      'input "light" is required',
    );
  });

  it("never evaluates a value that looks like a reference", () => {
    const registry = tangrams({
      tangram: "t",
      level: "card",
      params: { act: { type: "action" } },
      render: { type: "button", tap_action: { $param: "act" } },
    });
    const act = { action: "x", data: { $param: "secret" } };
    // At the instance there is no parameter in scope, so this is an error, not a lookup.
    expect(errors({ tangram: "t", params: { act } }, registry)).toContain("not declared");
  });

  it("fills in an input that an action's default names", () => {
    const opens = (area: string) => ({
      tangram: "opens",
      params: {
        area: { type: "area", required: true },
        tap: {
          type: "action",
          default: { action: "popup", tangram: "x", params: { area: { $param: area } } },
        },
      },
      render: { type: "button", tap_action: { $param: "tap" } },
    });
    const popup = (area: unknown) => ({
      type: "button",
      tap_action: { action: "popup", tangram: "x", params: { area } },
    });
    const registry = tangrams(opens("area"));
    const params = { area: "kitchen" };
    expect(config({ tangram: "opens", params }, registry)).toEqual(popup("kitchen"));
    expect(errors({ tangram: "opens", params }, tangrams(opens("aera")))).toContain(
      'opens.yaml: params.tap.default.params.area: $param "aera" is not declared',
    );
  });

  it("reports an undeclared reference in the definition, naming the file", () => {
    const registry = tangrams({
      tangram: "t",
      level: "card",
      render: { type: "button", name: { $param: "nope" } },
    });
    expect(errors({ tangram: "t" }, registry)).toBe(
      't.yaml: render.name: $param "nope" is not declared',
    );
  });
});

describe("slots", () => {
  it("splices items in place", () => {
    const result = config(
      { ...light(), slots: { extra: [{ icon: "mdi:a" }, { type: "sub_button", icon: "mdi:b" }] } },
      tangrams(roomLight),
    );
    expect(result).toMatchObject({
      sub_buttons: [{ icon: "mdi:star" }, { icon: "mdi:a" }, { icon: "mdi:b" }],
    });
  });

  it.each([
    [{ other: [] }, 'unknown slot "other"'],
    [{ extra: [{}, {}, {}] }, 'slot "extra" takes at most 2, got 3'],
    [{ extra: [{ type: "icon" }] }, 'slot "extra" item 1 must be a sub_button'],
  ])("rejects %j", (slots, message) => {
    expect(errors({ ...light(), slots }, tangrams(roomLight))).toContain(message);
  });
});

describe("nesting", () => {
  const star = {
    tangram: "star",
    level: "part",
    params: { icon: { type: "icon", default: "mdi:star" } },
    render: { type: "sub_button", icon: { $param: "icon" } },
  };
  const outer = {
    tangram: "outer",
    level: "card",
    params: { icon: { type: "icon", default: "mdi:home" } },
    render: { type: "button", sub_buttons: [{ type: "tangram", tangram: "star" }] },
  };

  it("passes parameters only explicitly", () => {
    expect(config({ tangram: "outer" }, tangrams(star, outer))).toMatchObject({
      sub_buttons: [{ icon: "mdi:star" }],
    });
    const passing = {
      ...outer,
      render: {
        type: "button",
        sub_buttons: [{ type: "tangram", tangram: "star", params: { icon: { $param: "icon" } } }],
      },
    };
    expect(config({ tangram: "outer" }, tangrams(star, passing))).toMatchObject({
      sub_buttons: [{ icon: "mdi:home" }],
    });
  });

  it("accepts a tangram as slot content", () => {
    const slots = { extra: [{ type: "tangram", tangram: "star" }] };
    expect(config({ ...light(), slots }, tangrams(roomLight, star))).toMatchObject({
      sub_buttons: [{ icon: "mdi:star" }, { icon: "mdi:star" }],
    });
  });

  it("rejects cycles and names the path", () => {
    const a = { tangram: "a", level: "card", render: { type: "tangram", tangram: "b" } };
    const b = { tangram: "b", level: "card", render: { type: "tangram", tangram: "a" } };
    expect(errors({ tangram: "a" }, tangrams(a, b))).toContain("cycle: a → b → a");
  });

  it("rejects a level that is not that of what it draws, itself or through another", () => {
    const says = (level: string | undefined, render: object) =>
      errors(
        { tangram: "low" },
        tangrams({ tangram: "low", ...(level && { level }), render }, roomLight),
      );
    const nested = { type: "tangram", tangram: "room_light", params: { light: "light.a" } };
    expect(says("part", nested)).toContain("it says level: part, but a button is a card");
    expect(says("section", { type: "button" })).toContain("leave level out");
  });

  it("needs no level", () => {
    const low = { tangram: "low", render: { type: "button" } };
    expect(resolveInstance({ tangram: "low" }, tangrams(low))).toMatchObject({ ok: true });
  });

  it("names a tangram that does not exist, including inherited object keys", () => {
    expect(errors({ tangram: "nope" }, {})).toContain('there is no tangram "nope"');
    expect(errors({ tangram: "toString" }, {})).toContain('there is no tangram "toString"');
  });
});

describe("validation", () => {
  it("rejects unknown keys on a component, with file and path", () => {
    const registry = tangrams({
      tangram: "t",
      level: "card",
      render: { type: "button", colr: "x" },
    });
    expect(errors({ tangram: "t" }, registry)).toMatch(/^t\.yaml: .*colr/);
  });

  it("rejects keys the instance does not have", () => {
    expect(errors({ ...light(), prams: {} }, tangrams(roomLight))).toContain("prams");
  });

  it("validates a component used directly", () => {
    expect(resolveComponent({ type: "button", entity: "light.a" }, {}).ok).toBe(true);
    expect(resolveComponent({ type: "nope" }, {})).toMatchObject({ ok: false });
  });

  it("rejects actions that a slider would make unreachable", () => {
    const base = { type: "button", entity: "light.a", hold_action: { action: "more-info" } };
    // A button's slider starts on a swipe unless told otherwise, so the presses stay free.
    expect(resolveComponent({ ...base, slider: {} }, {}).ok).toBe(true);
    expect(resolveComponent({ ...base, slider: { activation: "tap" } }, {}).ok).toBe(false);
    expect(resolveComponent({ ...base, slider: { read_only: true } }, {}).ok).toBe(true);
    expect(resolveComponent({ ...base, slider: { enabled: false } }, {}).ok).toBe(true);
    const tapping = { type: "button", entity: "light.a", tap_action: { action: "toggle" } };
    expect(resolveComponent({ ...tapping, slider: {} }, {}).ok).toBe(true);
    expect(resolveComponent({ ...tapping, slider: { activation: "tap" } }, {}).ok).toBe(false);
    // A sub-button's takes any press.
    const sub = { ...tapping, type: "sub_button" };
    expect(resolveComponent({ ...sub, slider: {} }, {}).ok).toBe(false);
    expect(
      resolveComponent(
        { type: "button", sub_buttons: [{ ...sub, type: undefined, slider: {} }] },
        {},
      ).ok,
    ).toBe(false);
    expect(resolveComponent({ ...tapping, slider: { activation: "hold" } }, {}).ok).toBe(true);
    expect(resolveComponent({ ...tapping, slider: { activation: "swipe" } }, {}).ok).toBe(true);
  });
});

describe("conditions, templates and sections", () => {
  const direct = (value: object) => {
    const result = resolveComponent(value, {});
    return result.ok ? "" : result.errors.join("\n");
  };
  const b = (extra: object) => ({ type: "button", entity: "switch.a", ...extra });

  it("takes a template for any option, also inside blocks and sub-buttons", () => {
    expect(
      direct(
        b({
          entity: { template: "x" },
          icon: { template: "x" },
          disabled: { template: "x" },
          slider: { step: { template: "x" }, activation: "hold" },
          menu: { list: { template: "x" } },
          sub_buttons: [{ entity: { template: "x" }, color: { template: "x" } }],
        }),
      ),
    ).toBe("");
    // But nothing that only looks like one.
    expect(direct(b({ icon: { templat: "x" } }))).not.toBe("");
    expect(direct(b({ icn: { template: "x" } }))).not.toBe("");
  });

  it("checks what a condition sets, against everything else the component has", () => {
    const when = (set: object) => b({ when: [{ if: { condition: "available" }, set }] });
    expect(direct(when({ color: "red", hidden: true }))).toBe("");
    expect(direct(when({ colr: "red" }))).toContain("when.0.set");
    expect(direct(when({ type: "list" }))).toContain("when.0.set.type");
    expect(
      direct(
        b({
          entity: "light.a",
          slider: { activation: "tap" },
          when: [{ if: { condition: "available" }, set: { tap_action: { action: "toggle" } } }],
        }),
      ),
    ).toContain("the slider already uses this press");
    expect(
      direct(b({ sub_buttons: [{ when: [{ if: { condition: "available" }, set: { x: 1 } }] }] })),
    ).toContain("sub_buttons.0.when.0.set");
  });

  it("knows what a menu can offer", () => {
    expect(direct(b({ entity: "climate.a", menu: {} }))).toBe("");
    expect(direct(b({ menu: {} }))).toContain("known: nothing to choose");
    expect(direct(b({ entity: "climate.a", menu: { list: "source_list" } }))).toContain(
      "hvac_modes",
    );
    expect(direct({ type: "button", menu: {} })).toContain("needs an entity or items");
  });

  const room = {
    tangram: "room",
    level: "section",
    params: { light: { type: "entity", required: true } },
    slots: { more: { accepts: "card" } },
    render: {
      type: "section",
      cards: [
        { type: "ha_card", card: { type: "heading", heading: "Room" } },
        {
          type: "tangram",
          tangram: "room_light",
          params: { light: { $param: "light" } },
          visibility: [{ condition: "user", users: ["u"] }],
          grid_options: { columns: 12 },
        },
        { $slot: "more" },
      ],
    },
  };

  it("builds a section from cards, tangrams and any other card", () => {
    const result = config(
      {
        tangram: "room",
        params: { light: "light.a" },
        slots: { more: [{ type: "ha_card", card: { type: "picture-glance", entities: [] } }] },
      },
      tangrams(room, roomLight),
    ) as { cards: object[] };
    expect(result.cards).toHaveLength(3);
    expect(result.cards[1]).toMatchObject({
      type: "button",
      entity: "light.a",
      visibility: [{ condition: "user", users: ["u"] }],
      grid_options: { columns: 12 },
    });
  });

  it("keeps the levels apart", () => {
    const wrong = { ...room, tangram: "card_room", level: "card" };
    expect(
      errors({ tangram: "card_room", params: { light: "light.a" } }, tangrams(wrong, roomLight)),
    ).toContain("it says level: card, but a section is a section");
    expect(
      errors(
        { tangram: "room", params: { light: "light.a" }, slots: { more: [{ type: "row" }] } },
        tangrams(room, roomLight),
      ),
    ).toContain('slot "more" item 1 must be a card');
  });

  it("passes a template through a parameter", () => {
    expect(config(light({ name: { template: "{{ 1 }}" } }), tangrams(roomLight))).toMatchObject({
      name: { template: "{{ 1 }}" },
    });
  });

  it("lets a tangram's parts sit on a nested one without opening its options", () => {
    const outer = {
      tangram: "outer",
      level: "section",
      render: {
        type: "section",
        cards: [{ type: "tangram", tangram: "room_light", color: "red" }],
      },
    };
    expect(errors({ tangram: "outer" }, tangrams(outer, roomLight))).toContain("color");
  });
});

it("finds a renamed tangram by its old name, and cycles through it", () => {
  const definition = { tangram: "now", level: "card", render: { type: "button", icon: "mdi:a" } };
  const tangrams: Tangrams = {
    now: { file: "f", definition },
    [ALIASES]: { old: "now", gone: "x" },
  };
  expect(resolveInstance({ tangram: "old" }, tangrams)).toEqual(
    resolveInstance({ tangram: "now" }, tangrams),
  );
  expect(resolveInstance({ tangram: "gone" }, tangrams).ok).toBe(false);
  const loop: Tangrams = {
    a: {
      file: "f",
      definition: { tangram: "a", level: "card", render: { type: "tangram", tangram: "old" } },
    },
    [ALIASES]: { old: "a" },
  };
  const result = resolveInstance({ tangram: "a" }, loop);
  expect(!result.ok && result.errors[0]).toContain("cycle");
});

it("a plain value is the one field that an item needs", () => {
  const entity = { type: "entity", required: true } as const;
  const name = { type: "string" } as const;
  expect(asFields({ entity, name }, "light.a")).toEqual({ entity: "light.a" });
  expect(asFields({ entity, name }, { name: "A" })).toEqual({ name: "A" });
  expect(asFields({ name }, "A")).toEqual({ name: "A" });
  // Two are required, or none of two: which one it is would be a guess.
  expect(asFields({ entity, other: entity }, "light.a")).toBe("light.a");
  expect(asFields({ name, other: name }, "A")).toBe("A");
});

describe("list parameters and $each", () => {
  const socket = {
    tangram: "socket",
    level: "card",
    params: {
      name: { type: "string" },
      gangs: {
        type: "list",
        min: 1,
        max: 4,
        of: {
          switch: { type: "entity", domain: "switch", required: true },
          icon: { type: "icon", default: "mdi:power-socket" },
        },
      },
    },
    render: {
      type: "button",
      name: { $param: "name" },
      sub_buttons: [
        { type: "sub_button", icon: "mdi:lock" },
        {
          $each: "gangs",
          as: "gang",
          render: {
            type: "sub_button",
            entity: { $item: "gang.switch" },
            icon: { $item: "gang.icon" },
          },
        },
      ],
    },
  };
  const valid = {
    ...socket,
    render: {
      ...socket.render,
      sub_buttons: [
        { type: "sub_button", icon: "mdi:lock" },
        {
          $each: "gangs",
          as: "gang",
          render: {
            type: "sub_button",
            entity: { $item: "gang.switch" },
            icon: { $item: "gang.icon" },
            title: { text: "gang" },
            width: { $index: "gang" },
          },
        },
      ],
    },
  };
  const use = (gangs: unknown) => ({ tangram: "socket", params: { name: "S", gangs } });

  it("repeats a part once per item, with fields, defaults and positions", () => {
    const got = config(
      use([{ switch: "switch.a" }, { switch: "switch.b", icon: "mdi:fan" }]),
      tangrams(valid),
    ) as { sub_buttons: unknown[] };
    expect(got.sub_buttons).toEqual([
      { type: "sub_button", icon: "mdi:lock" },
      {
        type: "sub_button",
        entity: "switch.a",
        icon: "mdi:power-socket",
        title: { text: "gang" },
        width: 1,
      },
      {
        type: "sub_button",
        entity: "switch.b",
        icon: "mdi:fan",
        title: { text: "gang" },
        width: 2,
      },
    ]);
  });

  it("says which item is wrong, and checks the length", () => {
    const registry = tangrams(valid);
    expect(errors(use([{ switch: "light.a" }]), registry)).toContain(
      'input "gangs 1.switch" must be a switch entity',
    );
    expect(errors(use([{ icon: "mdi:x" }]), registry)).toContain('input "gangs 1" needs "switch"');
    expect(errors(use([{ switch: "switch.a", colour: "red" }]), registry)).toContain(
      'input "gangs 1" has no field "colour"',
    );
    expect(errors(use([]), registry)).toContain('input "gangs" needs at least 1, got 0');
    expect(errors(use("switch.a"), registry)).toContain('input "gangs" must be a list');
  });

  it("takes a plain list of values, and nothing for an empty one", () => {
    const lights = {
      tangram: "lights",
      level: "card",
      params: { lights: { type: "list", of: { type: "entity", domain: "light" } } },
      render: {
        type: "list",
        rows: [
          { $each: "lights", as: "light", render: { type: "row", entity: { $item: "light" } } },
        ],
      },
    };
    const registry = tangrams(lights);
    expect(
      config({ tangram: "lights", params: { lights: ["light.a", "light.b"] } }, registry),
    ).toEqual({
      type: "list",
      rows: [
        { type: "row", entity: "light.a" },
        { type: "row", entity: "light.b" },
      ],
    });
    expect(config({ tangram: "lights", params: { lights: [] } }, registry)).toEqual({
      type: "list",
      rows: [],
    });
    expect(errors({ tangram: "lights", params: { lights: ["switch.a"] } }, registry)).toContain(
      'input "lights 1" must be a light entity',
    );
  });

  it("nests, over a list inside an outer item, and passes items to nested tangrams", () => {
    const rooms = {
      tangram: "rooms",
      level: "section",
      params: {
        rooms: {
          type: "list",
          of: {
            name: { type: "string", required: true },
            lights: { type: "list", of: { type: "entity", domain: "light" } },
          },
        },
      },
      render: {
        type: "section",
        cards: [
          {
            $each: "rooms",
            as: "room",
            render: {
              type: "list",
              bullet: { $item: "room.name" },
              rows: [
                {
                  $each: { $item: "room.lights" },
                  as: "light",
                  render: {
                    type: "tangram",
                    tangram: "one_row",
                    params: { light: { $item: "light" }, at: { $index: "light" } },
                  },
                },
              ],
            },
          },
        ],
      },
    };
    const oneRow = {
      tangram: "one_row",
      level: "part",
      params: { light: { type: "entity" }, at: { type: "number" } },
      render: { type: "row", entity: { $param: "light" }, name: "Row" },
    };
    const got = config(
      {
        tangram: "rooms",
        params: { rooms: [{ name: "Den", lights: ["light.a", "light.b"] }, { name: "Hall" }] },
      },
      tangrams(rooms, oneRow),
    );
    expect(got).toEqual({
      type: "section",
      cards: [
        {
          type: "list",
          bullet: "Den",
          rows: [
            { type: "row", entity: "light.a", name: "Row" },
            { type: "row", entity: "light.b", name: "Row" },
          ],
        },
        { type: "list", bullet: "Hall", rows: [] },
      ],
    });
  });

  it("rejects $each in the wrong places, and names that are not loops", () => {
    const broken = (render: unknown) =>
      tangrams({ ...valid, render: { type: "button", sub_buttons: [render] } });
    const each = (extra: object) => ({ $each: "gangs", render: { type: "sub_button" }, ...extra });
    expect(errors(use([{ switch: "switch.a" }]), broken(each({ by: 1 })))).toContain(
      "$each takes only as, where, split, rest_first, heading and render, not by",
    );
    expect(errors(use([{ switch: "switch.a" }]), broken({ $each: "name", render: {} }))).toContain(
      'input "name" is not a list',
    );
    expect(errors(use([{ switch: "switch.a" }]), broken({ $each: "nope", render: {} }))).toContain(
      'input "nope" is not declared',
    );
    expect(
      errors(
        use([{ switch: "switch.a" }]),
        broken(each({ render: { type: "sub_button", icon: { $item: "other" } } })),
      ),
    ).toContain('no $each is called "other"');
    expect(
      errors(
        use([{ switch: "switch.a" }]),
        tangrams({ ...valid, render: { type: "button", slider: { $each: "gangs", render: {} } } }),
      ),
    ).toContain("$each repeats a part, so it stands in a list");
    // Without `as`, the items go by the parameter's name.
    const plain = tangrams({
      ...valid,
      render: {
        type: "button",
        sub_buttons: [
          { $each: "gangs", render: { type: "sub_button", entity: { $item: "gangs.switch" } } },
        ],
      },
    });
    expect(config(use([{ switch: "switch.a" }]), plain)).toMatchObject({
      sub_buttons: [{ entity: "switch.a" }],
    });
  });

  it("checks list parameters in the definition", () => {
    const bad = tangrams({
      ...valid,
      params: { gangs: { type: "list", of: { type: { type: "string" } } } },
    });
    expect(errors(use([]), bad)).toContain("a field cannot be called type");
  });
});

describe("$if", () => {
  const pair = tangrams({
    tangram: "pair",
    level: "card",
    params: {
      left: { type: "entity", required: true },
      right: { type: "entity" },
      extra: { type: "list", of: { type: "string" } },
      more: { type: "boolean" },
      count: { type: "number" },
    },
    render: {
      type: "button",
      sub_buttons: [
        { type: "sub_button", entity: { $param: "left" } },
        { $if: "right", render: { type: "sub_button", entity: { $param: "right" } } },
        { $if: "extra", render: { type: "sub_button", icon: "mdi:plus" } },
      ],
      icon: { $if: "right", render: "mdi:power-socket-uk" },
      name: { $if: "more", render: "More" },
      subtitle: { $if: "count", render: "state" },
    },
  });
  const run = (params: object) =>
    config({ tangram: "pair", params }, pair) as Record<string, unknown>;

  it("draws the part only while the parameter is given (a list: has items)", () => {
    const one = run({ left: "switch.a" });
    expect(one.sub_buttons).toEqual([{ type: "sub_button", entity: "switch.a" }]);
    expect("icon" in one).toBe(false);
    const both = run({ left: "switch.a", right: "switch.b", extra: [] });
    expect((both.sub_buttons as unknown[]).length).toBe(2);
    expect(both.icon).toBe("mdi:power-socket-uk");
    expect((run({ left: "switch.a", extra: ["x"] }).sub_buttons as unknown[]).length).toBe(2);
  });

  it("draws nothing for a boolean that is off, but takes a zero as given", () => {
    expect(run({ left: "switch.a", more: true }).name).toBe("More");
    expect("name" in run({ left: "switch.a", more: false })).toBe(false);
    expect(run({ left: "switch.a", count: 0 }).subtitle).toBe("state");
  });

  it("names an undeclared parameter and anything beside render", () => {
    const bad = (part: object) =>
      errors(
        { tangram: "t", params: {} },
        tangrams({ tangram: "t", level: "card", render: { type: "button", sub_buttons: [part] } }),
      );
    expect(bad({ $if: "nope", render: { type: "sub_button" } })).toMatch(
      /\$if: input "nope" is not declared/,
    );
    expect(bad({ $if: "nope", render: {}, as: "x" })).toMatch(
      /\$if takes only is and render, not as/,
    );
  });

  it("asks which of its options an input is", () => {
    const sized = (is: unknown, params: object = {}) =>
      tangrams({
        tangram: "sized",
        level: "card",
        params: { size: { type: "enum", options: ["small", "large"], default: "small" } },
        render: { type: "button", name: { $if: "size", is, render: "Shown" } },
        ...params,
      });
    const name = (is: unknown, params: object) =>
      (config({ tangram: "sized", params }, sized(is)) as { name?: string }).name;
    expect(name("small", {})).toBe("Shown");
    expect(name("large", {})).toBeUndefined();
    expect(name(["small", "large"], { size: "large" })).toBe("Shown");
    const wrong = (is: unknown) => errors({ tangram: "sized", params: {} }, sized(is));
    expect(wrong("tiny")).toMatch(/is: "size" is never "tiny"/);
    expect(wrong({ a: 1 })).toMatch(/is takes one plain value/);
  });
});

describe("sourcesIn", () => {
  const room = {
    tangram: "room",
    level: "section",
    params: {
      names: { type: "list", of: { type: "string" } },
      extra: { type: "string", required: false },
    },
    slots: { more: { accepts: "card" } },
    render: {
      type: "section",
      cards: [
        { $each: "names", as: "one", render: { type: "button", name: { $item: "one" } } },
        { $if: "extra", render: { type: "button", name: { $param: "extra" } } },
        { type: "tangram", tangram: "inner" },
        { $slot: "more" },
        { type: "button", sub_buttons: [{ icon: "mdi:a" }] },
      ],
    },
  };
  const inner = {
    tangram: "inner",
    level: "card",
    render: { type: "button", sub_buttons: [{ icon: "mdi:b" }, { icon: "mdi:c" }] },
  };
  const from = (instance: Record<string, unknown>) =>
    Object.fromEntries(sourcesIn({ tangram: "room", ...instance }, tangrams(room, inner)));

  it("says which item of a list each one drawn was made from", () => {
    expect(from({ params: { names: ["a", "b"] } })).toEqual({
      "render.cards": [0, 0, 2, 4],
      "render.cards.4.sub_buttons": [0],
    });
    expect(
      from({
        params: { names: ["a"], extra: "x" },
        slots: { more: [{ type: "button" }, { type: "button" }] },
      })["render.cards"],
    ).toEqual([0, 1, 2, 3, 3, 4]);
  });
});

describe("an item's default", () => {
  const zones = {
    tangram: "zones",
    level: "card",
    params: {
      words: { type: "string", default: "Detected" },
      zones: {
        type: "list",
        of: {
          sensor: { type: "entity", required: true },
          words: { type: "string" },
        },
      },
    },
    render: {
      type: "list",
      rows: [
        {
          $each: "zones",
          as: "zone",
          render: {
            type: "row",
            entity: { $item: "zone.sensor" },
            name: { $item: "zone.words", default: { $param: "words" } },
          },
        },
      ],
    },
  };
  it("falls back to its default, which may read a parameter", () => {
    const got = config(
      {
        tangram: "zones",
        params: {
          zones: [{ sensor: "binary_sensor.a" }, { sensor: "binary_sensor.b", words: "Open" }],
        },
      },
      tangrams(zones),
    ) as { rows: { name: unknown }[] };
    expect(got.rows.map((row) => row.name)).toEqual(["Detected", "Open"]);
  });
  it("takes only a default beside the name", () => {
    const bad = {
      ...zones,
      render: { type: "row", name: { $item: "zone.words", other: 1 } },
    };
    expect(errors({ tangram: "zones", params: { zones: [] } }, tangrams(bad))).toMatch(
      /\$item takes a name and, if wanted, a default/,
    );
  });
});

describe("parameters in templates", () => {
  const zone = {
    tangram: "zone",
    level: "card",
    params: {
      sensor: { type: "entity", required: true },
      label: { type: "string", default: "It's \\here" },
    },
    render: {
      type: "button",
      entity: { $param: "sensor" },
      subtitle: { template: "{{ states(params.sensor ~ '_last') }}" },
      name: { template: "{{ states('sun.sun') }}" },
      visibility: [{ condition: "template", value_template: "{{ params.sensor }}" }],
    },
  };
  it("gives a template that names params the tangram's parameters", () => {
    const got = config(
      { tangram: "zone", params: { sensor: "sensor.door" } },
      tangrams(zone),
    ) as Record<string, { template: string }>;
    expect(got.subtitle!.template).toBe(
      `{% set params = '{"sensor":"sensor.door","label":"It\\'s \\\\\\\\here"}' | from_json %}{{ states(params.sensor ~ '_last') }}`,
    );
    expect(got.name!.template).toBe("{{ states('sun.sun') }}");
    const [visible] = (got as unknown as { visibility: { value_template: string }[] }).visibility;
    expect(visible!.value_template).toMatch(/^\{% set params = .*\{\{ params\.sensor \}\}$/);
  });
});

describe("ha_card", () => {
  it("takes the grid_options and visibility its card was given", () => {
    const visible = { condition: "state", entity: "sun.sun", state: "above_horizon" };
    const result = resolveComponent(
      {
        type: "group",
        cards: [
          {
            type: "ha_card",
            visibility: [{ condition: "screen", media_query: "(min-width: 0px)" }],
            card: {
              type: "history-graph",
              entities: ["sensor.disk"],
              grid_options: { columns: 6 },
              visibility: [visible],
            },
          },
        ],
      },
      {},
    );
    if (!result.ok) throw new Error(result.errors.join("\n"));
    expect((result.config as { cards: unknown[] }).cards[0]).toEqual({
      type: "ha_card",
      grid_options: { columns: 6 },
      visibility: [visible, { condition: "screen", media_query: "(min-width: 0px)" }],
      card: { type: "history-graph", entities: ["sensor.disk"] },
    });
  });
});

describe("a value cut at a comma", () => {
  it("says to put it in quotes", () => {
    const cut = {
      tangram: "a",
      level: "card",
      params: { x: { type: "string", description: "Lights", "fans and the rest": null } },
      render: { type: "button", name: { $param: "x" } },
    };
    expect(errors({ tangram: "a", params: { x: "hi" } }, tangrams(cut))).toMatch(
      /Unrecognized key: "fans and the rest"\. A comma in a value inside \{ \}\? Put that value in quotes/,
    );
  });
});

describe("resolving again", () => {
  it("gives the same result for the same instance and tangrams, a new one for new tangrams", () => {
    const registry = tangrams(roomLight);
    const first = resolveInstance(light(), registry);
    expect(resolveInstance(light(), registry)).toBe(first);
    const changed = tangrams({ ...roomLight, render: { ...roomLight.render, icon: "mdi:lamp" } });
    const again = resolveInstance(light(), changed);
    expect(again).not.toBe(first);
    expect(again.ok && again.config).toMatchObject({ icon: "mdi:lamp" });
  });

  it("still finds a problem in a child's when under a parent's when", () => {
    const result = resolveComponent(
      {
        type: "button",
        entity: "light.a",
        when: [{ if: { condition: "state", state: "on" }, set: { name: "On" } }],
        sub_buttons: [
          {
            icon: "mdi:star",
            when: [{ if: { condition: "state", state: "on" }, set: { slider: { min: "x" } } }],
          },
        ],
      },
      {},
    );
    expect(result.ok ? [] : result.errors).toEqual([
      expect.stringContaining("sub_buttons.0.when.0.set.slider.min"),
    ]);
  });
});

describe("stack", () => {
  const footer = {
    tangram: "card_footer",
    level: "card",
    slots: { content: { accepts: "card" }, footer: { accepts: "row" } },
    render: {
      type: "stack",
      parts: [{ $slot: "content" }, { type: "divider" }, { $slot: "footer" }],
    },
  };
  it("is a footer for any content, given in slots", () => {
    const got = config(
      {
        tangram: "card_footer",
        slots: {
          content: [{ type: "list", rows: [{ entity: "sun.sun" }] }],
          footer: [{ entity: "input_button.clear" }],
        },
      },
      tangrams(footer),
    ) as { type: string; parts: { type: string }[] };
    expect(got.type).toBe("stack");
    expect(got.parts.map((part) => part.type)).toEqual(["list", "divider", "row"]);
  });
  it("takes in a slot any of a list of kinds, a type left out only where the slot takes one", () => {
    const either = {
      tangram: "either",
      level: "card",
      slots: { parts: { accepts: ["card", "divider"] }, rows: { accepts: ["row"] } },
      render: { type: "stack", parts: [{ $slot: "parts" }, { $slot: "rows" }] },
    };
    const got = config(
      {
        tangram: "either",
        slots: {
          parts: [{ type: "button", entity: "sun.sun" }, { type: "divider" }],
          rows: [{ entity: "sun.sun" }],
        },
      },
      tangrams(either),
    ) as { parts: { type: string }[] };
    expect(got.parts.map((part) => part.type)).toEqual(["button", "divider", "row"]);
    expect(
      errors({ tangram: "either", slots: { parts: [{ title: "untyped" }] } }, tangrams(either)),
    ).toContain('slot "parts" item 1 must be a card or divider');
    expect(
      errors({ tangram: "either", slots: { parts: [{ type: "icon" }] } }, tangrams(either)),
    ).toContain('slot "parts" item 1 must be a card or divider');
  });
  it("takes spacers and graphs; badges take spacers among them, and no longer end_badges", () => {
    const ok = (config: unknown) => resolveComponent(config, {}).ok;
    expect(
      ok({
        type: "stack",
        direction: "horizontal",
        parts: [{ type: "button" }, { type: "spacer" }, { type: "graph", entity: "sensor.a" }],
      }),
    ).toBe(true);
    expect(ok({ type: "graph" })).toBe(false);
    expect(
      ok({ type: "badges", badges: [{ icon: "mdi:a" }, { type: "spacer" }, { icon: "mdi:b" }] }),
    ).toBe(true);
    expect(ok({ type: "badges", badges: [], end_badges: [{ icon: "mdi:b" }] })).toBe(false);
    expect(ok({ type: "list", rows: [], graph: { entity: "sensor.a" } })).toBe(false);
    expect(ok({ type: "picture", button: {} })).toBe(false);
    expect(
      ok({
        type: "picture",
        elements: [{ type: "button", position: "bottom", entity: "light.a" }],
      }),
    ).toBe(true);
  });
  it("reads each part over a picture on its own, as in any list of parts", () => {
    const read = (element: object) => {
      const result = resolveComponent({ type: "picture", elements: [element] }, {});
      return result.ok ? [] : result.errors;
    };
    const map = { attribute: "source", map: { tv: "TV" }, default: "Other" };
    const title = [{ attribute: "media_title" }, map, { template: "{{ 1 }}" }];
    const button = { type: "button", entity: "media_player.a", position: "bottom" };
    expect(read({ ...button, title, subtitle: title })).toEqual([]);
    expect(read({ ...button, color: { template: "T" }, icon: { template: "T" } })).toEqual([]);
    expect(read({ ...button, position: { template: "T" } })).toEqual([]);
    const on = { condition: "state", entity: "light.a", state: "on" };
    expect(read({ ...button, when: [{ if: on, set: { color: "red" } }] })).toEqual([]);
    // What was let through before, as nobody looked.
    expect(read({ ...button, when: [{ if: on, set: { colour: "red" } }] }).join()).toContain(
      "colour",
    );
    expect(read({ ...button, colour: { template: "T" } }).join()).toContain("no such option");
    const each = { filter: { domain: "light" } };
    expect(read({ $each: each, render: { type: "badge", position: "bottom" } })).toEqual([]);
  });
  it("takes dividers among a button's and a row's sub-buttons, and in a slot for them", () => {
    const subs = [{ icon: "mdi:a" }, { type: "divider" }, { icon: "mdi:b" }];
    const got = resolveComponent({ type: "button", sub_buttons: subs, bottom: subs }, {});
    expect(got.ok && got.config).toMatchObject({
      sub_buttons: [{ type: "sub_button" }, { type: "divider" }, { type: "sub_button" }],
    });
    expect(resolveComponent({ type: "row", sub_buttons: subs }, {}).ok).toBe(true);
    const wrong = (item: unknown) => {
      const result = resolveComponent({ type: "button", sub_buttons: [item] }, {});
      return result.ok ? [] : result.errors;
    };
    expect(wrong({ type: "badge" }).join()).toContain("must be one of sub_button, divider");
    // A wrong option is still named, not only its item.
    expect(wrong({ icon: "mdi:a", width: "wide" }).join()).toContain("sub_buttons.0.width");
  });
  it("holds stacks and whole cards, but not a pop-up", () => {
    const stack = (parts: unknown[]) => resolveComponent({ type: "stack", parts }, {}).ok;
    expect(stack([{ type: "stack", direction: "horizontal", parts: [{ type: "divider" }] }])).toBe(
      true,
    );
    expect(stack([{ type: "group", cards: [] }])).toBe(true);
    expect(stack([{ type: "tabs", tabs: [] }])).toBe(true);
    expect(stack([{ type: "ha_card", card: { type: "markdown" } }])).toBe(true);
    expect(stack([{ type: "popup", hash: "a", cards: [] }])).toBe(false);
  });
});

describe("tangrams inside others", () => {
  const nested = (style?: unknown) => ({
    type: "group",
    cards: [
      {
        type: "tangram",
        tangram: "room_light",
        params: { light: "light.a" },
        ...(style ? { style } : {}),
      },
    ],
  });

  it("are checked, and so is a style the instance adds", () => {
    expect(resolveComponent(nested(), tangrams(roomLight)).ok).toBe(true);
    const wrong = { padding: { map: { on: "wide" } } };
    expect(resolveComponent(nested(wrong), tangrams(roomLight))).toMatchObject({
      ok: false,
      errors: ["card: cards.0: style.padding: Invalid input"],
    });
  });
});

describe("when and hidden on an instance", () => {
  const toggled = {
    ...roomLight,
    tangram: "toggled",
    render: {
      ...roomLight.render,
      when: [{ if: { condition: "state", state: "on" }, set: { icon: "mdi:lamp" } }],
    },
  };
  const red = { if: { condition: "state", state: "on" }, set: { color: "red" } };

  it("adds its when after the tangram's own, so it wins", () => {
    const placed = { tangram: "toggled", params: { light: "light.a" }, when: [red] };
    expect(config(placed, tangrams(toggled))).toMatchObject({
      when: [toggled.render.when[0], red],
    });
  });

  it("gives a tangram without a when one, and sets hidden on its outer part", () => {
    expect(config(light({}), tangrams(roomLight))).not.toHaveProperty("when");
    const placed = { ...light(), when: [red], hidden: true };
    expect(config(placed, tangrams(roomLight))).toMatchObject({ when: [red], hidden: true });
  });

  it("checks what it sets against the outer part", () => {
    const wrong = { if: { condition: "state", state: "on" }, set: { colour: "red" } };
    expect(errors({ ...light(), when: [wrong] }, tangrams(roomLight))).toContain("colour");
  });

  it("works on a tangram inside another", () => {
    const outer = {
      tangram: "outer",
      level: "card",
      render: { type: "tangram", tangram: "room_light", params: { light: "light.b" }, when: [red] },
    };
    expect(config({ tangram: "outer" }, tangrams(roomLight, outer))).toMatchObject({
      entity: "light.b",
      when: [red],
    });
  });
});

describe("where, $find and $if on an item", () => {
  const titles = (render: unknown, params: object = {}) =>
    tangrams({
      tangram: "title",
      level: "card",
      params: {
        id: { type: "string" },
        titles: {
          type: "list",
          of: {
            id: { type: "string", required: true },
            title: { type: "string" },
            kind: { type: "string", default: "room" },
            lights: { type: "list", of: { type: "entity" } },
            shown: { type: "boolean" },
          },
          default: [
            { id: "lights", title: "Lights", lights: ["light.a"], shown: true },
            { id: "climate", title: "Climate", lights: [], shown: false },
            { id: "extra", title: "Extra", kind: "other" },
          ],
        },
        ...params,
      },
      render,
    });
  const use = (params: object = {}) => ({ tangram: "title", params });
  const find = (extra: object = {}) => ({
    $find: "titles",
    where: { id: { $param: "id" } },
    as: "section",
    render: { type: "button", name: { $item: "section.title" } },
    ...extra,
  });
  const each = (extra: object) => ({
    type: "button",
    sub_buttons: [
      {
        $each: "titles",
        as: "one",
        render: { type: "sub_button", name: { $item: "one.title" }, width: { $index: "one" } },
        ...extra,
      },
    ],
  });

  it("draws a whole tangram for the item a parameter names", () => {
    expect(config(use({ id: "climate" }), titles(find()))).toMatchObject({
      type: "button",
      name: "Climate",
    });
  });

  it("says which item there is none of, or draws the default", () => {
    expect(errors(use({ id: "lihgts" }), titles(find()))).toContain(
      'titles has no item with id "lihgts"',
    );
    expect(errors(use(), titles(find()))).toContain("titles has no item with no id");
    const other = titles(find({ default: { type: "button", name: { $param: "id" } } }));
    expect(config(use({ id: "x" }), other)).toMatchObject({ name: "x" });
    const inside = (extra: object) =>
      titles({
        type: "button",
        sub_buttons: [
          find({ render: { type: "sub_button", name: { $item: "section.title" } }, ...extra }),
          { type: "sub_button", name: "Last" },
        ],
      });
    expect(config(use({ id: "x" }), inside({ default: null }))).toMatchObject({
      sub_buttons: [{ name: "Last" }],
    });
    expect(config(use({ id: "extra" }), inside({}))).toMatchObject({
      sub_buttons: [{ name: "Extra" }, { name: "Last" }],
    });
  });

  it("fills in one option from the item", () => {
    const icon = titles({ type: "button", name: find({ render: { $item: "section.title" } }) });
    expect(config(use({ id: "lights" }), icon)).toMatchObject({ name: "Lights" });
  });

  it("repeats only the items that have every value, counted among themselves", () => {
    const names = (where: object) =>
      (config(use({ id: "extra" }), titles(each({ where }))) as { sub_buttons: object[] })
        .sub_buttons;
    expect(names({ kind: "other" })).toMatchObject([{ name: "Extra", width: 1 }]);
    expect(names({ kind: "room" })).toHaveLength(2);
    expect(names({ kind: "room", id: "climate" })).toMatchObject([{ name: "Climate", width: 1 }]);
    expect(names({ id: { $param: "id" } })).toMatchObject([{ name: "Extra" }]);
    expect(names({ kind: "none" })).toEqual([]);
  });

  it("shows a part only if the item has something in a field", () => {
    const shown = (field: string) =>
      (
        config(
          use(),
          titles(
            each({
              render: {
                $if: { $item: `one.${field}` },
                render: { type: "sub_button", name: { $item: "one.title" } },
              },
            }),
          ),
        ) as { sub_buttons: { name: string }[] }
      ).sub_buttons.map(({ name }) => name);
    expect(shown("lights")).toEqual(["Lights"]);
    expect(shown("shown")).toEqual(["Lights"]);
    expect(shown("title")).toEqual(["Lights", "Climate", "Extra"]);
  });

  it("explains what is wrong in them", () => {
    const wrong = (render: unknown) => errors(use({ id: "lights" }), titles(render));
    const none = Object.fromEntries(Object.entries(find()).filter(([key]) => key !== "where"));
    expect(wrong(none)).toContain("$find needs a where");
    expect(wrong(find({ where: {} }))).toContain("where takes fields of the items");
    expect(wrong(find({ where: { name: "x" } }))).toContain(
      'the items of titles have no field "name"',
    );
    expect(wrong(find({ where: { id: ["a"] } }))).toContain("takes one plain value");
    expect(wrong(find({ by: 1 }))).toContain(
      "$find takes only as, where, default and render, not by",
    );
    expect(wrong(find({ $find: "id" }))).toContain('input "id" is not a list');
    expect(
      wrong(each({ render: { $if: "one.lights", render: { type: "sub_button" } } })),
    ).toContain("a field of an item is { $item: one.lights }");
  });
});

describe("$if around $each", () => {
  const room = (list: unknown) => ({
    tangram: "zz",
    level: "section",
    params: {
      on: { type: "boolean", default: false },
      names: { type: "list", of: { type: "string" }, default: ["a", "b"] },
    },
    render: {
      type: "section",
      cards: [{ $if: "on", render: { $each: list, as: "one", render: { type: "button" } } }],
    },
  });
  const cards = (list: unknown, params = {}) => {
    const got = resolveInstance({ tangram: "zz", params }, tangrams(room(list)));
    return got.ok ? (got.config as unknown as { cards: unknown[] }).cards.length : got.errors;
  };

  it("is asked once, for all that is repeated", () => {
    expect([cards("names"), cards("names", { on: true })]).toEqual([0, 2]);
    // Over a filter it stays one item until it is drawn.
    const filter = { filter: { domain: "light" } };
    expect([cards(filter), cards(filter, { on: true })]).toEqual([0, 1]);
  });
});

describe("loops as something other parts go in", () => {
  const button = (name: unknown) => ({ type: "button", name });
  const definition = (
    id: string,
    render: Record<string, unknown>,
    rest: Record<string, unknown> = {},
  ): Tangrams => ({
    [id]: { file: `${id}.yaml`, definition: { tangram: id, ...rest, render } },
  });
  const cards = (tangrams: Tangrams, use: Record<string, unknown>) => {
    const result = resolveInstance({ type: "custom:tangram-card", ...use }, tangrams);
    if (!result.ok) throw new Error(result.errors.join("\n"));
    return (result.config as unknown as { cards: Record<string, unknown>[] }).cards;
  };
  const list = { params: { names: { type: "list", of: { type: "string" } } } };

  it("puts a heading before what a loop makes, and none before nothing", () => {
    const tangrams = definition(
      "all",
      {
        type: "group",
        cards: [
          { $each: "names", as: "name", heading: button("Top"), render: button({ $item: "name" }) },
        ],
      },
      list,
    );
    const names = (given: string[]) =>
      cards(tangrams, { tangram: "all", params: { names: given } }).map(({ name }) => name);
    expect(names(["a", "b"])).toEqual(["Top", "a", "b"]);
    expect(names([])).toEqual([]);
  });

  it("asks a condition once for several parts, with loops and slots among them", () => {
    const tangrams = definition(
      "some",
      {
        type: "group",
        cards: [
          {
            $if: "on",
            render: [
              button("first"),
              { $each: "names", as: "name", render: button({ $item: "name" }) },
              { $slot: "more" },
            ],
          },
        ],
      },
      {
        params: { ...list.params, on: { type: "boolean" } },
        slots: { more: { accepts: "card" } },
      },
    );
    const names = (on: boolean) =>
      cards(tangrams, {
        tangram: "some",
        params: { names: ["a"], on },
        slots: { more: [button("x"), button("y")] },
      }).map(({ name }) => name);
    expect(names(true)).toEqual(["first", "a", "x", "y"]);
    expect(names(false)).toEqual([]);
  });

  const middle = definition(
    "for_all",
    {
      type: "group",
      cards: [{ $each: "names", as: "name", render: [{ $slot: "part" }] }],
    },
    { ...list, slots: { part: { accepts: "card" } } },
  );
  it("gives a part in a slot the item of the loop the slot stands in", () => {
    const params = { names: ["a", "b"] };
    const part = [button({ $item: "name" })];
    expect(
      cards(middle, { tangram: "for_all", params, slots: { part } }).map(({ name }) => name),
    ).toEqual(["a", "b"]);
    // Its own inputs are still those of where it is written.
    const outer: Tangrams = {
      ...middle,
      ...definition(
        "outer",
        {
          type: "tangram",
          tangram: "for_all",
          params: { names: { $param: "names" } },
          slots: { part: [button("${title}: ${name}")] },
        },
        { params: { ...list.params, title: { type: "string" } } },
      ),
    };
    expect(
      cards(outer, { tangram: "outer", params: { ...params, title: "T" } }).map(({ name }) => name),
    ).toEqual(["T: a", "T: b"]);
  });

  it("checks what comes of such a part as the slot does", () => {
    const use = {
      tangram: "for_all",
      params: { names: ["a"] },
      slots: { part: [{ type: "row", title: { text: { $item: "name" } } }] },
    };
    expect(resolveInstance(use, middle)).toEqual({
      ok: false,
      errors: [expect.stringContaining('slot "part" item 1 must be a card')],
    });
    const unknown = { ...use, slots: { part: [button({ $item: "other" })] } };
    expect(resolveInstance(unknown, middle)).toEqual({
      ok: false,
      errors: [expect.stringContaining('no $each is called "other"')],
    });
  });

  it("gives a slot in a filter's repeat the entity found, to a tangram's input too", () => {
    const tangrams: Tangrams = {
      ...definition(
        "found",
        {
          type: "group",
          cards: [
            {
              $each: { filter: { domain: "light" } },
              as: "light",
              heading: { type: "heading", title: { text: "Lights" } },
              render: { $slot: "part" },
            },
          ],
        },
        { slots: { part: { accepts: "card" } } },
      ),
      ...definition(
        "lamp",
        { type: "button", entity: { $param: "entity" } },
        { params: { entity: { type: "entity", required: true } } },
      ),
    };
    const lamp = { type: "tangram", tangram: "lamp", params: { entity: { $item: "light" } } };
    const [made] = cards(tangrams, {
      tangram: "found",
      slots: { part: [lamp, { type: "button" }, { type: "button", entity: "light.own" }] },
    });
    const entity = "light.tangram_studio_found_0";
    expect(made).toMatchObject({
      heading: { type: "heading" },
      render: [{ entity }, { entity }, { entity: "light.own" }],
    });
  });
});

describe("a list so many at a time", () => {
  const row = {
    tangram: "row_of",
    params: {
      lights: { type: "list", max: 3, of: { entity: { type: "entity", required: true } } },
    },
    render: {
      type: "stack",
      parts: [
        {
          $each: "lights",
          as: "light",
          render: { type: "button", entity: { $item: "light.entity" } },
        },
      ],
    },
  };
  const rows = (size: unknown) => ({
    tangram: "rows_of",
    params: {
      lights: { type: "list", of: { entity: { type: "entity", required: true } } },
      size: { type: "number", default: size },
    },
    render: {
      type: "group",
      cards: [
        {
          $each: "lights",
          split: { $param: "size" },
          as: "row",
          render: { type: "tangram", tangram: "row_of", params: { lights: { $item: "row" } } },
        },
      ],
    },
  });
  const use = {
    tangram: "rows_of",
    params: { lights: ["light.a", "light.b", "light.c", "light.d"] },
  };

  it("gives a part the items in groups, the last with what is left", () => {
    const made = config(use, tangrams(row, rows(3))) as {
      cards: { parts: { entity: string }[] }[];
    };
    expect(made.cards.map(({ parts }) => parts.map(({ entity }) => entity))).toEqual([
      ["light.a", "light.b", "light.c"],
      ["light.d"],
    ]);
  });

  it("has the smaller group first where that is asked", () => {
    const first = (value: unknown, size = 3) => {
      const own = structuredClone(rows(size)) as { render: { cards: Record<string, unknown>[] } };
      own.render.cards[0]!.rest_first = value;
      return tangrams(row, own);
    };
    const sizes = (from: ReturnType<typeof first>) =>
      (config(use, from) as { cards: { parts: unknown[] }[] }).cards.map(
        ({ parts }) => parts.length,
      );
    expect(sizes(first(true))).toEqual([1, 3]);
    expect(sizes(first(false))).toEqual([3, 1]);
    expect(sizes(first(true, 2))).toEqual([2, 2]);
    expect(errors(use, first("yes"))).toContain("rest_first is true or false");
  });

  it("is repeated over inside", () => {
    const own = structuredClone(rows(2)) as { render: { cards: unknown[] } };
    own.render.cards = [
      {
        $each: "lights",
        split: 2,
        as: "row",
        render: {
          type: "stack",
          parts: [
            {
              $each: { $item: "row" },
              as: "light",
              render: {
                type: "button",
                entity: { $item: "light.entity" },
              },
            },
          ],
        },
      },
    ];
    const made = config(use, tangrams(own)) as {
      cards: { parts: unknown[] }[];
    };
    expect(made.cards.map(({ parts }) => parts.length)).toEqual([2, 2]);
  });

  it("says what is wrong with the number, and that a row takes no more", () => {
    for (const size of [0, 2.5, 25])
      expect(errors(use, tangrams(row, rows(size)))).toContain(
        "split is a whole number from 1 to 24",
      );
    expect(errors(use, tangrams(row, rows(4)))).toContain("at most 3");
  });
});

describe("a tangram that draws a section", () => {
  const cards = [{ type: "button", name: "Lamp" }];
  const all = {
    room: { tangram: "room", render: { type: "section", cards } },
    house: { tangram: "house", render: { type: "tangram", tangram: "room" } },
    popped: {
      tangram: "popped",
      render: { type: "section", cards: [{ type: "popup", hash: "a", cards }] },
    },
    held: {
      tangram: "held",
      slots: { more: { accepts: "card" } },
      render: { type: "section", cards: [{ $slot: "more" }] },
    },
  };
  const entries = Object.fromEntries(
    Object.entries(all).map(([id, definition]) => [id, { file: `${id}.yaml`, definition }]),
  ) as Tangrams;
  const room = { type: "tangram", tangram: "room" };
  const group = { type: "group", cards };

  it("is one on a dashboard, also through another tangram", () => {
    for (const tangram of ["room", "house"])
      expect(resolveInstance({ tangram }, entries)).toMatchObject({
        ok: true,
        config: { type: "section", cards },
      });
  });

  it.each([
    ["a tab", { type: "tabs", tabs: [{ name: "A", cards: [room] }] }, ["tabs", 0, "cards", 0]],
    ["a group", { type: "group", cards: [room] }, ["cards", 0]],
    ["a stack", { type: "stack", parts: [room] }, ["parts", 0]],
    ["a pop-up", { type: "popup", hash: "a", cards: [room] }, ["cards", 0]],
    ["a section", { type: "section", cards: [{ ...room, tangram: "house" }] }, ["cards", 0]],
  ])("is a group in %s", (_, config, path) => {
    const got = resolveComponent(config, entries);
    expect(
      got.ok
        ? path.reduce((at: unknown, key) => (at as Record<string, unknown>)[key], got.config)
        : got.errors,
    ).toMatchObject(group);
  });

  it("is a group in a slot for cards", () => {
    expect(resolveInstance({ tangram: "held", slots: { more: [room] } }, entries)).toMatchObject({
      config: { type: "section", cards: [group] },
    });
  });

  it("cannot be inside a card with a pop-up of its own", () => {
    const got = resolveComponent(
      { type: "group", cards: [{ type: "tangram", tangram: "popped" }] },
      entries,
    );
    expect(got).toMatchObject({ ok: false });
    expect(JSON.stringify(got)).toContain("a section with a popup in it");
  });
});
