import { expect, test } from "vitest";
import type { HassEntity } from "../ha/types";
import { played } from "./mock";
import { meanwhile, nextStop, sentOff, travelled } from "./travel";

const cover = (state: string, attributes: Record<string, unknown> = {}): HassEntity => ({
  entity_id: "cover.a",
  state,
  attributes: { supported_features: 15, ...attributes },
  last_changed: "",
  last_updated: "",
});
const press = (entity: HassEntity, service: string, data = {}) =>
  played("cover.a", entity, "cover", service, data);

test("a cover opens a tenth at a time, and is open at the end", () => {
  const closed = cover("closed", { current_position: 0 });
  let travel = sentOff(closed, press(closed, "open_cover"), undefined)!;
  const seen = [];
  for (; travel.at !== travel.to; travel = nextStop(travel)) seen.push(travelled(travel, closed));
  expect(seen).toHaveLength(10);
  expect(seen[3]).toEqual({ state: "opening", attributes: { current_position: 30 } });
  expect(travelled(travel, closed)).toEqual({
    state: "open",
    attributes: { current_position: 100 },
  });
});

test("a press on the way stops it, and the next one turns it", () => {
  const closing = cover("closing", { current_position: 60 });
  const stop = press(closing, "toggle");
  expect(stop).toMatchObject({ stops: true, after: { state: "open" } });
  expect(press(closing, "stop_cover")).toMatchObject({ stops: true });
  const open = cover("open", { current_position: 60 });
  const toggle = press(open, "toggle");
  expect(sentOff(open, toggle, { at: 60, to: 0, way: "closing" })).toMatchObject({ to: 100 });
  expect(sentOff(open, toggle, { at: 60, to: 100, way: "opening" })).toMatchObject({ to: 0 });
});

test("one that cannot stop turns round, and one still has nothing to stop", () => {
  const opening = cover("opening", { supported_features: 3 });
  expect(press(opening, "toggle").after).toEqual({ state: "closed" });
  expect(press(cover("open"), "stop_cover").after).toBeUndefined();
});

test("one with no position says none, and goes to a position it is given", () => {
  const closed = cover("closed");
  const travel = sentOff(closed, press(closed, "toggle"), undefined)!;
  expect(travel).toEqual({ at: 0, to: 100, way: "opening" });
  expect(travelled(nextStop(travel), closed)).toEqual({ state: "opening" });
  const open = cover("open", { current_position: 90 });
  const set = press(open, "set_cover_position", { position: 75 });
  const way = sentOff(open, set, undefined)!;
  expect(travelled(nextStop(nextStop(way)), open)).toEqual({
    state: "open",
    attributes: { current_position: 75 },
  });
});

test("a lock turns first, and a light does not wait", () => {
  const lock = { ...cover("locked"), entity_id: "lock.a" };
  expect(meanwhile(lock, { state: "unlocked" })).toMatchObject({
    first: { state: "unlocking" },
    then: { state: "unlocked" },
  });
  expect(meanwhile({ ...cover("off"), entity_id: "light.a" }, { state: "on" })).toBeUndefined();
});

test("a cover that never says how far it is open does not begin to", () => {
  const open = cover("open");
  expect(press(open, "open_cover").after).toEqual({ state: "open" });
  expect(sentOff(open, press(open, "open_cover"), undefined)).toBeUndefined();
  const travel = sentOff(open, press(open, "close_cover"), undefined)!;
  expect(travelled(nextStop(travel), open)).toEqual({ state: "closing" });
});
