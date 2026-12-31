import { describe, expect, it, test } from "vitest";
import type { Hass } from "../ha/types";
import { filtersIn } from "../ha/watch";
import { entitiesIn } from "../studio/mock";
import { resolveComponent, resolveInstance } from "../tangram/resolve";
import { hasNothing, keysOf, partsNow } from "./made";

type Node = Record<string, unknown>;
const entity = (entity_id: string, state: string, attributes = {}) => ({
  entity_id,
  state,
  attributes,
});
const house = (...entities: ReturnType<typeof entity>[]) =>
  ({ states: Object.fromEntries(entities.map((e) => [e.entity_id, e])) }) as unknown as Hass;
const lit = house(entity("light.a", "on"), entity("light.b", "on"), entity("light.c", "off"));
const dark = house(entity("light.a", "off"));
const filter = { domain: "light", state: "on" };

const tangrams = {
  lamp: {
    file: "lamp.yaml",
    origin: "file" as const,
    definition: {
      tangram: "lamp",
      params: { light: { type: "entity", domain: "light", required: true } },
      render: { type: "button", entity: { $param: "light" } },
    },
  },
  room: {
    file: "room.yaml",
    origin: "file" as const,
    definition: {
      tangram: "room",
      params: { areas: { type: "list", of: { type: "area" } }, none: { type: "string" } },
      slots: { rows: { accepts: "row" } },
      render: {
        type: "group",
        cards: [
          { type: "list", rows: [{ $slot: "rows" }] },
          {
            $each: "areas",
            as: "area",
            render: {
              $each: { filter: { ...filter, area: { $item: "area" } } },
              empty: { $param: "none" },
              render: { type: "button" },
            },
          },
        ],
      },
    },
  },
};
const LISTS: Record<string, string> = { group: "cards", list: "rows", badges: "badges" };
function made(config: Node): Node {
  const result = resolveComponent(config, tangrams);
  if (!result.ok) throw new Error(result.errors.join("; "));
  return result.config as unknown as Node;
}
/** What a component with one list draws of it. */
const now = (hass: Hass, config: Node, key = LISTS[String(config.type)]!) =>
  partsNow(hass, key, made(config)[key] as unknown[]) as Node[];
const errors = (config: object) => {
  const result = resolveComponent(config, tangrams);
  return result.ok ? "" : result.errors.join("; ");
};
const each = (render: unknown, from = {}, rest = {}) => ({
  $each: { filter, ...from },
  render,
  ...rest,
});
const button = { type: "button" };

