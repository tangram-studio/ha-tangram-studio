// Reordering by drag (S8): one small pointer-events module for the editors and the Studio, mouse
// and touch alike. A list's element carries `dragList`; an item is dragged by its handle. Lists
// of the same kind under the same root take each other's items. The drop is reported to that root
// as one `tgs-drop` event, and the root changes what it edits in one step, so moving a part from
// one list to another is one change. The arrow buttons stay, for the keyboard and screen readers.

export type Path = (string | number)[];

export interface DragList {
  /** Where the list is, from what its root edits. */
  path: Path;
  /** Lists of the same kind take each other's items. */
  kind: string;
  /** Its only item is written at `path` itself, without a list around it. */
  single?: boolean;
}

export interface DropDetail {
  /** The item's path before. */
  from: Path;
  /** Where it goes, as a path in what the root edits once it has been taken out. */
  to: Path;
}

interface Listed extends Element {
  dragList?: DragList;
}
interface Root extends Element {
  dragRoot?: boolean;
}

const START = 4;
const EDGE = 48;

/** The element under a point, inside shadow roots. */
function deepAt(x: number, y: number): Element | null {
  let found = document.elementFromPoint(x, y);
  while (found?.shadowRoot) {
    const inner = found.shadowRoot.elementFromPoint(x, y);
    if (!inner || inner === found) break;
    found = inner;
  }
  return found;
}

/** Its parent, crossing out of a shadow root. */
const parentOf = (element: Element): Element | null =>
  element.parentElement ?? ((element.getRootNode() as ShadowRoot).host || null);

function closest<T extends Element>(from: Element | null, test: (e: Element) => boolean): T | null {
  for (let at = from; at; at = parentOf(at)) if (test(at)) return at as T;
  return null;
}

const listOf = (element: Element | null): Listed | null =>
  closest<Listed>(element, (e) => (e as Listed).dragList !== undefined);
const rootOf = (element: Element | null): Root | null =>
  closest<Root>(element, (e) => (e as Root).dragRoot === true);

/** The items of a list, in order: its children marked `data-drag-item`. */
const itemsOf = (list: Element): HTMLElement[] =>
  [...list.children].filter(
    (e): e is HTMLElement => e instanceof HTMLElement && "dragItem" in e.dataset,
  );

function scrollerOf(element: Element | null): Element | null {
  return closest(element, (e) => {
    const style = getComputedStyle(e);
    return /(auto|scroll)/.test(style.overflowY) && e.scrollHeight > e.clientHeight;
  });
}

/** Where an item goes in a list, before the item whose middle is below the point. */
export function indexAt(tops: readonly { top: number; height: number }[], y: number): number {
  const index = tops.findIndex(({ top, height }) => y < top + height / 2);
  return index < 0 ? tops.length : index;
}

/**
 * The path an item lands at once it has been taken out of `from`: in the same list, or in a list
 * further down the same one, the places after it move up by one.
 */
export function landing(from: Path, list: Path, index: number): Path {
  const to = [...list, index];
  const parent = from.slice(0, -1);
  const at = from.length - 1;
  const same = parent.every((part, i) => to[i] === part);
  if (same && to.length > at && typeof to[at] === "number" && to[at] > (from[at] as number)) {
    to[at] = (to[at] as number) - 1;
  }
  return to;
}

const isInside = (path: Path, of: Path): boolean =>
  path.length > of.length && of.every((part, i) => path[i] === part);

/** Moves the item at `from` to `to` (as `landing` gives it) in what a root edits. */
export function transfer<T>(root: T, from: Path, to: Path): T {
  const item = getIn(root, from);
  if (item === undefined) return root;
  // A band is of a picture; any other place is as good on a canvas.
  const same = JSON.stringify(from.slice(0, -1)) === JSON.stringify(to.slice(0, -1));
  const stands = same || (to.at(-2) === "elements" && !hasBand(item));
  return insertIn(removeIn(root, from), to, stands ? item : unplaced(item));
}

const hasBand = (item: unknown): boolean => JSON.stringify(item).includes('"place":"band"');

/** A part taken off a canvas or a picture has no place there any more, nor has the one it repeats. */
function unplaced(item: unknown): unknown {
  if (typeof item !== "object" || item === null || Array.isArray(item)) return item;
  const rest: Record<string, unknown> = { ...item };
  delete rest.place;
  return "$each" in rest || "$if" in rest || "$find" in rest
    ? {
        ...rest,
        render: Array.isArray(rest.render) ? rest.render.map(unplaced) : unplaced(rest.render),
      }
    : rest;
}

function getIn(value: unknown, path: Path): unknown {
  return path.reduce<unknown>(
    (at, key) =>
      at === null || typeof at !== "object"
        ? undefined
        : // One item written without a list is a list of one.
          typeof key === "number" && !Array.isArray(at)
          ? key === 0
            ? at
            : undefined
          : (at as Record<string | number, unknown>)[key],
    value,
  );
}

function update<T>(value: T, path: Path, change: (list: unknown[]) => unknown[]): T {
  // One item written without a list is a list of one.
  if (path.length === 0)
    return change(Array.isArray(value) ? value : value == null ? [] : [value]) as T;
  const [key, ...rest] = path as [string | number, ...Path];
  if (Array.isArray(value)) {
    const copy = value.slice();
    copy[Number(key)] = update(copy[Number(key)], rest, change);
    return copy as T;
  }
  const node = { ...(value as Record<string, unknown>) };
  node[key] = update(node[key], rest, change);
  return node as T;
}

const removeIn = <T>(root: T, path: Path): T =>
  update(root, path.slice(0, -1), (list) => list.filter((_, i) => i !== path.at(-1)));
