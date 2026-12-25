import { isNode } from "../schema/check";

// Small values as rows and fields, and back.

export interface Pair {
  key: string;
  value: unknown;
}

export const pairRows = (value: unknown): Pair[] =>
  isNode(value) ? Object.entries(value).map(([key, one]) => ({ key, value: one })) : [];

/** Rows as one mapping; the first of two with the same key stays. None is nothing. */
export function fromPairs(rows: readonly Pair[]): Record<string, unknown> | undefined {
  const made: Record<string, unknown> = {};
  for (const { key, value } of rows) if (!Object.hasOwn(made, key)) made[key] = value;
  return rows.length ? made : undefined;
}

export const SIDES = ["top", "right", "bottom", "left"] as const;

/** The four sides of a padding, as CSS reads one to four lengths. */
export function sidesOf(value: unknown): (number | undefined)[] {
  const given = (typeof value === "string" ? value.trim().split(/\s+/) : [value])
    .map((one) => (typeof one === "string" ? Number.parseFloat(one) : one))
    .map((one) => (typeof one === "number" && Number.isFinite(one) ? one : undefined));
  const [top, right = top, bottom = top, left = right] = given;
  return [top, right, bottom, left];
}

/** One side changed; a side left empty is 0. All four are always written, as each has a field. */
export function withSide(value: unknown, index: number, to: unknown): string {
  const next = sidesOf(value).map((one) => one ?? 0);
  next[index] = typeof to === "number" ? Math.max(0, to) : 0;
  return next.join(" ");
}