describe("a part repeated over a filter", () => {
  test("has its heading over it only while something fits", () => {
    const heading = { type: "heading", title: { text: "Lit" } };
    const config = { type: "group", cards: [each(button, {}, { heading, empty: "None" })] };
    expect(now(lit, config).map((part) => (part as Node).type)).toEqual([
      "heading",
      "button",
      "button",
    ]);
    expect(now(house(), config)).toHaveLength(1);
    expect(now(house(), config)).not.toMatchObject([{ type: "heading" }]);
  });

  test("is drawn for each entity that fits, among the list's others", () => {
    const cards = [
      { type: "button", entity: "light.c" },
      each(button),
      { type: "heading" },
      each({ type: "slider" }, { max: 1 }),
    ];
    expect(now(lit, { type: "group", cards })).toMatchObject([
      { type: "button", entity: "light.c" },
      { type: "button", entity: "light.a" },
      { type: "button", entity: "light.b" },
      { type: "heading" },
      { type: "slider", entity: "light.a" },
    ]);
  });

  test("stands in any list, where a part need not say its type", () => {
    expect(now(lit, { type: "list", rows: [each({ icon: "mdi:x" })] })).toMatchObject([
      { type: "row", icon: "mdi:x", entity: "light.a" },
      { type: "row", icon: "mdi:x", entity: "light.b" },
    ]);
    expect(now(lit, { type: "badges", badges: [each({})] })).toHaveLength(2);
    expect(
      now(lit, { type: "button", sub_buttons: [each({ tint: true })] }, "sub_buttons"),
    ).toMatchObject([{ entity: "light.a" }, { entity: "light.b" }]);
    expect(now(lit, { type: "stack", parts: [each(button)] }, "parts")).toHaveLength(2);
  });

  test("says how many more there are than its most", () => {
    const some = (max: number, more: unknown = "and {count} more") => ({
      type: "list",
      rows: [each({}, { max }, { more })],
    });
    expect(now(lit, some(1))).toMatchObject([
      { entity: "light.a" },
      { type: "row", title: { text: "and 1 more" } },
    ]);
    expect(now(lit, some(2))).toHaveLength(2);
    expect(now(house(), some(1))).toMatchObject([{ title: { text: "Nothing to show" } }]);
    const without = { type: "list", rows: [each({}, {}, { more: "and {count} more" })] };
    expect(errors(without)).toContain("more: needs a max");
  });

  test("can be several parts for each", () => {
    const cards = [each([button, { type: "slider" }])];
    expect(now(lit, { type: "group", cards }).map(({ type, entity }) => [type, entity])).toEqual([
      ["button", "light.a"],
      ["slider", "light.a"],
      ["button", "light.b"],
      ["slider", "light.b"],
    ]);
  });

  test("names the entity found, for a tangram's input too", () => {
    const render = { type: "tangram", tangram: "lamp", params: { light: { $item: "light" } } };
    const cards = [{ ...each(render), as: "light" }];
    expect(now(lit, { type: "group", cards })[0]).toMatchObject({
      type: "button",
      entity: "light.a",
    });
  });

  test("a part stays the same object while its entity fits, and is told apart by it", () => {
    const config = made({ type: "group", cards: [{ type: "heading" }, each(button)] });
    const at = (hass: Hass) => partsNow(hass, "cards", config.cards as unknown[]) as Node[];
    const before = at(lit);
    expect(at(house(entity("light.b", "on")))[1]).toBe(before[2]);
    expect(keysOf(before)).toEqual(["#0", "light.a#0", "light.b#0"]);
  });

  test("one inside what another repeats has its own entities", () => {
    const inside = {
      type: "group",
      cards: [
        { type: "button", entity: { $item: "entity" } },
        each(button, { filter: { domain: "light", state: "off" } }),
      ],
    };
    const [outer] = now(lit, { type: "group", cards: [each(inside)] });
    expect(partsNow(lit, "cards", outer!.cards as unknown[])).toMatchObject([
      { entity: "light.a" },
      { entity: "light.c" },
    ]);
  });

  test("goes through a filter for each item of a list, and stands in a slot", () => {
    const result = resolveInstance(
      { tangram: "room", params: { areas: ["den", "hall"] }, slots: { rows: [each({})] } },
      tangrams,
    );
    if (!result.ok) throw new Error(result.errors.join("; "));
    expect(filtersIn(result.config)).toEqual([
      filter,
      { ...filter, area: "den" },
      { ...filter, area: "hall" },
    ]);
  });
});

describe("while nothing fits", () => {
  const text = (cards: unknown[]) => JSON.stringify(now(dark, { type: "group", cards }));
  test("a list with nothing else says so, once", () => {
    expect(now(dark, { type: "group", cards: [each(button), each(button)] })).toHaveLength(1);
    expect(text([each(button)])).toContain("Nothing to show");
    expect(text([{ type: "heading" }, each(button)])).toContain("Nothing to show");
    expect(now(dark, { type: "group", cards: [{ type: "button" }, each(button)] })).toHaveLength(1);
    expect(now(dark, { type: "button", sub_buttons: [each({})] }, "sub_buttons")).toEqual([]);
  });

  test("so does one beside a part that hides itself while it has nothing", () => {
    const list = { type: "list", hide_empty: true, rows: [each({ type: "row" })] };
    expect(text([each(button), list])).toContain("Nothing to show");
  });

  test("each says what it is told to, a text or a part", () => {
    const cards = [each(button, {}, { empty: "All off" }), each(button, {}, { empty: button })];
    expect(now(dark, { type: "group", cards })).toMatchObject([
      { type: "list", rows: [{ title: { text: "All off", italic: true } }] },
      button,
    ]);
    expect(
      now(dark, { type: "badges", badges: [each({}, {}, { empty: { icon: "mdi:check" } })] }),
    ).toMatchObject([{ type: "badge", icon: "mdi:check" }]);
  });
});

describe("a row for each item of an attribute's list", () => {
  const rows = (recent: unknown, from = {}, render: unknown = {}) =>
    now(house(entity("sensor.events", "x", { recent })), {
      type: "list",
      rows: [{ $each: { entity: "sensor.events", attribute: "recent", ...from }, render }],
    });
  test("has a text as its title, up to max", () => {
    expect(rows(["Armed", "Disarmed", "x"], { max: 2 }, { icon: "mdi:x" })).toEqual([
      { type: "row", value: false, icon: "mdi:x", title: { text: "Armed" } },
      { type: "row", value: false, icon: "mdi:x", title: { text: "Disarmed" } },
    ]);
  });
  test("shows the named fields of mappings", () => {
    expect(
      rows([{ when: "8 Dec", what: "Armed", n: 3 }], { title: "what", subtitle: "when" }),
    ).toEqual([
      { type: "row", value: false, title: { text: "Armed" }, subtitle: { text: "8 Dec" } },
    ]);
  });
  test("there are none while it is not a list", () => {
    expect(JSON.stringify(rows("x"))).toContain("Nothing to show");
  });
  test("gives each row's templates its own item and index", () => {
    const [first, second] = rows(
      ["Alarm 'x'", { what: "Armed" }],
      {},
      {
        bullet: { template: "{{ item }}" },
        visibility: [{ condition: "template", value_template: "{{ index }}" }],
      },
    );
    expect(first?.bullet).toEqual({
      template: `{% set item = '"Alarm \\'x\\'"' | from_json %}{% set index = '1' | from_json %}{{ item }}`,
    });
    expect(second?.visibility).toEqual([
      {
        condition: "template",
        value_template: `{% set item = '{"what":"Armed"}' | from_json %}{% set index = '2' | from_json %}{{ index }}`,
      },
    ]);
  });
});

