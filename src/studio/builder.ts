// The visual builder (S11): while "Arrange" is on, the Studio's preview stops doing what its parts
// do when pressed. A press selects the part in the inspector; a drag moves it to another place
// that takes it; parts from the palette are dragged in the same way; and a card in a section gets a
// handle on its far edge that sets its width in the twelve columns. No free positioning: parts go
// into the lists that take them, as in the structure tree. The tree, its Add menus and the
// inspector's columns stay the way to do all of this from the keyboard.
import { landing } from "../editor/drag";
import {
  AT,
  columnsAt,
  draftPathOf,
  findNode,
  indexAmong,
  isPlain,
  listFor,
  stacked,
} from "./builder-model";
import type { Group, Path, TreeNode } from "./draft";

/** What is being dragged: a new part from the palette, or a part already there. */
export type Dragged =
  | { kind: "new"; type: string; tangram?: string; label: string }
  | { kind: "move"; from: Path; type: string; tangram?: string; label: string };

/** What the builder asks of the page it is on. */
export interface BuilderHost {
  tree(): TreeNode;
  render(): unknown;
  selected(): Path | undefined;
  select(path: Path): void;
  /** Whether a list takes what is dragged. */
  takes(group: Group, dragged: Dragged): boolean;
  put(dragged: Dragged, list: Path, index: number): void;
  resize(path: Path, columns: number): void;
}

const START = 4;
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

