// The visual builder (S11): in the Studio's preview, presses build. A press selects a card, whose
// options are beside it, another press a part inside it, or a piece of it, as its title; a drag moves
// what a press there is for to another place that takes it; the plus on a part's edge adds one there;
// and a card in a section gets a handle on its far edge that sets its width in the twelve columns.
// Parts go into the lists that take them, as in the list of parts, which with the options of a part
// is the way to do all of this from the keyboard. Only on a canvas, or over a picture, does a part
// stand where it is let go. While the preview is tested it is off, and its
// parts do what they do on a dashboard.
import { landing } from "../editor/drag";
import { boxAt, placeAt, type Drag } from "../editor/place-model";
import { widthWords } from "../editor/size";
import type { Place } from "../schema/components";
import { isNode } from "../schema/check";
import {
  alone,
  AT,
  columnsAt,
  draftPathOf,
  edgeStep,
  findNode,
  indexAmong,
  lineAt,
  listFor,
  partOf,
  placeAmong,
  pressed,
  standing,
} from "./builder-model";
import type { Sources } from "../tangram/resolve";
import { pieceAt, piecesIn, placeOf, shapedBy, type Piece } from "./pieces";
import type { PartPiece } from "./piece-options";
import { inList } from "./grow";
import { childrenOf, isAround, placeIn, type Group, type Path, type TreeNode } from "./draft";

/** Where a drag would put a part: in a list, or in a place of its own on a canvas or a picture. */
interface Goal {
  list: Path;
  index: number;
  place?: Place;
}

/** The part being dragged. */
export interface Dragged {
  from: Path;
  type: string;
  tangram?: string;
  label: string;
  /** Slots stand for others, and what holds nothing for anything, so they stay in their list. */
  stays?: boolean;
  /** What a repeat or a condition holds: it goes where all of that does. */
  holds?: Dragged[];
}

/** A part already there, as what moves it takes it. */
export function asDragged(item: TreeNode, label: string): Dragged {
  const { node, kind, type, path } = item;
  if (kind === "each" || kind === "find" || kind === "if") {
    const holds = childrenOf(item).map((one) => asDragged(one, label));
    const stays = !holds.length || holds.some((one) => one.stays);
    return { from: path, type, label, holds, ...(stays && { stays }) };
  }
  const named = (node as { tangram?: unknown }).tangram;
  // One that a parameter sets can be any, so it stays in its own list.
  const known = kind === "tangram" && typeof named === "string";
  return {
    from: path,
    type,
    ...(known && { tangram: named }),
    ...(kind !== "component" && !known && { stays: true }),
    label,
  };
}

/** What the builder asks of the page it is on. */
export interface BuilderHost {
  tree(): TreeNode;
  render(): unknown;
  /** Which item of the draft's lists each one drawn was made from. */
  sources(): Sources;
  /** A part in a few words. */
  title(node: TreeNode): string;
  selected(): Path | undefined;
  /** The piece of it that is selected. */
  piece(): PartPiece | undefined;
  select(path: Path, piece?: PartPiece): void;
  /** Whether a list takes what is dragged. */
  takes(group: Group, dragged: Dragged): boolean;
  put(dragged: Dragged, list: Path, index: number): void;
  /** Puts a part where it stands on a canvas or a picture; first moves it there from elsewhere. */
  stand(dragged: Dragged, place: Place, list?: Path): void;
  resize(path: Path, columns: number): void;
  /** Whether anything here can be changed; a part can be selected all the same. */
  editable(): boolean;
  /** Whether another part can stand beside this one. */
  adds(path: Path): boolean;
  /** Asks for a part, and puts it before or after this one. */
  add(path: Path, after: boolean): void;
}

const START = 4;
const Z = "10000";
/** A finger held this long on a part takes it along; one that moves sooner scrolls. */
const HOLD = 350;
/** The plus on an edge, and how near its line the pointer keeps it. */
const PLUS = 24;
const NEAR = 16;
/** What a part from elsewhere is taken to be as large as on a canvas. */
const NEW = 40;

/** In what is drawn of a canvas or a picture, the box its parts stand in. */
function surfaceIn(root: ParentNode): HTMLElement | undefined {
  for (const element of root.children) {
    if (element instanceof HTMLElement && element.matches(".canvas, .over")) return element;
    const found = (element.shadowRoot && surfaceIn(element.shadowRoot)) ?? surfaceIn(element);
    if (found) return found;
  }
  return root instanceof HTMLElement && root.shadowRoot ? surfaceIn(root.shadowRoot) : undefined;
}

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

const parentOf = (element: Element): Element | null =>
  element.parentElement ?? ((element.getRootNode() as ShadowRoot).host || null);

/** The resolved path a drawn element stands for, from the nearest component around it. */
export function resolvedAt(element: Element | null, stop: Element): Path | undefined {
  for (let at = element; at && at !== stop; at = parentOf(at)) {
    const config = (at as { config?: Record<string, unknown> }).config;
    if (typeof config?.[AT] === "string") return JSON.parse(config[AT]) as Path;
  }
  return undefined;
}

/**
 * Every component drawn inside, with its resolved path; the outermost element of each, and one for
 * every time that a filter draws it.
 */
function drawn(root: Element): [string, HTMLElement][] {
  const found: [string, HTMLElement][] = [];
  const visit = (node: ParentNode, within: readonly string[]) => {
    for (const element of node.children) {
      const config = (element as { config?: Record<string, unknown> }).config;
      const at = config?.[AT];
      const fresh = typeof at === "string" && !within.includes(at);
      if (fresh && element instanceof HTMLElement) found.push([at, element]);
      const now = fresh ? [...within, at] : within;
      if (element.shadowRoot) visit(element.shadowRoot, now);
      visit(element, now);
    }
  };
  visit(root, []);
  return found;
}

