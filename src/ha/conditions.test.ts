import { describe, expect, it } from "vitest";
import type { Condition } from "../schema/conditions";
import { conditionSchema, isServer, type ServerCondition } from "../schema/conditions";
import { forServer, holds, needs } from "./conditions";
import type { Hass } from "./types";

const entity = (id: string, state: string, attributes = {}) => ({
  entity_id: id,
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const hass = {
  states: {
    "switch.lock": entity("switch.lock", "on"),
    "sensor.t": entity("sensor.t", "21.5", { level: 80, none: [], two: ["a", "b"] }),
    "sensor.limit": entity("sensor.limit", "20"),
    "sensor.gone": entity("sensor.gone", "unavailable"),
    "sensor.blank": entity("sensor.blank", ""),
  },
  user: { id: "u1" },
} as unknown as Hass;

const check = (condition: unknown, template?: unknown): boolean =>
  holds(conditionSchema.parse(condition) as Condition, {
    hass,
    entity: "switch.lock",
    template: () => template,
    screen: (query) => query === "(min-width: 1px)",
  });

describe("conditions", () => {
  it.each([
    [{ condition: "state", state: "on" }, true],
    // As YAML 1.1 reads an unquoted `on`.
    [{ condition: "state", state: true }, true],
    [{ condition: "state", state_not: [true, "unavailable"] }, false],
    [{ condition: "count", filter: { domain: "sensor" } }, true],
    [{ condition: "count", filter: { domain: "light" } }, false],
    [{ condition: "count", filter: { domain: "light" }, below: 1 }, true],
    [{ condition: "count", filter: { domain: "sensor" }, above: 4 }, false],
    [{ condition: "count", filter: { domain: "sensor" }, above: 3, below: 5 }, true],
    [{ condition: "state", state: ["off", "on"] }, true],
    [{ condition: "state", state_not: "on" }, false],
    [{ condition: "state", entity: "sensor.gone", state: "unavailable" }, true],
    [{ condition: "state", entity: "sensor.no", state: "unavailable" }, true],
    [{ condition: "state", entity: "sensor.t", attribute: "level", state: "80" }, true],
    // A list reads as its items joined by commas; an empty one as nothing, as documented.
    [{ condition: "state", entity: "sensor.t", attribute: "none", state: "" }, true],
    [{ condition: "state", entity: "sensor.t", attribute: "two", state: "" }, false],
    [{ condition: "state", entity: "sensor.t", attribute: "two", state: "a,b" }, true],
    [{ condition: "numeric_state", entity: "sensor.t", above: 21 }, true],
    [{ condition: "numeric_state", entity: "sensor.t", above: 21.5 }, false],
    [{ condition: "numeric_state", entity: "sensor.t", above: "sensor.limit" }, true],
    [{ condition: "numeric_state", entity: "sensor.gone", below: 5 }, false],
    // An empty state is no number, and above all not zero.
    [{ condition: "numeric_state", entity: "sensor.blank", below: 5 }, false],
    [{ condition: "available", entity: "sensor.gone" }, false],
    [{ condition: "available", entity: "sensor.no" }, false],
    [{ condition: "available" }, true],
    [{ condition: "user", users: ["u1"] }, true],
    [{ condition: "user", users: ["u2"] }, false],
    [{ condition: "screen", media_query: "(min-width: 1px)" }, true],
    [{ condition: "not", conditions: [{ condition: "state", state: "off" }] }, true],
    [
      {
        condition: "or",
        conditions: [
          { condition: "state", state: "off" },
          { condition: "user", users: ["u1"] },
        ],
      },
      true,
    ],
  ])("%j is %s", (condition, expected) => expect(check(condition)).toBe(expected));

  it("reads a template's truth, and takes one that is not known yet as false", () => {
    const condition = { condition: "template", template: "x" };
    expect(check(condition, true)).toBe(true);
    expect(check(condition, "on")).toBe(true);
    expect(check(condition, "False")).toBe(false);
    expect(check(condition)).toBe(false);
  });

  it.each([
    { condition: "state" },
    { condition: "numeric_state", entity: "sensor.t" },
    { condition: "state", state: "on", entty: "a.b" },
    { condition: "and", conditions: [{ condition: "state" }] },
  ])("rejects %j", (condition) => expect(conditionSchema.safeParse(condition).success).toBe(false));

  it("keeps its own messages for a condition of its own", () => {
    const parsed = conditionSchema.safeParse({ condition: "state", entity: "a.b" });
    expect(parsed.error?.issues.map((issue) => issue.message)).toEqual([
      "needs state or state_not",
    ]);
  });
});

describe("Home Assistant's automation format", () => {
  it.each([
    { condition: "state", entity_id: "light.a", state: "on", for: { minutes: 5 } },
    { condition: "template", value_template: "{{ true }}" },
    { condition: "sun", after: "sunset" },
    { condition: "time", after: "08:00", weekday: ["mon"] },
    // Integrations add kinds of their own; a mistyped kind is Home Assistant's to report.
    { condition: "stat", state: "on" },
  ])("passes %j to Home Assistant", (condition) => {
    expect(isServer(condition)).toBe(true);
    expect(conditionSchema.safeParse(condition).success).toBe(true);
  });

  it.each([
    { condition: "state", entity: "light.a", state: "on" },
    { condition: "template", template: "{{ true }}" },
    { condition: "and", conditions: [{ condition: "sun", after: "sunset" }] },
  ])("checks %j itself", (condition) => expect(isServer(condition)).toBe(false));

  it("names the entity as Home Assistant does, the part's own when there is none", () => {
    const own = { condition: "state", state: "on", for: "00:05:00" };
    expect(forServer(own, "light.a")).toEqual({ ...own, entity_id: "light.a" });
    expect(forServer({ ...own, entity: "light.b" }, "light.a")).toEqual({
      ...own,
      entity_id: "light.b",
    });
    const sun = { condition: "sun", after: "sunset" };
    expect(forServer(sun, "light.a")).toEqual(sun);
  });

  it("holds as Home Assistant says, and not while it has not said", () => {
    const sun: ServerCondition = { condition: "sun", after: "sunset" };
    const asked: ServerCondition[] = [];
    const context = (answer: boolean | undefined) => ({
      hass,
      template: () => undefined,
      screen: () => false,
      server: (condition: ServerCondition) => (asked.push(condition), answer),
    });
    expect(holds(sun, context(true))).toBe(true);
    expect(holds(sun, context(false))).toBe(false);
    expect(holds(sun, context(undefined))).toBe(false);
    expect(holds({ condition: "not", conditions: [sun] }, context(false))).toBe(true);
    expect(asked).toEqual([sun, sun, sun, sun]);
  });

  it("is listed by what the conditions need, inside groups too", () => {
    const sun = { condition: "sun", after: "sunset" };
    expect(
      needs([
        { condition: "screen", media_query: "(min-width: 1px)" },
        { condition: "or", conditions: [sun] },
      ]).servers,
    ).toEqual([sun]);
  });
});

describe("time", () => {
  // A Wednesday, 22:30 in UTC; the server's clock is used, set to UTC.
  const now = new Date("2026-11-25T22:30:00Z");
  const utc = {
    ...hass,
    locale: { language: "en", time_zone: "server" },
    config: { time_zone: "UTC" },
  } as unknown as Hass;
  const at = (condition: object) =>
    holds(conditionSchema.parse({ condition: "time", ...condition }) as Condition, {
      hass: utc,
      template: () => undefined,
      screen: () => false,
      now,
    });
  it("holds between after and before, both ends included", () => {
    expect(at({ after: "22:00", before: "23:00" })).toBe(true);
    expect(at({ after: "22:30", before: "23:00" })).toBe(true);
    expect(at({ after: "08:00", before: "22:29:59" })).toBe(false);
  });
  it("passes midnight when before is earlier than after", () => {
    expect(at({ after: "22:00", before: "06:00" })).toBe(true);
    expect(at({ after: "23:00", before: "06:00" })).toBe(false);
  });
  it("takes one end alone, and weekdays", () => {
    expect(at({ after: "22:00" })).toBe(true);
    expect(at({ before: "22:00" })).toBe(false);
    expect(at({ weekdays: ["wed"] })).toBe(true);
    expect(at({ weekdays: ["sat", "sun"], after: "00:00" })).toBe(false);
  });
  it("reads the server's clock only when the user chose it", () => {
    const tokyo = {
      ...utc,
      config: { time_zone: "Asia/Tokyo" },
    } as unknown as Hass;
    // 07:30 on Thursday in Tokyo.
    const there = (condition: object) =>
      holds(conditionSchema.parse({ condition: "time", ...condition }) as Condition, {
        hass: tokyo,
        template: () => undefined,
        screen: () => false,
        now,
      });
    expect(there({ after: "07:00", before: "08:00", weekdays: ["thu"] })).toBe(true);
  });
  it("rejects what Home Assistant rejects", () => {
    const bad = (c: object) => conditionSchema.safeParse({ condition: "time", ...c }).success;
    expect(bad({})).toBe(false);
    expect(bad({ after: "25:00" })).toBe(false);
    expect(bad({ after: "08:00", before: "08:00" })).toBe(false);
    expect(bad({ weekdays: ["monday"] })).toBe(false);
  });
});

describe("location", () => {
  const where = (person: object, condition: object) => {
    const states = {
      "person.me": entity("person.me", "home", { user_id: "u1", ...person }),
      "zone.home": entity("zone.home", "1", { friendly_name: "Home" }),
      "zone.work": entity("zone.work", "0", { friendly_name: "Work" }),
      "zone.town": entity("zone.town", "1", { friendly_name: "Town", passive: true }),
    };
    const at = { ...hass, states } as unknown as Hass;
    const { state, ...attributes } = { state: "home", ...person } as Record<string, unknown>;
    states["person.me"] = entity("person.me", String(state), { user_id: "u1", ...attributes });
    return holds(conditionSchema.parse({ condition: "location", ...condition }) as Condition, {
      hass: at,
      template: () => undefined,
      screen: () => false,
    });
  };
  it("matches the viewing user's person by state name", () => {
    expect(where({}, { locations: ["home"] })).toBe(true);
    expect(where({ state: "Work" }, { locations: ["home"] })).toBe(false);
    expect(where({ state: "not_home" }, { away: true })).toBe(true);
  });
  it("matches zones by entity id, the active one or any", () => {
    expect(where({ state: "Work" }, { target: { entity_id: "zone.work" } })).toBe(true);
    const both = { state: "home", in_zones: ["zone.home", "zone.town"] };
    expect(where(both, { target: { entity_id: "zone.town" } })).toBe(true);
    expect(where(both, { target: { entity_id: "zone.town" }, match_mode: "active_zone" })).toBe(
      false,
    );
  });
  it("needs a person for the user", () => {
    expect(where({ user_id: "someone else" }, { locations: ["home"] })).toBe(false);
  });
});

describe("width", () => {
  const at = (condition: unknown, width: number | undefined): boolean =>
    holds(conditionSchema.parse(condition) as Condition, {
      hass,
      template: () => undefined,
      screen: () => false,
      width: () => width,
    });

  it("reads the card's width, both ends left out", () => {
    expect(at({ condition: "width", below: 250 }, 180)).toBe(true);
    expect(at({ condition: "width", below: 250 }, 250)).toBe(false);
    expect(at({ condition: "width", above: 250 }, 370)).toBe(true);
    expect(at({ condition: "width", above: 200, below: 400 }, 370)).toBe(true);
    expect(at({ condition: "width", above: 200, below: 400 }, 760)).toBe(false);
  });

  it("does not hold before the card is measured", () => {
    expect(at({ condition: "width", below: 250 }, undefined)).toBe(false);
  });

  it("needs a bound", () => {
    expect(conditionSchema.safeParse({ condition: "width" }).success).toBe(false);
    expect(conditionSchema.safeParse({ condition: "width", below: "x" }).success).toBe(false);
  });
});
