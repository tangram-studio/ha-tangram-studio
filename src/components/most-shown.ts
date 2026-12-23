import type { AnyCondition, Condition } from "../schema/conditions";

// How many of a card's sub-buttons can show at once. Two whose conditions exclude each other (one
// while a lock is off, one while it is on) never stand beside each other, so they need room once.

type State = Extract<Condition, { condition: "state" }>;
/** Any state that no condition names. */
const OTHER = Symbol("other");
type Value = string | typeof OTHER;
/** More cases than this are not worked out: then every one is taken to show. */
const MOST = 256;

const texts = (value: unknown): string[] =>
  (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(String);

/** The states a part needs all of; a condition of another kind may hold, so it is left out. */
function needs(conditions: readonly AnyCondition[], own: string | undefined): State[] {
  return conditions.flatMap((one): State[] => {
    if (one.condition === "and")
      return needs((one as { conditions: AnyCondition[] }).conditions, own);
    if (one.condition !== "state") return [];
    const state = one as State;
    const entity = state.entity ?? own;
    // Another entity's id stands for that entity's state.
    const named = [...texts(state.state), ...texts(state.state_not)];
    if (entity === undefined || state.attribute !== undefined || named.some((s) => s.includes(".")))
      return [];
    return [{ ...state, entity }];
  });
}

export interface Shown {
  type?: string;
  entity?: string | undefined;
  visibility?: readonly AnyCondition[] | undefined;
}

/** The most of these that can show in one moment. */
export function mostShown(items: readonly Shown[]): number {
  const wanted = items.map(({ entity, visibility }) => needs(visibility ?? [], entity));
  const states = new Map<string, Set<Value>>();
  for (const { entity, state, state_not } of wanted.flat()) {
    const known = states.get(entity!) ?? new Set<Value>([OTHER]);
    for (const text of [...texts(state), ...texts(state_not)]) known.add(text);
    states.set(entity!, known);
  }
  const cases = [...states].reduce((product, [, known]) => product * known.size, 1);
  if (cases > MOST) return items.length;
  let most = 0;
  const each = (left: [string, Set<Value>][], now: Map<string, Value>): void => {
    const [first, ...rest] = left;
    if (!first) {
      const holds = ({ entity, state, state_not }: State): boolean => {
        const value = now.get(entity!)!;
        const among = (list: unknown) => value !== OTHER && texts(list).includes(value);
        return (
          (state === undefined || among(state)) && !(state_not !== undefined && among(state_not))
        );
      };
      most = Math.max(most, wanted.filter((all) => all.every(holds)).length);
      return;
    }
    for (const value of first[1]) each(rest, new Map(now).set(first[0], value));
  };
  each([...states], new Map());
  return most;
}