describe("is checked", () => {
  const cards = (...items: unknown[]) => errors({ type: "group", cards: items });
  const rows = ($each: unknown, render: unknown = {}) =>
    errors({ type: "list", rows: [{ $each, render }] });
  test("its part, where it stands", () => {
    expect(cards({ type: "heading" }, each({ type: "button", colour: "red" }))).toContain(
      "cards.1.render: ",
    );
    expect(cards(each([button, { type: "popup" }]))).toContain("cards.0.render.1.type");
    expect(cards(each(button, {}, { empty: { type: "nope" } }))).toContain("cards.0.empty");
    expect(cards(each(button, {}, { empty: { template: "x" } }))).toContain("cards.0.empty");
    const group = { type: "group", cards: [each({ type: "button", colour: "red" })] };
    expect(cards(each(group))).toContain("cards.0.render.cards.0.render: ");
    expect(cards(each({ type: "button", name: { template: "{{ entity }}" } }))).toBe("");
    expect(cards(each({ type: "button", colour: { template: "x" } }))).toContain("colour");
  });
  test("what it goes through", () => {
    const light = { domain: "light" };
    expect(rows({ entity: "sensor.a", attribute: "x" })).toBe("");
    expect(rows({ filter: light, sort: "state" })).toBe("");
    expect(rows({ entity: "sensor.a" })).toContain(
      "needs a filter, areas, floors, or entity and attribute",
    );
    expect(rows({ entity: "sensor.a", attribute: "x", sort: "name" })).toContain("$each.sort");
    expect(rows({ filter: light, title: "x" })).toContain("$each.title");
    expect(rows({ filter: {} })).toContain("needs something to fit");
    expect(rows({ filter: { exclude: "light.a" } })).toContain("needs something to fit");
    expect(rows({ filter: { attributes: { x: { above: 1 }, y: [1, "on"] }, below: 2 } })).toBe("");
    expect(rows({ filter: { attributes: { x: {} } } })).not.toBe("");
    expect(rows({ filter: { domain: "light", area: { template: "{{ 1 }}" } } })).toContain(
      "$each.filter.area",
    );
    expect(cards({ $each: { entity: "sensor.a", attribute: "x" }, render: button })).toContain(
      "makes rows",
    );
  });
  test("how it is written", () => {
    expect(cards({ ...each(button), where: { a: 1 } })).toContain("not where");
    expect(cards(each({ type: "button", name: { $index: "entity" } }))).toContain("$index");
    expect(cards(each(each(button)))).toContain("not another $each");
    expect(
      errors({
        type: "button",
        tap_action: { action: "toggle", target: { entity_id: [each("x")] } },
      }),
    ).toContain("not a value");
  });
});

test("is watched, and what stands for an entity is no entity", () => {
  const config = made({ type: "group", cards: [each(button)] });
  expect(filtersIn(config)).toEqual([filter]);
  expect([...entitiesIn(config)]).toEqual([]);
});

describe("a list that is hidden while empty", () => {
  const heading = { type: "heading", title: { text: "On" } };
  const nothing = (hass: Hass, config: Node) => hasNothing(hass, made(config));
  test("goes with what its repeats find, whatever it would say", () => {
    const list = { type: "group", cards: [heading, each(button, {}, { empty: "All off" })] };
    expect(nothing(dark, list)).toBe(true);
    expect(nothing(lit, list)).toBe(false);
  });
  test("stays for a part of its own, and not for a list in it that goes itself", () => {
    const inner = { type: "list", hide_empty: true, rows: [each({ type: "row" })] };
    expect(nothing(dark, { type: "group", cards: [inner, button] })).toBe(false);
    expect(nothing(dark, { type: "group", cards: [heading, inner] })).toBe(true);
    expect(nothing(lit, { type: "group", cards: [heading, inner] })).toBe(false);
  });
});

