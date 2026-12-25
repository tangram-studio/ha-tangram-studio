// The visual builder (S11): while "Arrange" is on, the Studio's preview stops doing what its parts
// do when pressed. A press selects a card in the inspector, a double press a part inside it; a drag
// moves what a press there is for to another place
// that takes it; parts from the palette are dragged in the same way; and a card in a section gets a
// handle on its far edge that sets its width in the twelve columns. No free positioning: parts go
// into the lists that take them, as in the structure tree. The tree, its Add menus and the
// inspector's columns stay the way to do all of this from the keyboard.
import { landing } from "../editor/drag";
import {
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
} from "./builder-model";
import type { Sources } from "../tangram/resolve";
import { childrenOf, type Group, type Path, type TreeNode } from "./draft";

/** What is being dragged: a new part from the palette, or a part already there. */
export type Dragged =
  | { kind: "new"; type: string; tangram?: string; label: string }
  | {
      kind: "move";
      from: Path;
      type: string;
      tangram?: string;
      label: string;
      /** Repeats, conditions and slots stand for others, so they stay in the list they are in. */
      stays?: boolean;
    };

/** What the builder asks of the page it is on. */
export interface BuilderHost {
  tree(): TreeNode;
  render(): unknown;
  /** Which item of the draft's lists each one drawn was made from. */
  sources(): Sources;
  /** A part in a few words. */
  title(node: TreeNode): string;
  selected(): Path | undefined;
  select(path: Path): void;
  /** Whether a list takes what is dragged. */
  takes(group: Group, dragged: Dragged): boolean;
  put(dragged: Dragged, list: Path, index: number): void;
  resize(path: Path, columns: number): void;
}

const START = 4;
/** Two presses closer than this, in milliseconds, are a double press. */
const TWICE = 400;
const Z = "10000";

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
function resolvedAt(element: Element | null, stop: Element): Path | undefined {
  for (let at = element; at && at !== stop; at = parentOf(at)) {
    const config = (at as { config?: Record<string, unknown> }).config;
    if (typeof config?.[AT] === "string") return JSON.parse(config[AT]) as Path;
  }
  return undefined;
}