function box(style: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const element = document.createElement("div");
  Object.assign(element.style, {
    position: "fixed",
    zIndex: Z,
    pointerEvents: "none",
    display: "none",
    boxSizing: "border-box",
    ...style,
  });
  document.body.append(element);
  return element;
}

/** The name over a box. */
function named(on: HTMLDivElement): HTMLSpanElement {
  const name = document.createElement("span");
  // Over the line of a plus.
  on.style.zIndex = `${Number(Z) + 1}`;
  Object.assign(name.style, {
    position: "absolute",
    insetBlockEnd: "100%",
    insetInlineStart: "-1px",
    marginBlockEnd: "4px",
    padding: "0 8px",
    borderRadius: "8px",
    font: "12px/16px var(--ha-font-family-body, Roboto, sans-serif)",
    whiteSpace: "nowrap",
    background: "var(--primary-color, #03a9f4)",
    color: "var(--text-primary-color, #fff)",
  });
  on.append(name);
  return name;
}

const asPartPiece = (piece: Piece, among: readonly Piece[]): PartPiece => ({
  name: piece.name,
  nth: among.filter(({ name }) => name === piece.name).indexOf(piece),
});

/** A line on a part's edge with a plus on it. */
interface Plus {
  line: HTMLDivElement;
  button: HTMLDivElement;
  /** The part it is beside, and on which side; undefined while it is not shown. */
  at?: { path: Path; after: boolean; line: DOMRect } | undefined;
}