/** Every component drawn inside, by path; the outermost element for each. */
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
  private map = new Map<string, HTMLElement>();
  private loop = 0;
  private count = 0;
  private hover: Path | undefined;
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
    return resolved === undefined ? undefined : draftPathOf(this.host.render(), resolved);
  }

  private elementOf(path: Path): HTMLElement | undefined {
    return this.map.get(JSON.stringify(path));
  }

  private readonly tick = (): void => {
    if (this.frame) {
      if (this.count++ % 10 === 0 || !this.map.size) this.map = drawn(this.frame);
      if (!this.dragging) this.show();
      this.loop = requestAnimationFrame(this.tick);
    }
  };

  /** The boxes around the part under the pointer and the selected one, and the width handle. */
  private show(): void {
    place(
      this.hoverBox,
      this.hover ? this.elementOf(this.hover)?.getBoundingClientRect() : undefined,
    );
    const selected = this.host.selected();
    const element = selected ? this.elementOf(selected) : undefined;
    const rect = element?.getBoundingClientRect();
    place(this.selectBox, rect);
    const card = selected && element && rect && this.inGrid(selected) ? rect : undefined;
    if (!card) {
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

  /** Whether a part is a card in a section's twelve columns. */
  private inGrid(path: Path): boolean {
    if (typeof path.at(-1) !== "number" || path.at(-2) !== "cards") return false;
    const parent = findNode(this.host.tree(), path.slice(0, -2));
    return parent?.type === "section" || parent?.type === "popup";
  }

  private moved(event: PointerEvent): void {
    if (!this.dragging) this.hover = this.partAt(event.clientX, event.clientY);
  }

  private down(event: PointerEvent): void {
    this.stop(event);
    if (event.button !== 0) return;
    const path = this.partAt(event.clientX, event.clientY);
    if (path === undefined) return;
    const x0 = event.clientX;
    const y0 = event.clientY;
    const node = findNode(this.host.tree(), path);
    const up = (end: PointerEvent) => {
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      if (Math.hypot(end.clientX - x0, end.clientY - y0) < START) this.host.select(path);
    };
    const move = (next: PointerEvent) => {
      if (Math.hypot(next.clientX - x0, next.clientY - y0) < START) return;
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      // Only a part in a list can be moved, and only where the list is drawn as it is written.
      if (!node || typeof path.at(-1) !== "number" || !this.movable(path)) return;
      const tangram =
        node.kind === "tangram" ? String((node.node as { tangram?: unknown }).tangram) : undefined;
      this.drag(next, {
        kind: "move",
        from: path,
        type: node.type,
        ...(tangram !== undefined && { tangram }),
        label: this.labelOf(node),
      });
    };
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
  }

  private movable(path: Path): boolean {
    const list = path.slice(0, -1);
    const tree = this.host.tree();
    const visit = (node: TreeNode): boolean =>
      node.groups.some(
        (group) =>
          (JSON.stringify(group.key) === JSON.stringify(list) && isPlain(group)) ||
          group.items.some(visit),
      );
    return visit(tree);
  }

  private labelOf(node: TreeNode): string {
    return node.kind === "tangram"
      ? `Tangram ${String((node.node as { tangram?: unknown }).tangram)}`
      : node.type;
  }

  /** Every list that takes the part, drawn with a dashed line while it is dragged. */
  private candidates(dragged: Dragged): (Group & { items: TreeNode[] })[] {
    const found: (Group & { items: TreeNode[] })[] = [];
    const visit = (node: TreeNode) => {
      for (const group of node.groups) {
        if (isPlain(group) && this.host.takes(group, dragged) && !this.inside(group.key, dragged)) {
          found.push(group);
        }
        group.items.forEach(visit);
      }
    };
    visit(this.host.tree());
    return found;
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
    this.map = this.frame ? drawn(this.frame) : this.map;
    this.hoverBox.style.display = "none";
    this.handle.style.display = "none";
    this.ghost.textContent = dragged.label;
    const lists = this.candidates(dragged);
    for (const group of lists) {
      const mark = box({ border: "1px dashed var(--primary-color, #03a9f4)", borderRadius: "8px" });
      this.marks.push(mark);
      place(
        mark,
        this.elementOf(group.key.slice(0, -1))?.getBoundingClientRect() ?? this.listBox(group),
      );
    }
    document.documentElement.style.cursor = "grabbing";
    let target: { list: Path; index: number } | undefined;
    const follow = (x: number, y: number) => {
      Object.assign(this.ghost.style, { display: "block", left: `${x + 12}px`, top: `${y + 8}px` });
      target = this.targetAt(x, y, lists);
    };
    const move = (next: PointerEvent) => follow(next.clientX, next.clientY);
    const finish = (drop: boolean) => {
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

  /** The drawn boxes of a list's items, for those that are drawn. */
  private itemBoxes(group: Group & { items: TreeNode[] }): { index: number; rect: DOMRect }[] {
    return group.items.flatMap((_, index) => {
      const rect = this.elementOf([...group.key, index])?.getBoundingClientRect();
      return rect && (rect.width || rect.height) ? [{ index, rect }] : [];
    });
  }

  private listBox(group: Group & { items: TreeNode[] }): DOMRect | undefined {
    const boxes = this.itemBoxes(group).map(({ rect }) => rect);
    if (!boxes.length) return undefined;
    const left = Math.min(...boxes.map((b) => b.left));
    const top = Math.min(...boxes.map((b) => b.top));
    const right = Math.max(...boxes.map((b) => b.right));
    const bottom = Math.max(...boxes.map((b) => b.bottom));
    return new DOMRect(left, top, right - left, bottom - top);
  }

  /** The list and place under the pointer, with the line that shows it. */
  private targetAt(
    x: number,
    y: number,
    lists: (Group & { items: TreeNode[] })[],
  ): { list: Path; index: number } | undefined {
    this.line.style.display = "none";
    const over = this.partAt(x, y);
    if (over === undefined) return undefined;
    const keys = new Set(lists.map((group) => JSON.stringify(group.key)));
    const group = listFor(this.host.tree(), over, (one) => keys.has(JSON.stringify(one.key)));
    if (!group) return undefined;
    const drawnItems = this.itemBoxes(group);
    const passed = indexAmong(
      drawnItems.map(({ rect }) => rect),
      x,
      y,
      this.rtl,
    );
    // Back from the drawn items to the list's own places.
    const index = passed < drawnItems.length ? drawnItems[passed]!.index : group.items.length;
    this.drawLine(group, drawnItems, passed);
    return { list: group.key, index };
  }

  private drawLine(
    group: Group & { items: TreeNode[] },
    items: { index: number; rect: DOMRect }[],
    passed: number,
  ): void {
    const rects = items.map(({ rect }) => rect);
    if (!rects.length) {
      const around = this.elementOf(group.key.slice(0, -1))?.getBoundingClientRect();
      if (!around) return;
      Object.assign(this.line.style, {
        display: "block",
        left: `${around.left + 8}px`,
        top: `${around.bottom - 6}px`,
        width: `${around.width - 16}px`,
        height: "3px",
      });
      return;
    }
    const down = stacked(rects);
    const at = rects[Math.min(passed, rects.length - 1)]!;
    const after = passed >= rects.length;
    if (down) {
      Object.assign(this.line.style, {
        display: "block",
        left: `${at.left}px`,
        width: `${at.width}px`,
        top: `${(after ? at.bottom : at.top) - 2}px`,
        height: "3px",
      });
    } else {
      const edge = after === this.rtl ? at.left : at.right;
      Object.assign(this.line.style, {
        display: "block",
        left: `${(after ? edge : this.rtl ? at.right : at.left) - 2}px`,
        top: `${at.top}px`,
        width: "3px",
        height: `${at.height}px`,
      });
    }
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