/** Every component drawn inside, by resolved path; the outermost element for each. */
function drawn(root: Element): Map<string, HTMLElement> {
  const found = new Map<string, HTMLElement>();
  const visit = (node: ParentNode) => {
    for (const element of node.children) {
      const config = (element as { config?: Record<string, unknown> }).config;
      const at = config?.[AT];
      if (typeof at === "string" && !found.has(at) && element instanceof HTMLElement) {
        found.set(at, element);
      }
      if (element.shadowRoot) visit(element.shadowRoot);
      visit(element);
    }
  };
  visit(root);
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

/** One box around them all. */
function around(boxes: DOMRect[]): DOMRect | undefined {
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

export class Builder {
  private readonly host: BuilderHost;
  private frame: HTMLElement | undefined;
  /** What is drawn of each part of the draft: one element, or one for each item of a `$each`. */
  private map = new Map<string, HTMLElement[]>();
  private loop = 0;
  private count = 0;
  private hover: Path | undefined;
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
  private readonly ghost = box({
    padding: "6px 12px",
    borderRadius: "8px",
    background: "var(--card-background-color, #fff)",
    color: "var(--primary-text-color, #000)",
    boxShadow: "0 4px 16px rgb(0 0 0 / 30%)",
    font: "14px var(--ha-font-family-body, Roboto, sans-serif)",
    whiteSpace: "nowrap",
  });
  private readonly marks: HTMLDivElement[] = [];
  /** While a drag goes on, it is shown and nothing else changes. */
  private dragging = false;

  constructor(host: BuilderHost) {
    this.host = host;
    this.handle.setAttribute("title", "Drag to set the width");
    this.handle.addEventListener("pointerdown", this.widen);
  }

  /** Turns the builder on over this preview frame, or off with undefined. */
  attach(frame: HTMLElement | undefined): void {
    if (frame === this.frame) return;
    if (this.frame) {
      for (const [name, handler] of this.events)
        this.frame.removeEventListener(name, handler, true);
      cancelAnimationFrame(this.loop);
    }
    this.frame = frame;
    if (!frame) {
      for (const element of [this.hoverBox, this.selectBox, this.handle, this.label, this.line]) {
        element.style.display = "none";
      }
      return;
    }
    for (const [name, handler] of this.events) frame.addEventListener(name, handler, true);
    this.loop = requestAnimationFrame(this.tick);
  }

  /** Takes its boxes away for good. */
  dispose(): void {
    this.attach(undefined);
    for (const element of [
      this.hoverBox,
      this.selectBox,
      this.handle,
      this.label,
      this.line,
      this.ghost,
      ...this.marks,
    ]) {
      element.remove();
    }
  }

  private get rtl(): boolean {
    return document.documentElement.dir === "rtl";
  }

  // Presses in the preview select instead of acting; keys that would press a part do nothing.
  private readonly events: [string, (event: Event) => void][] = [
    ["pointerdown", (event) => this.down(event as PointerEvent)],
    ["pointermove", (event) => this.moved(event as PointerEvent)],
    ["pointerleave", () => (this.hover = undefined)],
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
  ];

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

  /** The part a press at a point is for: a whole card, or, once inside one, a part of it. */
  private pressedAt(x: number, y: number, deeper = false): Path | undefined {
    const hit = this.partAt(x, y);
    return hit && pressed(this.host.tree(), hit, this.host.selected(), deeper);
  }

  /** The last press that selected: another at once, in the same place, goes in. */
  private last = { at: -Infinity, x: 0, y: 0 };

  /** A press selects the part it is for; a second one at once, what is inside that part. */
  private choose(event: PointerEvent, path: Path): void {
    const { timeStamp: at, clientX: x, clientY: y } = event;
    const twice =
      at - this.last.at < TWICE && Math.hypot(x - this.last.x, y - this.last.y) < 2 * START;
    this.last = { at: twice ? -Infinity : at, x, y };
    const chosen = (twice && this.pressedAt(x, y, true)) || path;
    this.copy.selected = this.copyAt(chosen, x, y);
    this.host.select(chosen);
  }

  private read(): void {
    this.map = new Map();
    if (!this.frame) return;
    const render = this.host.render();
    const sources = this.host.sources();
    for (const [at, element] of drawn(this.frame)) {
      const resolved = JSON.parse(at) as Path;
      const { path, whole } = partOf(render, resolved, sources);
      // What is inside a part that stands for others is no part of the draft.
      if (!whole) continue;
      // What a repeat or a condition draws is the part in it.
      for (let at = path; ; at = at.slice(0, -1)) {
        const key = JSON.stringify(at);
        this.map.set(key, [...(this.map.get(key) ?? []), element]);
        if (at.at(-1) !== "render") break;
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
  }

  /** The boxes around the part under the pointer and the selected one, and the width handle. */
  private show(): void {
    const selected = this.host.selected();
    // One box on a part: none for the pointer where a press would change nothing.
    const other = this.hover && JSON.stringify(this.hover) !== JSON.stringify(selected);
    place(
      this.hoverBox,
      other ? this.inView(this.rectOf(this.hover!, this.copy.hover)) : undefined,
    );
    this.outline();
    const element = selected && this.elementOf(selected);
    const card =
      selected && element && this.inGrid(selected) ? element.getBoundingClientRect() : undefined;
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
    if (findNode(tree, path)?.kind === "slot") return false;
    const parent = findNode(tree, path.slice(0, -2));
    return parent?.type === "section" || parent?.type === "popup";
  }

  private moved(event: PointerEvent): void {
    if (this.dragging) return;
    this.hover = this.pressedAt(event.clientX, event.clientY);
    this.copy.hover = this.copyAt(this.hover, event.clientX, event.clientY);
  }

  private down(event: PointerEvent): void {
    this.stop(event);
    if (event.button !== 0) return;
    const path = this.pressedAt(event.clientX, event.clientY);
    if (path === undefined) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const node = findNode(this.host.tree(), path);
    const up = (end: PointerEvent) => {
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      if (Math.hypot(end.clientX - x0, end.clientY - y0) < START) this.choose(end, path);
    };
    const move = (next: PointerEvent) => {
      if (Math.hypot(next.clientX - x0, next.clientY - y0) < START) return;
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      // Only a part in a list can be moved.
      if (!node || typeof path.at(-1) !== "number" || !this.movable(path)) return;
      const named = (node.node as { tangram?: unknown }).tangram;
      // One that a parameter sets can be any, so it stays in its own list.
      const known = node.kind === "tangram" && typeof named === "string";
      const tangram = known ? named : undefined;
      this.drag(next, {
        kind: "move",
        from: path,
        type: node.type,
        ...(tangram !== undefined && { tangram }),
        ...(node.kind !== "component" && !known && { stays: true }),
        label: this.host.title(node),
      });
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
  }

  private movable(path: Path): boolean {
    const list = path.slice(0, -1);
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
    if (dragged.kind === "move") {
      if (JSON.stringify(group.key) === JSON.stringify(dragged.from.slice(0, -1))) return true;
      if (dragged.stays) return false;
    }
    return this.host.takes(group, dragged);
  }

  /** Not into itself. */
  private inside(list: Path, dragged: Dragged): boolean {
    if (dragged.kind !== "move") return false;
    const { from } = dragged;
    return list.length >= from.length && from.every((part, i) => list[i] === part);
  }

  /** Starts a drag of a new part or one already there; drops it where the pointer is let go. */
  drag(event: PointerEvent, dragged: Dragged): void {
    this.dragging = true;
    this.read();
    this.hoverBox.style.display = "none";
    this.handle.style.display = "none";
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
    let target: { list: Path; index: number } | undefined;
    let at = { x: event.clientX, y: event.clientY };
    const follow = (x: number, y: number) => {
      at = { x, y };
      Object.assign(this.ghost.style, { display: "block", left: `${x + 12}px`, top: `${y + 8}px` });
      target = this.targetAt(x, y, lists);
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
      scroller.scrollTop += edgeStep(view, at.x, at.y);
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
      this.ghost.style.display = "none";
      this.line.style.display = "none";
      for (const mark of this.marks.splice(0)) mark.remove();
      document.documentElement.style.cursor = "";
      if (!drop || !target) return;
      if (dragged.kind === "move") {
        const to = landing(dragged.from, target.list, target.index);
        if (JSON.stringify(to) === JSON.stringify(dragged.from)) return;
      }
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
  ): { list: Path; index: number } | undefined {
    this.line.style.display = "none";
    const over = this.partAt(x, y) ?? this.besides(x, y);
    if (over === undefined) return undefined;
    const keys = new Set(lists.map((group) => JSON.stringify(group.key)));
    const group = listFor(this.host.tree(), over, (one) => keys.has(JSON.stringify(one.key)));
    if (!group) return undefined;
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
      this.label.textContent = `${columns} of 12`;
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
