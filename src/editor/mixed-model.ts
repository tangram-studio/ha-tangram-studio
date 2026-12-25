import { isNode, type Node } from "../schema/check";
import { same } from "../schema/same";
import { isAround, isGiven, type Path } from "../studio/draft";

// A value that parameters give parts of, such as an action whose target is a parameter. A form
// shows it with what the preview has in their place; what comes back keeps every reference whose
// value was left alone.

/** Whether some of a list are made for each item of another, or only if something is given. */
const holdsAround = (value: unknown): boolean => Array.isArray(value) && value.some(isAround);

/** `next`, with each reference of `before` back in place where its value is still as `shown`. */
export function restored(before: unknown, shown: unknown, next: unknown): unknown {
  if (isGiven(before) || isAround(before) || holdsAround(before))
    return same(shown, next) ? before : next;
  if (Array.isArray(before) && Array.isArray(shown) && Array.isArray(next)) {
    // An item moved or removed takes its reference along.
    const left = shown.map((value: unknown, index) => ({ value, index }));
    return next.map((item: unknown, index) => {
      const at = left.findIndex(({ value }) => same(value, item));
      if (at >= 0) return before[left.splice(at, 1)[0]!.index] as unknown;
      return next.length === before.length ? restored(before[index], shown[index], item) : item;
    });
  }
  if (isNode(before) && isNode(shown) && isNode(next)) {
    return Object.fromEntries(
      Object.entries(next).map(([key, value]) => [key, restored(before[key], shown[key], value)]),
    );
  }
  return next;
}

/** A place in a value that a parameter gives, or can: its path, and what is there. */
export interface Place {
  path: Path;
  value: unknown;
}

const MOST = 40;
/** Every single value in it, each reference, and each entry made for the items of a list. */
export function placesIn(value: unknown, path: Path = []): Place[] {
  if (isGiven(value) || isAround(value)) return [{ path, value }];
  if (Array.isArray(value)) {
    // A plain list, such as a target's entities, is one value.
    if (value.every((item) => !isNode(item) && !Array.isArray(item))) return [{ path, value }];
    return value.flatMap((item, index) => placesIn(item, [...path, index])).slice(0, MOST);
  }
  if (isNode(value))
    return Object.entries(value)
      .flatMap(([key, child]) => placesIn(child, [...path, key]))
      .slice(0, MOST);
  return value === undefined || value === null ? [] : [{ path, value }];
}

/** The parameter that can give a value like this one. */
export function kindOfPlace({ path, value }: Place): Node {
  const key = [...path].reverse().find((one) => typeof one === "string");
  const single: Node =
    key === "entity_id" || key === "entity" || key === "entities"
      ? { type: "entity" }
      : key === "area_id" || key === "area"
        ? { type: "area" }
        : key === "icon"
          ? { type: "icon" }
          : key === "color"
            ? { type: "color" }
            : typeof value === "number"
              ? { type: "number" }
              : typeof value === "boolean"
                ? { type: "boolean" }
                : { type: "string" };
  return Array.isArray(value) ? { type: "list", of: single } : single;
}

/** Places of an action worth offering though nothing is there yet: whose entities it is about. */
export function placesOfAction(action: unknown): Place[] {
  const places = placesIn(action).filter(({ path }) => !FIXED.has(String(path.at(-1))));
  if (!isNode(action)) return places;
  const missing = (path: Path): Place[] =>
    places.some((place) => place.path.join(".").startsWith(path.join(".")))
      ? []
      : [{ path, value: undefined }];
  const kind = action.action ?? action.tap_action;
  if (kind === "perform-action" || kind === "call-service")
    places.unshift(...missing(["target", "entity_id"]));
  else if (kind === "more-info") places.unshift(...missing(["entity"]));
  return places;
}
const FIXED = new Set(["action", "perform_action", "service"]);
