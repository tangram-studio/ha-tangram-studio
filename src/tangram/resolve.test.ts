import { describe, expect, it } from "vitest";
import { ALIASES, resolveComponent, resolveInstance, type Tangrams } from "./resolve";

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

  it("keeps types: a false stays a boolean", () => {
    expect(config(light({ slide: false }), tangrams(roomLight))).toMatchObject({
      slider: { enabled: false },
    });
  });

  it.each([
    [{ colour: "red" }, 'unknown parameter "colour" (declared: light, name, slide)'],
    [{ constructor: 1 }, 'unknown parameter "constructor"'],
    [{ slide: "yes" }, 'parameter "slide" must be true or false'],
    [{ light: "switch.a" }, 'parameter "light" must be a light entity'],
    [{ light: "nonsense" }, 'parameter "light" must be an entity id'],
  ])("rejects %j", (params, message) => {
    expect(errors(light(params), tangrams(roomLight))).toContain(message);
  });

  it("requires required ones", () => {
    expect(errors({ tangram: "room_light" }, tangrams(roomLight))).toContain(
      'parameter "light" is required',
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
    level: "primitive",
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

  it("rejects a higher level inside a lower one", () => {
    const low = {
      tangram: "low",
      level: "primitive",
      render: { type: "tangram", tangram: "room_light", params: { light: "light.a" } },
    };
    expect(errors({ tangram: "low" }, tangrams(low, roomLight))).toContain(
      'a primitive tangram cannot contain the card tangram "room_light"',
    );
  });

  it("rejects a primitive that renders a card component", () => {
    const low = { tangram: "low", level: "primitive", render: { type: "button" } };
    expect(errors({ tangram: "low" }, tangrams(low))).toContain("cannot render a button");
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
    expect(resolveComponent({ ...base, slider: {} }, {}).ok).toBe(false);
    expect(resolveComponent({ ...base, slider: { activation: "tap" } }, {}).ok).toBe(false);
    expect(resolveComponent({ ...base, slider: { read_only: true } }, {}).ok).toBe(true);
    expect(resolveComponent({ ...base, slider: { enabled: false } }, {}).ok).toBe(true);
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
          slider: { step: { template: "x" } },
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
    ).toContain("card tangram cannot render a section");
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
