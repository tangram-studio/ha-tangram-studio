import type { HassEntity } from "./types";

// Which of a home's entities a card starts with: a light that is on shows its colour and its slider,
// where one that is off shows neither.

type States = Record<string, HassEntity | undefined>;

const PART_WAY = [51, 230] as const;
const rank = (id: string, states: States): number => {
  if (!id.startsWith("light.")) return 0;
  const entity = states[id];
  if (entity?.state !== "on") return 2;
  const { brightness } = entity.attributes;
  const partly =
    typeof brightness === "number" && brightness >= PART_WAY[0] && brightness <= PART_WAY[1];
  return partly ? 0 : 1;
};

/** The entities, those that show most first among the lights; otherwise as Home Assistant has them. */
export function likely(states: States): string[] {
  const ids = Object.keys(states);
  const lights = ids
    .filter((id) => id.startsWith("light."))
    .sort((a, b) => rank(a, states) - rank(b, states));
  return ids.map((id) => (id.startsWith("light.") ? lights.shift()! : id));
}
