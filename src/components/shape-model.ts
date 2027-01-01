import type { ShapeConfig } from "../schema/components";

// What a shape is drawn with, worked out without a page.

type Kind = NonNullable<ShapeConfig["shape"]>;
export const SIZE = 48;
export const THICKNESS = 4;
/** How long the dashes of what flows are. */
export const DASH = 8;

export const kindOf = ({ shape = "circle" }: Partial<ShapeConfig>): Kind => shape;

/** Whether it is as wide as there is room for: a line that is not turned, and says no size. */
export const isWide = (config: Partial<ShapeConfig>): boolean =>
  kindOf(config) === "line" && config.size === undefined && !config.rotate;

const RADIANS = Math.PI / 180;
const round = (value: number): number => Math.round(value * 100) / 100;

/** Points on a circle, each nearer or farther by its own share, with a smooth curve through them. */
export function blob(variation = 1): string {
  const count = 7;
  // A few of the many ways to be uneven, always the same one for a number.
  const uneven = (at: number) => Math.sin(variation * 12.9898 + at * (1.7 + variation * 0.37));
  const points = Array.from({ length: count }, (_, at) => {
    const far = 43 + 7 * uneven(at);
    const angle = at * (360 / count) * RADIANS;
    return [50 + Math.cos(angle) * far, 50 + Math.sin(angle) * far] as const;
  });
  const point = (at: number) => points[(at + count) % count]!;
  const curves = points.map((from, at) => {
    const [before, to, after] = [point(at - 1), point(at + 1), point(at + 2)];
    const by = [0, 1].map((axis) => [
      round(from[axis]! + (to[axis]! - before[axis]!) / 6),
      round(to[axis]! - (after[axis]! - from[axis]!) / 6),
    ]);
    return `C${by[0]![0]} ${by[1]![0]} ${by[0]![1]} ${by[1]![1]} ${round(to[0])} ${round(to[1])}`;
  });
  return `M${round(points[0]![0])} ${round(points[0]![1])}${curves.join("")}Z`;
}

/** How its ends and its dashes are drawn: a dash no longer than the line is thick is a round dot. */
export function strokeOf(dash: number | undefined, thickness: number) {
  if (!dash) return { strokeLinecap: "round" };
  return dash <= thickness
    ? { strokeLinecap: "round", strokeDasharray: `0 ${2 * dash}` }
    : { strokeLinecap: "butt", strokeDasharray: String(dash) };
}

/** Its dashes; round a ring this long, as many as fit it without a seam. */
export function dashes(dash: number | undefined, round?: number): number | undefined {
  if (!dash || !round) return dash;
  const pairs = Math.max(1, Math.round(round / (2 * dash)));
  return Math.round((round / pairs / 2) * 1000) / 1000;
}

/**
 * The box a line this long and thick takes, turned; and where in it the line starts and ends, in
 * shares of its width and height, so that it still goes from corner to corner in a box of another size.
 */
export function lineBox(size: number, thickness: number, rotate = 0) {
  const turn = rotate * RADIANS;
  const long = Math.max(0, size - thickness);
  const ends = (part: number): [string, string] =>
    Math.abs(part) < 0.001 ? ["50%", "50%"] : part > 0 ? ["0%", "100%"] : ["100%", "0%"];
  const [x1, x2] = ends(Math.cos(turn));
  const [y1, y2] = ends(Math.sin(turn));
  return {
    width: round(Math.abs(Math.cos(turn)) * long + thickness),
    height: round(Math.abs(Math.sin(turn)) * long + thickness),
    line: { x1, y1, x2, y2 },
  };
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
/** A box to draw in: a stroke straight up or across has only one side, and stands in the middle. */
export function drawable({ x, y, width, height }: Box): Box {
  if (width && height) return { x, y, width, height };
  const side = Math.max(width, height) || 1;
  return { x: x - (side - width) / 2, y: y - (side - height) / 2, width: side, height: side };
}
