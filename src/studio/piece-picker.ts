import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { define } from "../define";
import {
  pieceAt,
  piecesIn,
  placeOf,
  shapedBy,
  shapingOf,
  type Piece,
  type Shaping,
} from "./pieces";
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
  shaping: Shaping;
  /** Measured once more, as what it is drawn with is another. */
  again: boolean;
}

/**
 * Around a preview: a press on a piece of what it draws picks that piece, in place of doing what the
 * press would do. While it is tested, a press does both. The arrow keys go through the pieces.
 */
export class PiecePicker extends LitElement {
  static override properties = {
    label: {},
    testing: { type: Boolean },
    picking: { type: Boolean },
    pointed: { attribute: false },
    drawn: { attribute: false },
    pieces: { state: true },
    hovered: { state: true },
    lit: { state: true },
  };
  /** What the preview shows, for a screen reader. */
  declare label: string;
  declare testing: boolean;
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
  private readonly resized = new ResizeObserver(() => this.requestUpdate());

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
        border: 1px solid var(--primary-color);
        background: color-mix(in srgb, var(--primary-color) 20%, transparent);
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
    this.testing = false;
    this.picking = false;
    this.pieces = [];
    this.lit = [];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.resized.observe(this);
    this.addEventListener("pointerdown", this.pressed, { capture: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.resized.disconnect();
    this.removeEventListener("pointerdown", this.pressed, { capture: true });
  }

  private get preview(): HTMLElement | null {
    return this.querySelector("tgs-studio-preview");
  }

  /** The pieces as they are drawn now. */
  private look(): Piece[] {
    const { preview } = this;
    return preview ? piecesIn(preview) : [];
  }

  /** While it is tested: what is pressed is picked too, before the press does what it does. */
  private readonly pressed = (event: PointerEvent): void => {
    if (!this.testing) return;
    // A menu or a pop-up is over the rest: a press on it is not one on what is under it.
    const over = event
      .composedPath()
      .find((one) => one instanceof HTMLElement && one.matches("[popover], dialog, .panel"));
    const pieces = this.look();
    const top = pieces.find(({ element }) => element === over);
    this.pick(
      pieceAt(
        top ? pieces.filter((one) => one === top || one.within.includes(top)) : pieces,
        event.clientX,
        event.clientY,
      ),
    );
  };

  private pick(piece: Piece | undefined, again = false): void {
    const { preview } = this;
    this.picked = piece;
    this.requestUpdate();
    if (!piece || !preview) return this.say(undefined);
    this.say({
      names: wayTo(piece),
      shaping: shapingOf(piece, this.look(), preview),
      again,
    });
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
    if (changed.has("testing")) this.hovered = undefined;
    if (changed.has("pointed") || changed.has("drawn")) this.lit = this.shapedNow();
  }

  /** The pieces in sight that the setting pointed at shapes. */
  private shapedNow(): Piece[] {
    const { pointed, preview } = this;
    if (!pointed || !preview) return [];
    const { top, bottom } = this.getBoundingClientRect();
    if (bottom < 0 || top > window.innerHeight) return [];
    return shapedBy(pointed, this.look(), preview);
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has("drawn") || !this.picked) return;
    // Once what it is drawn with has been drawn.
    requestAnimationFrame(() => requestAnimationFrame(() => this.again()));
  }

  /** What shapes the piece picked, as it now is. One that is gone, as a closed menu, keeps its list. */
  private again(): void {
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
    if (key === "Escape" && this.picked) {
      event.preventDefault();
      return this.pick(undefined);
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
    if (!piece.element.isConnected) return nothing;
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
      ${picked && !this.testing ? this.mark(picked, "picked", true) : nothing}
      ${hovered && hovered.element !== picked?.element ? this.mark(hovered, "hovered", true) : nothing}
      ${
        this.testing
          ? nothing
          : html`<div
              class="over"
              role="listbox"
              tabindex="0"
              aria-label="Pieces of: ${this.label}"
              aria-activedescendant=${at < 0 ? nothing : `piece-${at}`}
              @focus=${() => (this.pieces = this.look())}
              @pointerenter=${() => (this.pieces = this.look())}
              @pointermove=${({ clientX, clientY }: PointerEvent) =>
                (this.hovered = pieceAt(this.pieces, clientX, clientY))}
              @pointerleave=${() => (this.hovered = undefined)}
              @click=${({ clientX, clientY }: PointerEvent) => {
                this.pieces = this.look();
                this.pick(pieceAt(this.pieces, clientX, clientY));
              }}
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
