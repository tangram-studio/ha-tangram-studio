import { edgesOf, placeOf } from "../components/place";
import { isNode, isTemplate, type Node } from "../schema/check";
import { isMap } from "../ha/maps";
import { getAt, isAround, setAt, type Path } from "../studio/draft";
import { PLACES, type Place } from "../schema/components";

// Where a part stands on a canvas or over a picture, for its form and for a drag on the preview.

/** The options of a `place` beside where it is pinned. */
export const PLACE_SIZES = ["x", "y", "width", "height"] as const;
export type PlaceSize = (typeof PLACE_SIZES)[number];

/** What an offset is called depends on the side it goes in from. */
export function sizeName(name: PlaceSize, at: string): string {
  const { x, y } = edgesOf(at);
  if (name === "x")
    return { start: "From the left", end: "From the right", center: "To the right" }[x]!;
  if (name === "y") return { start: "From the top", end: "From the bottom", center: "Down" }[y]!;
  return name === "width" ? "Width" : "Height";
}

/** A place that is given by an input, a template or a map as a whole, and has no form. */
export const isPlain = (place: unknown): boolean =>
  !isNode(place) ||
  (!isTemplate(place) && !isMap(place) && !Object.keys(place).some((key) => key.startsWith("$")));

/** What is typed for an offset or a size: a number is in px. Undefined for what is neither yet. */
export function sizeFrom(name: PlaceSize, text: string): { value?: number | string } | undefined {
  const typed = text.trim().replace(/\s*px$/, "");
  if (!typed) return {};
  const [, number, percent] = /^(-?\d+(?:\.\d+)?)\s*(%?)$/.exec(typed) ?? [];
  if (number === undefined) return undefined;
  if (Number(number) < 0 && (name === "width" || name === "height")) return undefined;
  return { value: percent ? `${number}%` : Number(number) };
}

/** A part with its place changed; written as a word where it is only where the part is pinned. */
export function withPlace(node: Node, change: Partial<Record<keyof Place, unknown>>): Node {
  const now: Node = { ...placeOf(node.place), ...change };
  const { at, ...rest } = Object.fromEntries(
    Object.entries(now).filter(
      ([key, value]) => value !== undefined && !((key === "x" || key === "y") && value === 0),
    ),
  );
  const own = Object.keys(rest).length ? { ...(at !== "center" && { at }), ...rest } : at;
  const out: Node = { ...node, place: own };
  if (own === "center") delete out.place;
  return out;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** How near the middle, or an edge, a dragged part goes right to it, in px. */
const SNAP = 6;
/** A drag goes by steps of this many px, as the space in a card does. */
const STEP = 4;

/** How a drag gives an offset: in px, or as a part of what it is over. */
export interface Drag {
  rtl?: boolean;
  percent?: { x: boolean; y: boolean };
}

/**
 * Where a part dragged to `part` on a canvas is pinned: to the side it is in the third of, else to
 * the middle, so that it stays there on a wider or taller canvas.
 */
export function placeAt(canvas: Box, part: Box, { rtl = false, percent }: Drag = {}): Place {
  const axis = (from: number, size: number, own: number, percent = false) => {
    const middle = from + own / 2 - size / 2;
    const offset = (px: number): number | string => {
      const by = percent ? Math.round((px / size) * 100) : Math.round(px / STEP) * STEP;
      return !by ? 0 : percent ? `${by}%` : by;
    };
    // One as wide as the canvas has nowhere to go.
    if (own >= size - 1 || Math.abs(middle) <= SNAP) return { edge: "center", by: 0 };
    if (Math.abs(middle) < size / 6) return { edge: "center", by: offset(middle) };
    const far = size - from - own;
    const by = Math.min(from, far);
    return { edge: from <= far ? "start" : "end", by: Math.abs(by) <= SNAP ? 0 : offset(by) };
  };
  const right = canvas.left + canvas.width - part.left - part.width;
  const x = axis(rtl ? right : part.left - canvas.left, canvas.width, part.width, percent?.x);
  const y = axis(part.top - canvas.top, canvas.height, part.height, percent?.y);
  const at = PLACES.find((one) => {
    const edges = edgesOf(one);
    return edges.x === x.edge && edges.y === y.edge;
  })!;
  return { at, ...(x.by && { x: x.by }), ...(y.by && { y: y.by }) };
}

/** The box a part of this size has in a place that a drag gave it. */
export function boxAt(canvas: Box, part: Box, place: Place, rtl = false): Box {
  const edges = edgesOf(place.at ?? "center");
  const axis = (edge: string, size: number, own: number, by: number | string = 0): number => {
    const px = typeof by === "number" ? by : (parseFloat(by) / 100) * size;
    return edge === "start" ? px : edge === "end" ? size - own - px : (size - own) / 2 + px;
  };
  const x = axis(edges.x, canvas.width, part.width, place.x);
  const { width, height } = part;
  return {
    left: canvas.left + (rtl ? canvas.width - width - x : x),
    top: canvas.top + axis(edges.y, canvas.height, height, place.y),
    width,
    height,
  };
}

/**
 * What is drawn with the part at `path` pinned to `place`; of a repeat or a condition, the part in
 * it. Undefined where it cannot be: something else gives its place, or it is several parts.
 */
export function standIn<T>(render: T, path: Path, place: Place): T | undefined {
  let at = path;
  while (isAround(getAt(render, at))) at = [...at, "render"];
  const node = getAt(render, at);
  if (!isNode(node) || !isPlain(node.place)) return undefined;
  const { place: own } = node;
  if (isNode(own) && [own.at, own.x, own.y].some((one) => typeof one === "object"))
    return undefined;
  const { at: pinned, x, y } = place;
  return setAt(render, at, withPlace(node, { at: pinned, x, y })) as T;
}
