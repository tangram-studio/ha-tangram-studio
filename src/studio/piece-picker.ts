import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { define } from "../define";
import { resolvedAt } from "./builder";
import type { Path } from "./draft";
import {
  pieceAt,
  piecesIn,
  placeOf,
  shapedIn,
  shapingOf,
  type Piece,
  type Shaping,
} from "./pieces";
import { same } from "../schema/same";
import { ui } from "./ui";

/** Its name and those of what it stands in, the outermost first. */
const wayTo = ({ name, within }: Piece): string[] => [
  ...within.map((one) => one.name).reverse(),
  name,
];

/** A piece that was pressed, with what shapes it; `piece-picked` says so. */
export interface Picked {
  /** Its name, after those of what it stands in, the outermost first. */
  names: string[];
  /** Which it is of those with the same names. */
  nth: number;
  /** The part it belongs to, where what is drawn says which part each is. */
  part: Path | undefined;
  shaping: Shaping;
  /** Measured once more, as what it is drawn with is another. */
  again: boolean;
}

/** What stands over the rest of the page: an open menu, or a pop-up. */
const ON_TOP = ":popover-open, dialog:modal";
const onTop = ({ element, within }: Piece): boolean =>
  [element, ...within.map((one) => one.element)].some((one) => one.matches(ON_TOP));

/** What a press is made of: none of it reaches the card while its pieces are inspected. */
const PRESS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick"] as const;

/**
 * Around a preview: while it is inspected, a press on a piece of what it draws picks that piece, in
 * place of doing what the press would do, and the arrow keys go through the pieces.
 */
