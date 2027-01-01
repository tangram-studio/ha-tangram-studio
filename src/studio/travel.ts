import { domainOf, type HassEntity } from "../ha/types";
import type { Mock, MockAction } from "./mock";

// What takes its time at home takes it in a preview too: a cover or a valve goes a tenth of its way
// every second, as Home Assistant's own demo has it, and can be stopped or turned on the way; a lock
// turns, and a mower or a vacuum drives back.

/** How often a cover moves on, and how far, in percent. */
export const TICK = 1000;
const STEP = 10;

/** Where something that opens is, and the way it went last. */
export interface Travel {
  at: number;
  to: number;
  way: "opening" | "closing";
}

const OPENS = ["cover", "valve"];
const positionOf = ({ attributes }: HassEntity): number | undefined =>
  typeof attributes.current_position === "number" ? attributes.current_position : undefined;

/** What it is on the way, or where it ended. Its position is told only where the entity has one. */
export function travelled({ at, to, way }: Travel, entity: HassEntity): Mock {
  const state = at === to ? (at > 0 ? "open" : "closed") : way;
  return positionOf(entity) === undefined
    ? { state }
    : { state, attributes: { current_position: at } };
}

/** The journey that an action sends a cover or a valve on; undefined where it goes nowhere. */
export function sentOff(
  entity: HassEntity | undefined,
  { after, toggles }: MockAction,
  before: Travel | undefined,
): Travel | undefined {
  if (!entity || !OPENS.includes(domainOf(entity.entity_id)) || !after) return undefined;
  const goal = after.attributes?.current_position;
  if (typeof goal !== "number" && after.state === entity.state) return undefined;
  const at = positionOf(entity) ?? before?.at ?? (entity.state === "closed" ? 0 : 100);
  let to = typeof goal === "number" ? goal : after.state === "closed" ? 0 : 100;
  // Stopped while it closed, it opens again, as Home Assistant turns it.
  if (toggles && entity.state === "open" && at < 100 && before?.way === "closing") to = 100;
  return at === to ? undefined : { at, to, way: to > at ? "opening" : "closing" };
}

export const nextStop = (one: Travel): Travel => ({
  ...one,
  at: one.to > one.at ? Math.min(one.to, one.at + STEP) : Math.max(one.to, one.at - STEP),
});

/** What another entity is meanwhile, and for how long, before it is as an action leaves it. */
export function meanwhile(
  entity: HassEntity | undefined,
  after: Mock | undefined,
): { first: Mock; then: Mock; wait: number } | undefined {
  if (!entity || !after?.state || after.state === entity.state) return undefined;
  const kind = domainOf(entity.entity_id);
  if (kind === "lock" && ["locked", "unlocked"].includes(after.state))
    return {
      first: { ...after, state: after.state === "locked" ? "locking" : "unlocking" },
      then: after,
      wait: 2 * TICK,
    };
  if (["vacuum", "lawn_mower"].includes(kind) && after.state === "returning")
    return { first: after, then: { state: "docked" }, wait: 5 * TICK };
  return undefined;
}