const insertIn = <T>(root: T, path: Path, item: unknown): T =>
  update(root, path.slice(0, -1), (list) => {
    const copy = list.slice();
    copy.splice(Number(path.at(-1)), 0, item);
    return copy;
  });

/**
 * Starts a drag from an item's handle, on `pointerdown`. Nothing moves until the pointer has
 * moved a few pixels, so a click on the handle stays a click.
 */
export function startDrag(event: PointerEvent): void {
  if (event.button !== 0) return;
  const handle = event.currentTarget as HTMLElement;
  const item = closest<HTMLElement>(
    handle,
    (e) => e instanceof HTMLElement && "dragItem" in e.dataset,
  );
  const source = listOf(item);
  if (!item || !source?.dragList) return;
  const root = rootOf(source);
  const from = [...source.dragList.path, itemsOf(source).indexOf(item)];
  const { kind, single } = source.dragList;
  const own = single ? source.dragList.path : from;
  event.preventDefault();
  handle.setPointerCapture(event.pointerId);
  const x0 = event.clientX;
  const y0 = event.clientY;
  let x = x0;
  let y = y0;
  let started = false;
  let target: { list: Listed; to: Path } | undefined;
  const ghost = document.createElement("div");
  const line = document.createElement("div");
  let frame = 0;

  const begin = () => {
    started = true;
    Object.assign(ghost.style, {
      position: "fixed",
      inset: "auto",
      margin: "0",
      border: "0",
      pointerEvents: "none",
      padding: "6px 12px",
      borderRadius: "8px",
      background: "var(--card-background-color, #fff)",
      color: "var(--primary-text-color, #000)",
      boxShadow: "0 4px 16px rgb(0 0 0 / 30%)",
      font: "14px var(--ha-font-family-body, Roboto, sans-serif)",
      maxWidth: "260px",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    });
    ghost.textContent = (item.dataset.dragLabel ?? item.textContent ?? "")
      .trim()
      .replace(/\s+/g, " ");
    Object.assign(line.style, {
      position: "fixed",
      inset: "auto",
      margin: "0",
      border: "0",
      padding: "0",
      pointerEvents: "none",
      height: "3px",
      borderRadius: "2px",
      background: "var(--primary-color, #03a9f4)",
      display: "none",
    });
    document.body.append(ghost, line);
    // Over a list that is itself in the browser's top layer.
    for (const one of [ghost, line]) {
      one.popover = "manual";
      one.showPopover();
    }
    item.style.opacity = "0.4";
    document.documentElement.style.cursor = "grabbing";
    frame = requestAnimationFrame(scroll);
  };

  const place = () => {
    ghost.style.left = `${x + 12}px`;
    ghost.style.top = `${y + 8}px`;
    const list = listOf(deepAt(x, y));
    target = undefined;
    line.style.display = "none";
    if (!list?.dragList || list.dragList.kind !== kind || rootOf(list) !== root) return;
    // Not into itself.
    if (isInside(list.dragList.path, own) || pathEquals(list.dragList.path, own)) return;
    const items = itemsOf(list);
    const rects = items.map((one) => one.getBoundingClientRect());
    const index = indexAt(rects, y);
    target = { list, to: landing(from, list.dragList.path, index) };
    const box = list.getBoundingClientRect();
    const edge =
      index < rects.length
        ? rects[index]!.top
        : rects.length
          ? rects.at(-1)!.bottom
          : box.top + Math.min(box.height, 8);
    Object.assign(line.style, {
      display: "block",
      left: `${box.left}px`,
      width: `${box.width}px`,
      top: `${edge - 2}px`,
    });
  };

  // Near the top or bottom of what scrolls, it scrolls, so a long list can be crossed.
  const scroll = () => {
    const scroller = scrollerOf(deepAt(x, y)) ?? document.scrollingElement;
    if (scroller) {
      const box =
        scroller === document.scrollingElement
          ? { top: 0, bottom: innerHeight }
          : scroller.getBoundingClientRect();
      const by = y < box.top + EDGE ? -10 : y > box.bottom - EDGE ? 10 : 0;
      if (by) {
        scroller.scrollBy(0, by);
        place();
      }
    }
    frame = requestAnimationFrame(scroll);
  };

  const move = (next: PointerEvent) => {
    x = next.clientX;
    y = next.clientY;
    if (!started && Math.hypot(x - x0, y - y0) < START) return;
    if (!started) begin();
    place();
  };
  const end = (drop: boolean) => {
    handle.removeEventListener("pointermove", move);
    handle.removeEventListener("pointerup", release);
    handle.removeEventListener("pointercancel", cancel);
    removeEventListener("keydown", key, true);
    cancelAnimationFrame(frame);
    if (!started) return;
    ghost.remove();
    line.remove();
    item.style.opacity = "";
    document.documentElement.style.cursor = "";
    if (drop && target && !pathEquals(target.to, from)) {
      source.dispatchEvent(
        new CustomEvent<DropDetail>("tgs-drop", {
          bubbles: true,
          composed: true,
          detail: { from, to: target.to },
        }),
      );
    }
  };
  const release = () => end(true);
  const cancel = () => end(false);
  const key = (press: KeyboardEvent) => {
    if (press.key !== "Escape") return;
    press.stopPropagation();
    press.preventDefault();
    end(false);
  };
  handle.addEventListener("pointermove", move);
  handle.addEventListener("pointerup", release);
  handle.addEventListener("pointercancel", cancel);
  addEventListener("keydown", key, true);
}

const pathEquals = (a: Path, b: Path): boolean =>
  a.length === b.length && a.every((part, i) => part === b[i]);