export class PiecePicker extends LitElement {
  static override properties = {
    label: {},
    inspecting: { type: Boolean },
    picking: { type: Boolean },
    pointed: { attribute: false },
    drawn: { attribute: false },
    pieces: { state: true },
    hovered: { state: true },
    lit: { state: true },
  };
  /** What the preview shows, for a screen reader. */
  declare label: string;
  declare inspecting: boolean;
  /** Whether the piece picked is one of these: the page has one at a time. */
  declare picking: boolean;
  /** The setting pointed at in the list: the pieces it shapes are marked. */
  declare pointed: string | undefined;
  /** What the preview is drawn with: another one, and what shapes a piece is measured again. */
  declare drawn: unknown;
  declare pieces: Piece[];
  declare hovered: Piece | undefined;
  declare lit: Piece[];
  private picked: Piece | undefined;
  private readonly resized = new ResizeObserver(() => {
    this.shapedBy = undefined;
    this.requestUpdate();
  });

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        position: relative;
      }
      .over {
        position: absolute;
        inset: 0;
        z-index: 3;
        border-radius: 8px;
        cursor: pointer;
      }
      .over:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 6px;
      }
      /* Above the preview and never in the way of a press. */
      .mark {
        position: absolute;
        z-index: 2;
        box-sizing: border-box;
        border-radius: 8px;
        pointer-events: none;
      }
      .mark.hovered {
        border: 1px dashed var(--primary-color);
      }
      .mark.picked {
        border: 2px solid var(--primary-color);
      }
      .mark.lit {
        animation: lit 0.15s;
        border: 1px solid var(--primary-color);
        background: color-mix(in srgb, var(--primary-color) 20%, transparent);
      }
      @keyframes lit {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .mark.lit {
          animation: none;
        }
      }
      .name {
        position: absolute;
        inset-block-end: 100%;
        inset-inline-start: -1px;
        margin-block-end: 4px;
        padding: 0 8px;
        border-radius: 8px;
        font-size: 12px;
        line-height: 16px;
        white-space: nowrap;
        color: var(--text-primary-color, #fff);
        background: var(--primary-color);
      }
    `,
  ];

  constructor() {
    super();
    this.label = "";
    this.inspecting = false;
    this.picking = false;
    this.pieces = [];
    this.lit = [];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.resized.observe(this);
    for (const type of PRESS) this.addEventListener(type, this.pressed, { capture: true });
    this.addEventListener("pointermove", this.moved, { capture: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resized.disconnect();
    for (const type of PRESS) this.removeEventListener(type, this.pressed, { capture: true });
    this.removeEventListener("pointermove", this.moved, { capture: true });
    this.ring(undefined);
  }

  private get preview(): HTMLElement | null {
    return this.querySelector("tgs-studio-preview");
  }

  /** The pieces as they are drawn now. */
  private look(): Piece[] {
    const { preview } = this;
    return preview ? piecesIn(preview) : [];
  }

  /** The piece at a place, of what stands on top where that is what is there. */
  private at(event: PointerEvent | MouseEvent): Piece | undefined {
    const over = event
      .composedPath()
      .find((one) => one instanceof HTMLElement && one.matches(ON_TOP));
    const top = this.pieces.find(({ element }) => element === over);
    return pieceAt(
      top
        ? this.pieces.filter((one) => one === top || one.within.includes(top))
        : this.pieces.filter((one) => !onTop(one)),
      event.clientX,
      event.clientY,
    );
  }

  private readonly moved = (event: PointerEvent): void => {
    if (!this.inspecting) return;
    if (!this.pieces.length) this.pieces = this.look();
    this.hovered = this.at(event);
  };

  private readonly pressed = (event: Event): void => {
    if (!this.inspecting) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.type !== "click") return;
    this.pieces = this.look();
    const piece = this.at(event as MouseEvent);
    if (piece) this.pick(piece);
  };

  private pick(piece: Piece | undefined, again = false): void {
    const { preview } = this;
    this.picked = piece;
    this.requestUpdate();
    if (!piece || !preview) return this.say(undefined);
    const pieces = this.look();
    const names = wayTo(piece);
    const alike = pieces.filter((one) => same(wayTo(one), names));
    this.say({
      names,
      nth: alike.findIndex(({ element }) => element === piece.element),
      part: resolvedAt(piece.element, preview),
      shaping: shapingOf(piece, pieces, preview),
      again,
    });
  }

  /** Picks a piece by its names, once it is drawn. */
  async find({ names, nth }: Pick<Picked, "names" | "nth">): Promise<void> {
    for (let frame = 0; frame < 120 && this.isConnected; frame++) {
      const alike = this.look().filter((one) => same(wayTo(one), names));
      const piece = alike[nth] ?? alike[0];
      if (piece) {
        this.scrollIntoView({ block: "nearest" });
        return this.pick(piece);
      }
      await new Promise(requestAnimationFrame);
    }
  }

  private say(detail: Picked | undefined): void {
    this.dispatchEvent(new CustomEvent("piece-picked", { detail }));
  }

  /** Picks what the piece picked stands in, so many steps out. */
  outwards(steps: number): void {
    this.pick(this.picked?.within[steps - 1]);
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("picking") && !this.picking) this.picked = undefined;
    if (changed.has("inspecting")) this.hovered = undefined;
    if (changed.has("inspecting") || changed.has("drawn")) this.shapedBy = undefined;
    if (changed.has("pointed") || changed.has("drawn")) this.lit = this.shapedNow();
  }

  get inSight(): boolean {
    const { top, bottom } = this.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  }

  /** Which pieces a setting shapes, measured once while the preview draws the same. */
  private shapedBy: ((name: string) => Piece[]) | undefined;
  /** The pieces in sight that the setting pointed at shapes. */
  private shapedNow(): Piece[] {
    const { pointed, preview } = this;
    if (!pointed || !preview || !this.inSight) return [];
    return (this.shapedBy ??= shapedIn(this.look(), preview))(pointed);
  }

  /** The menus that are open in it. */
  menus(): HTMLElement[] {
    return this.look().flatMap(({ element }) =>
      element.matches("[popover]:popover-open") ? [element] : [],
    );
  }

  private ringed: HTMLElement | undefined;
  /** A mark cannot stand over an open menu or a pop-up: a piece of one has a ring of its own. */
  private ring(piece: Piece | undefined): void {
    const element = piece && onTop(piece) ? piece.element : undefined;
    if (element === this.ringed) return;
    this.ringed?.style.removeProperty("outline");
    this.ringed = element;
    element?.style.setProperty("outline", "2px solid var(--primary-color)");
  }

  protected override updated(changed: PropertyValues): void {
    this.ring(this.hovered ?? (this.inspecting ? this.picked : undefined));
    if (!changed.has("drawn")) return;
    // Once what it is drawn with has been drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => this.again()));
  }

  /** What shapes the piece picked, as it now is. One that is gone, as a closed menu, keeps its list. */
  private again(): void {
    this.shapedBy = undefined;
    const { picked } = this;
    if (!picked || !this.isConnected) return;
    const pieces = this.look();
    const way = wayTo(picked).join();
    const same =
      pieces.find(({ element }) => element === picked.element) ??
      pieces.find((one) => wayTo(one).join() === way);
    if (same) this.pick(same, true);
  }

  private readonly key = (event: KeyboardEvent): void => {
    const { key } = event;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (this.picked) this.dispatchEvent(new CustomEvent("piece-entered"));
      return;
    }
    const at = this.pieces.findIndex(({ element }) => element === this.picked?.element);
    const last = this.pieces.length - 1;
    const to = {
      ArrowDown: Math.min(at + 1, last),
      ArrowUp: Math.max(at - 1, 0),
      Home: 0,
      End: last,
    }[key];
    if (to === undefined) return;
    event.preventDefault();
    this.pick(this.pieces[to]);
  };

  private mark(piece: Piece, kind: string, named = false) {
    if (!piece.element.isConnected || onTop(piece)) return nothing;
    const at = placeOf(piece);
    if (!at.width || !at.height) return nothing;
    const from = this.getBoundingClientRect();
    return html`<div
      class="mark ${kind}"
      style=${styleMap({
        left: `${at.left - from.left}px`,
        top: `${at.top - from.top}px`,
        width: `${at.width}px`,
        height: `${at.height}px`,
      })}
    >
      ${named ? html`<span class="name">${piece.name}</span>` : nothing}
    </div>`;
  }

  override render() {
    const { picked, hovered } = this;
    const at = this.pieces.findIndex(({ element }) => element === picked?.element);
    return html`<slot></slot> ${this.lit.map((piece) => this.mark(piece, "lit"))}
      ${picked && this.inspecting ? this.mark(picked, "picked", true) : nothing}
      ${hovered && hovered.element !== picked?.element ? this.mark(hovered, "hovered", true) : nothing}
      ${
        !this.inspecting
          ? nothing
          : html`<div
              class="over"
              role="listbox"
              tabindex="0"
              aria-label="Pieces of: ${this.label}"
              aria-activedescendant=${at < 0 ? nothing : `piece-${at}`}
              @focus=${() => (this.pieces = this.look())}
              @pointerenter=${() => (this.pieces = this.look())}
              @pointerleave=${() => (this.hovered = undefined)}
              @keydown=${this.key}
            >
              ${this.pieces.map(
                ({ name, within }, index) =>
                  html`<span
                    class="spoken"
                    role="option"
                    id="piece-${index}"
                    aria-selected=${index === at ? "true" : "false"}
                    >${[name, ...within.map((one) => one.name)].join(", in ")}</span
                  >`,
              )}
            </div>`
      }`;
  }
}
define("tgs-pieces", PiecePicker);