/** One box around them all. */
function around(all: DOMRect[]): DOMRect | undefined {
  // What is hidden has no place, and must not stretch the box to the corner of the page.
  const boxes = all.filter((box) => box.width || box.height);
  if (!boxes.length) return undefined;
  const left = Math.min(...boxes.map((b) => b.left));
  const top = Math.min(...boxes.map((b) => b.top));
  const right = Math.max(...boxes.map((b) => b.right));
  const bottom = Math.max(...boxes.map((b) => b.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

function place(element: HTMLElement, rect: DOMRect | undefined): void {
  if (!rect || (!rect.width && !rect.height)) {
    element.style.display = "none";
    return;
  }
  Object.assign(element.style, {
    display: "block",
    left: `${rect.left}px`,
    top: `${rect.top}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
}

const sameRect = (a: DOMRect, b: DOMRect): boolean => a.left === b.left && a.top === b.top;

export class Builder {
  private readonly host: BuilderHost;
  private frame: HTMLElement | undefined;
  /** What is drawn of each part of the draft: one element, or one for each item of a `$each`. */
  private map = new Map<string, HTMLElement[]>();
  private loop = 0;
  private count = 0;
  private hover: Path | undefined;
  /** The piece under the pointer, in the part that is selected. */
  private over: Piece | undefined;
  /** Of a part drawn several times, by a repeat around it, the one under the pointer or pressed. */
  private copy = { hover: 0, selected: 0 };
  private readonly hoverBox = box({
    border: "1px dashed var(--primary-color, #03a9f4)",
    borderRadius: "6px",
  });
  private readonly selectBox = box({
    border: "2px solid var(--primary-color, #03a9f4)",
    borderRadius: "6px",
  });
  /** Around the piece that is selected, inside its part. */
  private readonly pieceBox = box({
    border: "2px solid var(--primary-color, #03a9f4)",
    borderRadius: "6px",
  });
  private readonly names = [this.hoverBox, this.pieceBox].map(named);
  private readonly handle = box({
    width: "12px",
    cursor: "ew-resize",
    pointerEvents: "auto",
    touchAction: "none",
    background: "var(--primary-color, #03a9f4)",
    borderRadius: "6px",
    opacity: "0.85",
  });
  private readonly label = box({
    padding: "2px 6px",
    borderRadius: "6px",
    font: "12px var(--ha-font-family-body, Roboto, sans-serif)",
    background: "var(--primary-color, #03a9f4)",
    color: "var(--text-primary-color, #fff)",
  });
  private readonly line = box({
    background: "var(--primary-color, #03a9f4)",
    borderRadius: "2px",
  });
  /** Where a dragged part will stand on a canvas. */
  private readonly spot = box({
    border: "2px solid var(--primary-color, #03a9f4)",
    borderRadius: "8px",
  });
  private readonly ghost = box({
    padding: "6px 12px",
    borderRadius: "8px",
    background: "var(--card-background-color, #fff)",
    color: "var(--primary-text-color, #000)",
    boxShadow: "0 4px 16px rgb(0 0 0 / 30%)",
    font: "14px var(--ha-font-family-body, Roboto, sans-serif)",
    whiteSpace: "nowrap",
  });
  /** One where the pointer is; with a finger, one on each side of the selected part. */
  private readonly pluses: Plus[] = [this.plus(), this.plus()];
  /** Whether the last press was a finger's, which has no hover to show a plus with. */
  private finger = false;
  private pointer: { x: number; y: number } | undefined;
  private readonly marks: HTMLDivElement[] = [];
  /** While a drag goes on, it is shown and nothing else changes. */
  private dragging = false;

  constructor(host: BuilderHost) {
    this.host = host;
    this.handle.setAttribute("title", "Drag to set the width");
    this.handle.addEventListener("pointerdown", this.widen);
  }

  /** A drawing that is dragged stays under the pointer, in place of gliding after it. */
  private readonly held = (): void => {
    this.frame?.style.setProperty("--tgs-glide", "0s");
    window.addEventListener("pointerup", this.letGo);
    window.addEventListener("pointercancel", this.letGo);
  };
  private readonly letGo = (): void => {
    this.frame?.style.removeProperty("--tgs-glide");
    window.removeEventListener("pointerup", this.letGo);
    window.removeEventListener("pointercancel", this.letGo);
  };

  /** Turns the builder on over this preview frame, or off with undefined. */
  attach(frame: HTMLElement | undefined): void {
    if (frame === this.frame) return;
    if (this.frame) {
      for (const [name, handler] of this.events)
        this.frame.removeEventListener(name, handler, true);
      cancelAnimationFrame(this.loop);
      this.frame.style.removeProperty("--tgs-shape-press");
      this.frame.removeEventListener("pointerdown", this.held, true);
      this.letGo();
    }
    this.frame = frame;
    if (!frame) {
      for (const element of [
        this.hoverBox,
        this.selectBox,
        this.pieceBox,
        this.handle,
        this.label,
        this.line,
        this.spot,
      ]) {
        element.style.display = "none";
      }
      this.pluses.forEach((one) => this.showPlus(one, undefined));
      this.pointer = this.hover = this.over = undefined;
      return;
    }
    // A shape, which lets a press through on a dashboard, is picked by one here.
    frame.style.setProperty("--tgs-shape-press", "auto");
    frame.addEventListener("pointerdown", this.held, true);
    for (const [name, handler] of this.events)
      frame.addEventListener(name, handler, { capture: true, passive: false });
    this.loop = requestAnimationFrame(this.tick);
  }

  /** Takes its boxes away for good. */
  dispose(): void {
    this.attach(undefined);
    for (const element of [
      this.hoverBox,
      this.selectBox,
      this.pieceBox,
      this.handle,
      this.label,
      this.line,
      this.spot,
      this.ghost,
      ...this.marks,
      ...this.pluses.flatMap(({ line, button }) => [line, button]),
    ]) {
      element.remove();
    }
  }

  private get rtl(): boolean {
    return document.documentElement.dir === "rtl";
  }

  // Presses in the preview select instead of acting; keys that would press a part do nothing.
  private readonly events = (
    [
      ["pointerdown", (event) => this.down(event as PointerEvent)],
      ["pointermove", (event) => this.moved(event as PointerEvent)],
      [
        "pointerleave",
        (event) => {
          // Onto the plus it shows is not away.
          const to = (event as PointerEvent).relatedTarget;
          if (this.pluses.some(({ button }) => button === to)) return;
          this.hover = this.pointer = this.over = undefined;
        },
      ],
      // A finger that has taken a part along does not scroll.
      ["touchmove", (event) => this.dragging && event.cancelable && event.preventDefault()],
      ["click", (event) => this.stop(event)],
      ["dblclick", (event) => this.stop(event)],
      ["contextmenu", (event) => this.stop(event)],
      ["pointerup", (event) => this.stop(event)],
      [
        "keydown",
        (event) => {
          const { key } = event as KeyboardEvent;
          if (key === "Enter" || key === " ") this.stop(event);
        },
      ],
    ] as [string, (event: Event) => void][]
  ).map(([name, handler]): [string, (event: Event) => void] => [
    name,
    // What the preview says under the card is no part of it: its links work as links.
    (event) => {
      if (
        !event.composedPath().some((at) => at instanceof HTMLUListElement && at.matches(".errors"))
      )
        handler(event);
    },
  ]);

  private stop(event: Event): void {
    event.stopPropagation();
    event.preventDefault();
  }

  /** The part of the draft at a point in the preview. */
  private partAt(x: number, y: number): Path | undefined {
    const frame = this.frame;
    if (!frame) return undefined;
    const resolved = resolvedAt(deepAt(x, y), frame);
    return resolved === undefined
      ? undefined
      : draftPathOf(this.host.render(), resolved, this.host.sources());
  }

  /** The part a press at a point is for: a whole card, or, once that is selected, a part of it. */
  private pressedAt(x: number, y: number): Path | undefined {
    const hit = this.partAt(x, y);
    return hit && pressed(this.host.tree(), hit, this.host.selected());
  }

  /** A press selects the part it is for; on the one selected, the piece of it that is there. */
  private choose(event: PointerEvent, path: Path): void {
    const { clientX: x, clientY: y } = event;
    this.copy.selected = this.copyAt(path, x, y);
    const pieces = this.isSelected(path) ? this.piecesOf(path) : [];
    const piece = pieceAt(pieces, x, y);
    this.host.select(path, piece && asPartPiece(piece, pieces));
  }

  /** Whether a part is in the selected one, where that is not all there is. */
  private isInSelected(path: Path): boolean {
    const selected = this.host.selected();
    return Boolean(selected?.length) && selected!.every((key, i) => path[i] === key);
  }

  private isSelected(path: Path | undefined): boolean {
    return path !== undefined && JSON.stringify(path) === JSON.stringify(this.host.selected());
  }

  /** The pieces of the selected part itself, not of the parts in it; read again with the parts. */
  private pieces: { of: string; found: Piece[] } | undefined;
  private piecesOf(path: Path): Piece[] {
    const of = `${JSON.stringify(path)} ${this.copy.selected}`;
    if (this.pieces?.of !== of) this.pieces = { of, found: this.lookIn(path) };
    return this.pieces.found;
  }

  private lookIn(path: Path): Piece[] {
    const { frame } = this;
    const element = this.elementOf(path);
    if (!frame || !element) return [];
    const [render, sources] = [this.host.render(), this.host.sources()];
    const own = piecesIn(element).filter((piece) => {
      const at = resolvedAt(piece.element, frame);
      const part = at && partOf(render, at, sources);
      return part?.whole && JSON.stringify(part.path) === JSON.stringify(path);
    });
    // One that all others are in is the part itself.
    const [first, ...rest] = own;
    return first && rest.every(({ within }) => within.includes(first)) ? rest : own;
  }

  /** What the pieces of the selected part are, for the list beside the options. */
  partPieces(): PartPiece[] {
    const path = this.host.selected();
    if (!path) return [];
    this.read();
    const pieces = this.piecesOf(path);
    return pieces.map((piece) => asPartPiece(piece, pieces));
  }

  private pieceOf({ name, nth }: PartPiece, path: Path): Piece | undefined {
    return this.piecesOf(path).filter((one) => one.name === name)[nth];
  }

  /** The settings that shape the piece selected, or undefined while it is not drawn. */
  shaping(): string[] | undefined {
    const path = this.host.selected();
    const chosen = this.host.piece();
    const on = path && this.elementOf(path);
    if (!path || !chosen || !on) return undefined;
    this.pieces = undefined;
    const piece = this.pieceOf(chosen, path);
    return piece && shapedBy(piece, piecesIn(on), on);
  }

  private read(): void {
    this.map = new Map();
    this.pieces = undefined;
    if (!this.frame) return;
    const render = this.host.render();
    const sources = this.host.sources();
    for (const [at, element] of drawn(this.frame)) {
      const resolved = JSON.parse(at) as Path;
      const { path, whole } = partOf(render, resolved, sources);
      // What is inside a part that stands for others is no part of the draft.
      if (!whole) continue;
      // What a repeat or a condition draws is all that is in it.
      for (let at = path; ;) {
        const key = JSON.stringify(at);
        this.map.set(key, [...(this.map.get(key) ?? []), element]);
        if (["render", "heading"].includes(String(at.at(-1)))) at = at.slice(0, -1);
        else if (at.at(-2) === "render") at = at.slice(0, -2);
        else break;
      }
    }
  }

  private elementsOf(path: Path): HTMLElement[] {
    return this.map.get(JSON.stringify(path)) ?? [];
  }

  private rectsOf(path: Path): DOMRect[] {
    return this.elementsOf(path).map((element) => element.getBoundingClientRect());
  }

  /** The box around all that is drawn of a part; inside a repeat, around one time of it. */
  private rectOf(path: Path, copy?: number): DOMRect | undefined {
    const rects = this.rectsOf(path);
    const one = copy !== undefined && path.includes("render");
    return one ? (rects[copy] ?? rects[0]) : around(rects);
  }

  /** Which time a part is drawn is at a point; the first when none is. */
  private copyAt(path: Path | undefined, x: number, y: number): number {
    const at = (rect: DOMRect) =>
      x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    return path ? Math.max(0, this.rectsOf(path).findIndex(at)) : 0;
  }

  private readonly tick = (): void => {
    if (this.frame) {
      if (this.count++ % 10 === 0 || !this.map.size) this.read();
      if (!this.dragging) this.show();
      this.loop = requestAnimationFrame(this.tick);
    }
  };

  /** What of a box is in view: the preview may be longer than the room it scrolls in. */
  private inView(rect: DOMRect | undefined): DOMRect | undefined {
    const view = this.scroller?.getBoundingClientRect();
    if (!rect || !view) return rect;
    const top = Math.max(rect.top, view.top);
    const bottom = Math.min(rect.bottom, view.bottom);
    return bottom > top ? new DOMRect(rect.left, top, rect.width, bottom - top) : undefined;
  }

  /** What the preview scrolls in. */
  private get scroller(): HTMLElement | undefined {
    for (let at: Node | null = this.frame ?? null; at;) {
      if (
        at instanceof HTMLElement &&
        at.scrollHeight > at.clientHeight &&
        /auto|scroll/.test(getComputedStyle(at).overflowY)
      )
        return at;
      at = at.parentNode instanceof ShadowRoot ? at.parentNode.host : at.parentNode;
    }
    return undefined;
  }

  /** The box around the selected part, where it is now. */
  private outline(): void {
    const selected = this.host.selected();
    place(this.selectBox, selected && this.inView(this.rectOf(selected, this.copy.selected)));
    const chosen = this.host.piece();
    const piece = chosen && selected && this.pieceOf(chosen, selected);
    // The piece has the thicker line, and its part stays marked.
    this.selectBox.style.border = `${piece ? 1 : 2}px solid var(--primary-color, #03a9f4)`;
    this.names[1]!.textContent = piece?.name ?? "";
    place(this.pieceBox, piece && this.inView(placeOf(piece)));
  }

  /** The boxes around the part under the pointer and the selected one, and the width handle. */
  private show(): void {
    const selected = this.host.selected();
    // One box on a part: none for the pointer where a press would change nothing.
    const other = this.hover && !this.isSelected(this.hover);
    const { over } = this;
    const node = other ? findNode(this.host.tree(), this.hover!) : undefined;
    this.names[0]!.textContent = node ? this.host.title(node) : (over?.name ?? "");
    place(
      this.hoverBox,
      this.inView(
        other
          ? this.rectOf(this.hover!, this.copy.hover)
          : over?.element.isConnected
            ? placeOf(over)
            : undefined,
      ),
    );
    this.outline();
    this.placePluses();
    const element = selected && this.elementOf(selected);
    const card =
      selected && element && this.host.editable() && this.inGrid(selected)
        ? element.getBoundingClientRect()
        : undefined;
    const view = this.scroller?.getBoundingClientRect();
    const middle = card && card.top + card.height / 2;
    if (!card || (view && (middle! < view.top || middle! > view.bottom))) {
      this.handle.style.display = "none";
      return;
    }
    Object.assign(this.handle.style, {
      display: "block",
      left: `${(this.rtl ? card.left : card.right) - 6}px`,
      top: `${card.top + card.height / 2 - 16}px`,
      height: "32px",
    });
  }

  /** A line with a plus on it. It is for a pointer: the menu of a part's options adds from the keys. */
  private plus(): Plus {
    const line = box({ background: "var(--primary-color, #03a9f4)", borderRadius: "2px" });
    const button = box({
      width: `${PLUS}px`,
      height: `${PLUS}px`,
      borderRadius: "50%",
      cursor: "pointer",
      pointerEvents: "auto",
      touchAction: "manipulation",
      textAlign: "center",
      font: "20px/24px var(--ha-font-family-body, Roboto, sans-serif)",
      background: "var(--primary-color, #03a9f4)",
      color: "var(--text-primary-color, #fff)",
    });
    button.className = "tgs-builder-plus";
    button.textContent = "+";
    button.setAttribute("aria-hidden", "true");
    const plus: Plus = { line, button };
    button.addEventListener("pointerdown", (event) => this.stop(event));
    button.addEventListener("click", (event) => {
      this.stop(event);
      const { at } = plus;
      this.hover = this.pointer = undefined;
      if (at) this.host.add(at.path, at.after);
    });
    return plus;
  }

  /** Where a plus on one side of a part goes: the line on that edge. */
  private edgeOf(path: Path, after: boolean): { line: DOMRect; across: boolean } | undefined {
    const rects = this.rectsOf(path).filter(({ width, height }) => width && height);
    const rect = after ? rects.at(-1) : rects[0];
    if (!rect) return undefined;
    // Beside one it shares its line with, over or under one that has a line of its own.
    const tree = this.host.tree();
    const node = findNode(tree, path);
    const own = node && inList(this.host.render(), path);
    const siblings = own?.length
      ? this.siblings(own).flatMap((one) => this.rectsOf(one).filter(({ width }) => width))
      : [];
    const across = alone([rect, ...siblings.filter((one) => !sameRect(one, rect))], rect);
    // In the middle of the gap between two cards.
    if (across)
      return {
        across,
        line: new DOMRect(rect.left, after ? rect.bottom + 3 : rect.top - 5, rect.width, 2),
      };
    const far = after !== this.rtl;
    return {
      across,
      line: new DOMRect(far ? rect.right + 3 : rect.left - 5, rect.top, 2, rect.height),
    };
  }

  /** The parts of the list that one is in. */
  private siblings(path: Path): Path[] {
    const list = JSON.stringify(placeIn(path).list);
    const found: Path[] = [];
    const visit = (node: TreeNode): void => {
      for (const group of node.groups)
        if (JSON.stringify(group.key) === list)
          for (const item of group.items) {
            let at = item;
            while (at.inner) at = at.inner;
            found.push(at.path);
          }
      childrenOf(node).forEach(visit);
    };
    visit(this.host.tree());
    return found;
  }

  private showPlus(plus: Plus, at: { path: Path; after: boolean } | undefined): void {
    const edge = at && this.edgeOf(at.path, at.after);
    const line = edge && this.inView(edge.line);
    if (!at || !line) {
      plus.at = undefined;
      plus.line.style.display = plus.button.style.display = "none";
      return;
    }
    plus.at = { ...at, line };
    place(plus.line, line);
    // At the top of an upright line: its middle is the width handle's.
    const x = edge.across ? line.left + line.width / 2 : line.left + 1;
    const y = edge.across ? line.top + 1 : line.top;
    plus.button.title = edge.across
      ? at.after
        ? "Add below"
        : "Add above"
      : at.after
        ? "Add after"
        : "Add before";
    place(plus.button, new DOMRect(x - PLUS / 2, y - PLUS / 2, PLUS, PLUS));
  }

  /** On the nearer edge of the part under the pointer; for a finger, around the selected part. */
  private placePluses(): void {
    const [first, second] = this.pluses as [Plus, Plus];
    const none = !this.host.editable();
    if (this.finger) {
      const path = this.host.selected();
      const beside = path && this.beside(path);
      const on =
        !none && beside && placeIn(beside).list.at(-1) !== "elements" && this.host.adds(beside)
          ? beside
          : undefined;
      this.showPlus(first, on && { path: on, after: false });
      this.showPlus(second, on && { path: on, after: true });
      return;
    }
    this.showPlus(second, undefined);
    const { pointer, hover } = this;
    // On a canvas nothing is beside anything: a part is added from its list, and put in its place.
    if (none || !pointer || (hover && placeIn(hover).list.at(-1) === "elements"))
      return this.showPlus(first, undefined);
    const { x, y } = pointer;
    // Between two cards the pointer is on neither, and what it was near stays.
    const now = first.at;
    if (now) {
      const { left, right, top, bottom } = now.line;
      const near = x >= left - NEAR && x <= right + NEAR && y >= top - NEAR && y <= bottom + NEAR;
      if (near && this.host.adds(now.path)) return this.showPlus(first, now);
    }
    const beside = hover && this.beside(hover);
    if (!hover || !beside || !this.host.adds(beside)) return this.showPlus(first, undefined);
    const rects = this.rectsOf(hover);
    const rect = rects[this.copyAt(hover, x, y)] ?? rects[0];
    const across = this.edgeOf(beside, true)?.across;
    if (!rect || across === undefined) return this.showPlus(first, undefined);
    const after = across
      ? y > rect.top + rect.height / 2
      : x > rect.left + rect.width / 2 !== this.rtl;
    this.showPlus(first, { path: beside, after });
  }

  /** What is drawn many times is one on the card: what is added there goes beside the repeat. */
  private beside(path: Path): Path {
    const own = standing(this.host.render(), path);
    return own.length ? own : path;
  }

  /** How wide a part is drawn. */
  widthOf(path: Path): number | undefined {
    return this.elementOf(path)?.getBoundingClientRect().width;
  }

  /** What is drawn of a part, the time of it that was pressed. */
  private elementOf(path: Path): HTMLElement | undefined {
    const elements = this.elementsOf(path);
    return elements[this.copy.selected] ?? elements[0];
  }

  /** Whether a part is a card in a section's twelve columns. */
  private inGrid(part: Path): boolean {
    const path = part.at(-1) === "render" ? part.slice(0, -1) : part;
    if (typeof path.at(-1) !== "number" || path.at(-2) !== "cards") return false;
    const tree = this.host.tree();
    const item = findNode(tree, path);
    if (item?.kind === "slot") return false;
    // Several parts of a repeat or a condition have widths of their own.
    if (isAround(item?.node) && Array.isArray(item?.node.render)) return false;
    const parent = findNode(tree, path.slice(0, -2));
    return parent?.type === "section" || parent?.type === "popup";
  }

  private moved(event: PointerEvent): void {
    if (this.dragging) return;
    this.finger = event.pointerType === "touch";
    this.pointer = { x: event.clientX, y: event.clientY };
    this.hover = this.pressedAt(event.clientX, event.clientY);
    this.copy.hover = this.copyAt(this.hover, event.clientX, event.clientY);
    this.over =
      this.hover && this.isSelected(this.hover) && !this.finger
        ? pieceAt(this.piecesOf(this.hover), event.clientX, event.clientY)
        : undefined;
  }

  private down(event: PointerEvent): void {
    const finger = event.pointerType === "touch";
    // A finger's press may be the start of a scroll, which goes on as anywhere.
    if (finger) event.stopPropagation();
    else this.stop(event);
    this.finger = finger;
    if (event.button !== 0) return;
    const path = this.pressedAt(event.clientX, event.clientY);
    if (path === undefined) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    // A press goes into the part that is selected, and a drag takes that part along.
    const taken = this.isInSelected(path) ? this.host.selected()! : path;
    const node = findNode(this.host.tree(), taken);
    const done = () => {
      clearTimeout(held);
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      removeEventListener("pointercancel", done, true);
    };
    const up = (end: PointerEvent) => {
      done();
      if (Math.hypot(end.clientX - x0, end.clientY - y0) < START) this.choose(end, path);
    };
    // Only a part in a list can be moved: with one that is repeated, the repeat.
    const own = standing(this.host.render(), taken);
    const take = (from: PointerEvent) => {
      const whole = node && findNode(this.host.tree(), own);
      if (!whole || !own.length || !this.host.editable() || !this.movable(own)) return;
      done();
      this.drag(from, asDragged(whole, this.host.title(node)), { x: x0, y: y0 });
    };
    const move = (next: PointerEvent) => {
      if (Math.hypot(next.clientX - x0, next.clientY - y0) < START) return;
      if (finger) return done();
      take(next);
      done();
    };
    const held = finger ? setTimeout(() => take(event), HOLD) : undefined;
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", done, true);
  }

  private movable(path: Path): boolean {
    const { list } = placeIn(path);
    const tree = this.host.tree();
    const visit = (node: TreeNode): boolean =>
      node.groups.some((group) => JSON.stringify(group.key) === JSON.stringify(list)) ||
      childrenOf(node).some(visit);
    return visit(tree);
  }

  /** Every list that takes the part, drawn with a dashed line while it is dragged. */
  private candidates(dragged: Dragged): (Group & { items: TreeNode[] })[] {
    const found: (Group & { items: TreeNode[] })[] = [];
    const visit = (node: TreeNode) => {
      for (const group of node.groups) {
        if (this.takes(group, dragged) && !this.inside(group.key, dragged)) found.push(group);
      }
      childrenOf(node).forEach(visit);
    };
    visit(this.host.tree());
    return found;
  }

  /** A part may always go elsewhere in its own list. */
  private takes(group: Group, dragged: Dragged): boolean {
    if (JSON.stringify(group.key) === JSON.stringify(placeIn(dragged.from).list)) return true;
    // On the card a repeat is one thing; its parts are moved in and out in the list of parts.
    if (dragged.stays || group.key.at(-1) === "render") return false;
    return this.host.takes(group, dragged);
  }

  /** Not into itself. */
  private inside(list: Path, dragged: Dragged): boolean {
    const { from } = dragged;
    return list.length >= from.length && from.every((part, i) => list[i] === part);
  }

  /** Starts a drag of a part; drops it where the pointer is let go. */
  private drag(event: PointerEvent, dragged: Dragged, from: { x: number; y: number }): void {
    this.dragging = true;
    this.read();
    this.hoverBox.style.display = this.pieceBox.style.display = "none";
    this.handle.style.display = "none";
    this.pluses.forEach((one) => this.showPlus(one, undefined));
    this.ghost.textContent = dragged.label;
    const lists = this.candidates(dragged);
    this.marks.push(
      ...lists.map(() =>
        box({ border: "1px dashed var(--primary-color, #03a9f4)", borderRadius: "8px" }),
      ),
    );
    const mark = () =>
      lists.forEach((group, i) =>
        place(
          this.marks[i]!,
          this.inView(this.rectOf(group.key.slice(0, -1)) ?? this.listBox(group)),
        ),
      );
    mark();
    document.documentElement.style.cursor = "grabbing";
    let target: Goal | undefined;
    const own = this.standing(dragged, from);
    let at = { x: event.clientX, y: event.clientY };
    const follow = (x: number, y: number) => {
      at = { x, y };
      Object.assign(this.ghost.style, { display: "block", left: `${x + 12}px`, top: `${y + 8}px` });
      const spot = own?.at(x, y);
      target = spot === "none" ? undefined : (spot ?? this.targetAt(x, y, lists));
      const along = own && target?.place && target.list === own.list;
      own?.show(along ? at : undefined);
      // The part itself goes along, so its name need not.
      if (along) this.ghost.style.display = "none";
    };
    const move = (next: PointerEvent) => follow(next.clientX, next.clientY);
    // Near the top or bottom of a preview longer than its room, it scrolls.
    const { scroller } = this;
    let scrolled = scroller?.scrollTop;
    let frame = 0;
    const scroll = () => {
      frame = requestAnimationFrame(scroll);
      if (!scroller) return;
      const view = scroller.getBoundingClientRect();
      const step = edgeStep(view, at.x, at.y);
      // No further than the preview goes: what is under it takes no part.
      const drawn = this.frame?.getBoundingClientRect();
      if (drawn && (step > 0 ? drawn.bottom <= view.bottom : drawn.top >= view.top)) return;
      scroller.scrollTop += step;
      if (scroller.scrollTop === scrolled) return;
      scrolled = scroller.scrollTop;
      mark();
      this.outline();
      follow(at.x, at.y);
    };
    frame = requestAnimationFrame(scroll);
    const finish = (drop: boolean) => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", release, true);
      removeEventListener("pointercancel", cancel, true);
      removeEventListener("keydown", key, true);
      this.dragging = false;
      own?.show(undefined);
      this.spot.style.display = "none";
      this.ghost.style.display = "none";
      this.line.style.display = "none";
      for (const mark of this.marks.splice(0)) mark.remove();
      document.documentElement.style.cursor = "";
      if (!drop || !target) return;
      const { list, index } = placeIn(dragged.from);
      const from = [...list, index];
      if (target.place)
        return JSON.stringify(list) === JSON.stringify(target.list)
          ? this.host.stand(dragged, target.place)
          : this.host.stand(dragged, target.place, target.list);
      const to = landing(from, target.list, target.index);
      if (JSON.stringify(to) === JSON.stringify(from)) return;
      this.host.put(dragged, target.list, target.index);
    };
    const release = (up: PointerEvent) => {
      this.stop(up);
      finish(true);
    };
    const cancel = () => finish(false);
    const key = (press: KeyboardEvent) => {
      if (press.key !== "Escape") return;
      this.stop(press);
      finish(false);
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", release, true);
    addEventListener("pointercancel", cancel, true);
    addEventListener("keydown", key, true);
    follow(event.clientX, event.clientY);
  }

  /** What the parts of a list stand on, each in a place of its own; undefined for any other list. */
  private surfaceOf(list: Path, x: number, y: number): HTMLElement | undefined {
    if (list.at(-1) !== "elements") return undefined;
    const holder = this.elementsOf(list.slice(0, -1));
    const inside = (element: HTMLElement) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      return x >= left && x <= right && y >= top && y <= bottom;
    };
    const found = holder.find(inside) ?? holder[0];
    return found && surfaceIn(found);
  }

  /** Where a box would be pinned, with an outline where that is. */
  private spotAt(surface: HTMLElement, part: DOMRect, percent?: Drag["percent"]): Place {
    const canvas = surface.getBoundingClientRect();
    // A picture does not turn around right to left, nor do the places on it.
    const over = surface.classList.contains("over");
    const rtl = !over && this.rtl;
    const pinned = placeAt(canvas, part, { rtl, percent: percent ?? { x: over, y: over } });
    const { left, top, width, height } = boxAt(canvas, part, pinned, rtl);
    place(this.spot, new DOMRect(left, top, width, height));
    return pinned;
  }

  /** A part of a canvas or a picture that is dragged: it goes along, and stands where it is let go. */
  private standing(dragged: Dragged, from: { x: number; y: number }) {
    const { list, index } = placeIn(dragged.from);
    const surface = this.surfaceOf(list, from.x, from.y);
    const path = [...list, index];
    const element =
      this.elementsOf(path)[this.copyAt(path, from.x, from.y)] ?? this.elementsOf(path)[0];
    let node = findNode(this.host.tree(), path);
    while (node?.inner) node = node.inner;
    const was = isNode(node?.node) ? node.node.place : undefined;
    if (!surface || !element) return undefined;
    const drawn = element.getBoundingClientRect();
    const now = isNode(was) ? was : {};
    const over = surface.classList.contains("over");
    // An offset keeps being the kind it was.
    const inPercent = (by: unknown) => (by === undefined ? over : typeof by === "string");
    const percent = { x: inPercent(now.x), y: inPercent(now.y) };
    return {
      list,
      at: (x: number, y: number): Goal | "none" | undefined => {
        const { left, right, top, bottom } = surface.getBoundingClientRect();
        this.line.style.display = "none";
        if (x < left || x > right || y < top || y > bottom) return undefined;
        // One in the band stays there until its options say otherwise.
        if (was === "band") return "none";
        const part = new DOMRect(
          drawn.left + x - from.x,
          drawn.top + y - from.y,
          drawn.width,
          drawn.height,
        );
        return { list, index, place: this.spotAt(surface, part, percent) };
      },
      show: (to: { x: number; y: number } | undefined) => {
        element.style.translate = to ? `${to.x - from.x}px ${to.y - from.y}px` : "";
      },
    };
  }

  /**
   * The drawn boxes of a list's items, for those that are drawn. A list inside a repeat is drawn
   * several times: `within` is the box of the one meant.
   */
  private itemBoxes(
    group: Group & { items: TreeNode[] },
    within?: DOMRect,
  ): { index: number; rect: DOMRect }[] {
    const inside = ({ left, right, top, bottom }: DOMRect): boolean => {
      const x = (left + right) / 2;
      const y = (top + bottom) / 2;
      return (
        !within || (x >= within.left && x <= within.right && y >= within.top && y <= within.bottom)
      );
    };
    return group.items.flatMap((_, index) =>
      this.rectsOf([...group.key, index])
        .map((rect) => ({ index, rect }))
        .filter(({ rect }) => (rect.width || rect.height) && inside(rect)),
    );
  }

  /** The box of what holds a list, the one at a point, where it is drawn several times. */
  private holderAt(group: Group, x: number, y: number): DOMRect | undefined {
    const holder = group.key.slice(0, -1);
    const rects = this.rectsOf(holder);
    return rects.length > 1 ? rects[this.copyAt(holder, x, y)] : undefined;
  }

  private listBox(group: Group & { items: TreeNode[] }): DOMRect | undefined {
    return around(this.itemBoxes(group).map(({ rect }) => rect));
  }

  /** Beside or below what is drawn, but still in the preview's room: the outermost part. */
  private besides(x: number, y: number): Path | undefined {
    const frame = this.frame?.getBoundingClientRect();
    const room = (this.scroller ?? this.frame?.parentElement)?.getBoundingClientRect();
    if (!frame || !room || y < frame.top) return undefined;
    return x >= room.left && x <= room.right && y <= room.bottom ? [] : undefined;
  }

  /** The list and place under the pointer, with the line that shows it. */
  private targetAt(
    x: number,
    y: number,
    lists: (Group & { items: TreeNode[] })[],
  ): Goal | undefined {
    this.line.style.display = "none";
    this.spot.style.display = "none";
    const over = this.partAt(x, y) ?? this.besides(x, y);
    if (over === undefined) return undefined;
    const keys = new Set(lists.map((group) => JSON.stringify(group.key)));
    const group = listFor(this.host.tree(), over, (one) => keys.has(JSON.stringify(one.key)));
    if (!group) return undefined;
    const surface = this.surfaceOf(group.key, x, y);
    if (surface) {
      // How large it will be there is not known yet: its middle goes where the pointer is.
      const part = new DOMRect(x - NEW / 2, y - NEW / 2, NEW, NEW);
      return { list: group.key, index: group.items.length, place: this.spotAt(surface, part) };
    }
    const drawnItems = this.itemBoxes(group, this.holderAt(group, x, y));
    const passed = indexAmong(
      drawnItems.map(({ rect }) => rect),
      x,
      y,
      this.rtl,
    );
    // Back from the drawn items to the list's own places.
    const { index, before } = placeAmong(drawnItems, passed, group.items.length);
    this.drawLine(group, drawnItems, before, x, y);
    return { list: group.key, index };
  }

  private drawLine(
    group: Group & { items: TreeNode[] },
    items: { index: number; rect: DOMRect }[],
    passed: number,
    x: number,
    y: number,
  ): void {
    const rects = items.map(({ rect }) => rect);
    if (!rects.length) {
      const holder = this.rectOf(group.key.slice(0, -1));
      if (!holder) return;
      Object.assign(this.line.style, {
        display: "block",
        left: `${holder.left + 8}px`,
        top: `${holder.bottom - 6}px`,
        width: `${holder.width - 16}px`,
        height: "3px",
      });
      return;
    }
    const { box, end, across } = lineAt(rects, passed, x, y);
    const at = rects[box]!;
    const side = end === this.rtl ? at.left : at.right;
    Object.assign(
      this.line.style,
      { display: "block" },
      across
        ? {
            left: `${at.left}px`,
            width: `${at.width}px`,
            top: `${(end ? at.bottom : at.top) - 2}px`,
            height: "3px",
          }
        : {
            left: `${(end ? side : this.rtl ? at.right : at.left) - 2}px`,
            top: `${at.top}px`,
            width: "3px",
            height: `${at.height}px`,
          },
    );
  }

  /** Dragging the handle on a card's far edge sets its width in the section's twelve columns. */
  private readonly widen = (event: PointerEvent): void => {
    this.stop(event);
    const path = this.host.selected();
    const element = path && this.elementOf(path);
    const grid = element?.parentElement;
    if (!path || !element || !grid) return;
    this.handle.setPointerCapture(event.pointerId);
    this.dragging = true;
    const start = element.getBoundingClientRect();
    const width = grid.getBoundingClientRect().width;
    let columns: number | undefined;
    const move = (next: PointerEvent) => {
      columns = columnsAt(this.rtl ? start.right : start.left, next.clientX, width, this.rtl);
      const shown = (width / 12) * columns;
      place(
        this.selectBox,
        new DOMRect(this.rtl ? start.right - shown : start.left, start.top, shown, start.height),
      );
      this.label.textContent = widthWords(columns);
      Object.assign(this.label.style, {
        display: "block",
        left: `${next.clientX + 10}px`,
        top: `${start.top - 24}px`,
        width: "auto",
        height: "auto",
      });
    };
    const up = () => {
      this.handle.removeEventListener("pointermove", move);
      this.handle.removeEventListener("pointerup", up);
      this.handle.removeEventListener("pointercancel", up);
      this.label.style.display = "none";
      this.dragging = false;
      if (columns !== undefined) this.host.resize(path, columns);
    };
    this.handle.addEventListener("pointermove", move);
    this.handle.addEventListener("pointerup", up);
    this.handle.addEventListener("pointercancel", up);
  };
}
