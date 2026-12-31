import { PLACES, type Place } from "../schema/components";

// Where a part stands on a canvas or over a picture, as the CSS of an item of a grid with one cell.
// The offset of a pinned part is its margin, so that a canvas is tall enough for the part and it.

const isPlace = (at: unknown): at is (typeof PLACES)[number] =>
  (PLACES as readonly unknown[]).includes(at);

/** A place in full: a word is only where it is pinned, and nothing is the middle. */
export function placeOf(place: unknown): Place & { at: (typeof PLACES)[number] } {
  if (typeof place === "object" && place !== null) {
    const { at, ...rest } = place as Place;
    return { ...rest, at: isPlace(at) ? at : "center" };
  }
  return { at: isPlace(place) ? place : "center" };
}

/** Its edge on each axis, as `top_left` names both. */
export const edgesOf = (at: string) => ({
  x: /left/.test(at) ? "start" : /right/.test(at) ? "end" : "center",
  y: /top/.test(at) ? "start" : /bottom/.test(at) ? "end" : "center",
});

const css = (value: number | string | undefined) =>
  typeof value === "number" ? `${value}px` : value;

/**
 * The styles that put a part in its place. Right to left the sides change over, as everything in a
 * card does; a picture does not turn, nor do places on it (`turns`: false).
 */
export function placeStyle(place: unknown, turns = true): Record<string, string> {
  const { at, x = 0, y = 0, width, height } = placeOf(place);
  const edges = edgesOf(at);
  const [start, end] = turns ? ["InlineStart", "InlineEnd"] : ["Left", "Right"];
  const [near, far] = turns ? ["insetInlineStart", "insetInlineEnd"] : ["left", "right"];
  const self = { start: turns ? "start" : "left", center: "center", end: turns ? "end" : "right" };
  const style: Record<string, string> = {
    justifySelf: self[edges.x as keyof typeof self],
    alignSelf: edges.y,
  };
  const offset = (edge: string, by: number | string, margin: string, inset: string) => {
    // A margin in percent would be of the width, whichever way it goes.
    if (by) style[edge === "center" || typeof by === "string" ? inset : margin] = css(by)!;
  };
  offset(edges.x, x, `margin${edges.x === "end" ? end : start}`, edges.x === "end" ? far! : near!);
  offset(
    edges.y,
    y,
    `margin${edges.y === "end" ? "Bottom" : "Top"}`,
    edges.y === "end" ? "bottom" : "top",
  );
  if (width !== undefined) style.width = css(width)!;
  // Of a share of the canvas's height, nothing is asked: it would be as tall as what is in the part.
  if (typeof height === "string") Object.assign(style, { height: "0", minHeight: height });
  else if (height !== undefined) style.height = css(height)!;
  // The whole width less where it starts, so that `100%` with an offset does not run out.
  if (edges.x !== "center" && x && !String(x).startsWith("-"))
    style.maxWidth = `calc(100% - ${css(x)})`;
  return style;
}

/** These fill the room they are given, and have no width of their own. */
const FILLING = new Set([
  ...["button", "slider", "row", "list", "graph", "forecast", "picture", "group", "tabs"],
  ...["heading", "canvas", "ha_card"],
]);
const fills = (part: { type?: unknown; parts?: unknown }): boolean =>
  FILLING.has(String(part.type)) ||
  (part.type === "stack" && Array.isArray(part.parts) && part.parts.some(fills));

/** The styles of a part in its place; one with no width of its own has all there is. */
export function standing(part: { type?: unknown; place?: unknown; parts?: unknown }, turns = true) {
  const style = placeStyle(part.place, turns);
  // A shape fills the size its place gives it; of one side alone, it keeps its proportions. The rest
  // it knows itself, as its own conditions change it (see shape.ts).
  if (part.type === "shape") {
    if (style.width) style["--tgs-shape-width"] = "100%";
    else if (style.height) style["--tgs-shape-free"] = "auto";
    if (style.height) style["--tgs-shape-height"] = "100%";
    if (turns) style["--tgs-shape-turns"] = "-1";
  }
  return fills(part) ? { width: "100%", ...style } : style;
}

/** Styles by their names in CSS, as `style.setProperty` takes them: `justify-self`. */
export const written = (style: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(style).map(([name, value]) => [
      name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      value,
    ]),
  );
