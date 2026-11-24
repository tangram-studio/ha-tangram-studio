import { describe, expect, it } from "vitest";
import { resolveComponent, resolveInstance, type Tangrams } from "./resolve";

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