describe("a part repeated over areas and floors", () => {
  const home = {
    ...lit,
    entities: { "light.a": { area_id: "kitchen" }, "light.b": { area_id: "hall" } },
    areas: {
      kitchen: { name: "Kitchen", floor_id: "ground" },
      hall: { name: "Hall", floor_id: "ground" },
      attic: { name: "Attic", floor_id: "top" },
    },
    floors: { ground: { name: "Ground" }, top: { name: "Top" } },
  } as unknown as Hass;
  test("a button is about the area, and what asks of it gets its id", () => {
    const rooms = now(home, {
      type: "group",
      cards: [
        {
          $each: { areas: { floor: "ground" } },
          render: {
            type: "button",
            subtitle: { count: { ...filter, area: { $item: "area" } } },
          },
        },
      ],
    });
    expect(rooms).toMatchObject([
      { area: "kitchen", subtitle: { count: { ...filter, area: "kitchen" } } },
      { area: "hall", subtitle: { count: { ...filter, area: "hall" } } },
    ]);
  });
  test("a floor's areas, in a group for each", () => {
    const floors = now(home, {
      type: "group",
      cards: [
        {
          $each: { floors: {} },
          render: {
            type: "group",
            cards: [
              { type: "heading", title: { floor: { $item: "floor" } } },
              { $each: { areas: { floor: { $item: "floor" } } }, render: button },
            ],
          },
        },
      ],
    });
    expect(floors.map((one) => (one.cards as Node[])[0]!.title)).toMatchObject([
      { floor: "ground" },
      { floor: "top" },
    ]);
    expect(floors.map((one) => partsNow(home, "cards", one.cards as unknown[]).length)).toEqual([
      3, 2,
    ]);
    expect(partsNow(home, "cards", floors[1]!.cards as unknown[])[1]).toMatchObject({
      area: "attic",
    });
  });
  test("one source, and areas have only a name to be sorted by", () => {
    const over = (from: Node) =>
      errors({ type: "group", cards: [{ $each: from, render: button }] });
    expect(over({ areas: {}, floors: {} })).toContain("does not go with");
    expect(over({ areas: {}, sort: "state" })).toContain("only a name");
    expect(over({ areas: {}, sort: "name", max: 2 })).toBe("");
  });
});

describe("a filter so many at a time", () => {
  const button = (extra: Node = {}) => ({ type: "button", entity: { $item: "light" }, ...extra });
  const rows = (render: Node, more: Node = {}) => {
    const result = resolveComponent(
      {
        type: "group",
        cards: [{ $each: { filter: { domain: "light" } }, split: 2, ...more, as: "row", render }],
      },
      {},
    );
    if (!result.ok) throw new Error(result.errors.join());
    return (result.config as { cards: unknown[] }).cards;
  };
  const row = {
    type: "stack",
    parts: [{ $each: { $item: "row" }, as: "light", render: button() }],
  };
  const inRows = (parts: unknown[]) =>
    parts.map((part) => (part as { parts: Node[] }).parts.map(({ entity }) => entity));

  it("fills each row, and leaves out of the last what it has nothing for", () => {
    expect(inRows(partsNow(lit, "cards", rows(row)))).toEqual([
      ["light.a", "light.b"],
      ["light.c"],
    ]);
  });

  it("has the smaller row first where that is asked", () => {
    expect(inRows(partsNow(lit, "cards", rows(row, { rest_first: true })))).toEqual([
      ["light.a"],
      ["light.b", "light.c"],
    ]);
  });

  it("leaves a row as it is while its lights are the same, and in its place when they change", () => {
    const cards = rows(row);
    const before = partsNow(lit, "cards", cards) as object[];
    const keys = keysOf(before);
    const more = house(...["a", "b", "c", "d"].map((name) => entity(`light.${name}`, "on")));
    const after = partsNow(more, "cards", cards) as object[];
    expect(after[0]).toBe(before[0]);
    expect(inRows(after)[1]).toEqual(["light.c", "light.d"]);
    expect(keysOf(after)).toEqual(keys);
  });

  it("keeps what is about some that are there, without those that are not", () => {
    const all = {
      type: "button",
      name: "All",
      tap_action: {
        action: "perform-action",
        perform_action: "light.turn_off",
        target: { entity_id: { $item: "row" } },
      },
    };
    const made = partsNow(lit, "cards", rows({ type: "stack", parts: [all] }));
    const targets = made.map(
      (part) =>
        (part as { parts: { tap_action: { target: { entity_id: string[] } } }[] }).parts[0]!
          .tap_action.target.entity_id,
    );
    expect(targets).toEqual([["light.a", "light.b"], ["light.c"]]);
  });
});
