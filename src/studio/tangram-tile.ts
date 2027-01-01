import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { likely } from "../ha/likely";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import type { RegistryEntry, Tangrams } from "../tangram/resolve";
import { lacking, sampleInstance, unusable } from "./draft";
import { mocksOf, type Mocks } from "./mock";
import { pictured } from "./library";
import "./preview";
import { Fitter } from "./ui";
import { firstUse, type Root } from "./usage";

// How a tangram looks, on a tile to choose it by: the same wherever one is picked.

export interface Sample {
  instance: Node;
  mocks: Mocks;
  /** The required inputs nothing could fill. */
  missing: string[];
  /** Whether it is a variant: the thumbnail, or the first. */
  variant?: true;
}

/**
 * What a tangram is drawn with: the variant it names as its thumbnail; else what its first use gives it; with no use, or one that leaves out
 * something it needs or names an entity that is not here, its first variant, made-up states and
 * all; else values picked from this house.
 */
export function sampleOf(
  id: string,
  definition: Parameters<typeof sampleInstance>[0] & {
    thumbnail?: string | undefined;
    variants?: Record<string, unknown>;
  },
  { hass, tangrams, roots }: { hass: Hass; tangrams: Tangrams; roots?: Root[] | undefined },
): Sample {
  const use = firstUse(id, roots, tangrams);
  const instance = sampleInstance(
    definition,
    id,
    use?.params ?? {},
    likely(hass.states),
    use?.slots,
  );
  const { variant, named } = pictured(definition);
  if (!variant || (!named && use && !unusable(definition, use, hass.states)))
    return { instance, mocks: {}, missing: lacking(definition, instance) };
  return {
    instance: {
      ...instance,
      params: isNode(variant.params) ? variant.params : {},
      slots: isNode(variant.slots) ? variant.slots : {},
    },
    mocks: isNode(variant.states) ? mocksOf(variant.states, hass.states) : {},
    missing: [],
    variant: true,
  };
}

/** A tile: a drawing, a name whose button covers all of it, and a line of what it is. */
export const tileStyles = css`
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
    gap: 12px;
    margin-top: 8px;
  }
  /* As a theme's tile: its name's button covers it, so a press anywhere chooses it. */
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 8px;
    border-radius: 12px;
    border: 1px solid var(--divider-color);
  }
  .tile:hover {
    border-color: var(--primary-color);
  }
  .tile .name::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: 12px;
  }
  .tile .name:focus-visible {
    outline: none;
  }
  .tile:has(.name:focus-visible) {
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
  .drawn {
    position: relative;
    height: var(--stage, 112px);
    margin-bottom: 8px;
    border-radius: 8px;
    overflow: hidden;
    background: var(--primary-background-color);
    /* Its height is its own, so one out of sight is not laid out. */
    content-visibility: auto;
  }
  .drawn > p {
    margin: 0;
    padding: 12px;
  }
  /* At the stage's width, or at least that of a card on a dashboard; made smaller to fit, and centred. */
  .fit {
    position: absolute;
    top: 50%;
    left: 50%;
    width: max(100% - 24px, 240px);
    transform: translate(-50%, -50%) scale(var(--fit, 1));
  }
  .fit[cut] {
    top: 12px;
    transform: translate(-50%, 0) scale(var(--fit, 1));
    transform-origin: top;
  }
  .drawn:has(> .fit[cut]) {
    mask-image: linear-gradient(#000 75%, transparent);
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding-inline: 4px;
  }
  .tile .name,
  .tile .about {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tile .name {
    font-weight: 500;
    line-height: 20px;
  }
  .tile .about {
    padding-inline: 4px;
    font-size: 12px;
    line-height: 16px;
  }
  /* Until the dashboards are read, and with them what to draw it with: nothing for the moment
     that usually takes, then a card's faint outline, which stays as it is. */
  .waiting {
    height: 56px;
    border-radius: 12px;
    background: var(--divider-color);
    opacity: 0.4;
    animation: appear 1s ease-out 1.2s backwards;
  }
  .waiting.tall {
    height: 174px;
  }
  .drawn > .waiting {
    position: absolute;
    inset: 50% 12px auto;
    transform: translateY(-50%);
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .waiting {
      animation: none;
    }
  }
`;

/** Drawings that came into sight, one drawn in each frame, so that the page answers meanwhile. */
const due = new Set<() => void>();
function inTurn(draw: () => void): void {
  if (!due.size) requestAnimationFrame(next);
  due.add(draw);
}
function next(): void {
  const [draw] = due;
  if (!draw) return;
  due.delete(draw);
  if (due.size) requestAnimationFrame(next);
  draw();
}

/**
 * A tangram drawn on its tile once that comes near the window, so a long list opens at once. Out of
 * sight it stays as it was drawn, whatever changes, until it is seen again.
 */
export class TangramDrawing extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangrams: { attribute: false },
    tangram: {},
    sampled: { attribute: false },
    waiting: { type: Boolean },
    near: { state: true },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  declare tangram: string;
  /** What to draw it with, where the page knows; with none, what `sampleOf` finds. */
  declare sampled: ((id: string) => Sample | undefined) | undefined;
  /** Whether it is not known yet what to draw it with. */
  declare waiting: boolean;
  /** Whether it has been near the window, and so is drawn. */
  declare near: boolean;
  private seen = false;

  static override styles = [
    tileStyles,
    css`
      :host {
        display: block;
      }
      p {
        color: var(--secondary-text-color);
        font-size: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.near = false;
    this.waiting = false;
  }

  private readonly fitter = new Fitter();
  private readonly draw = (): void => {
    this.near = true;
    this.requestUpdate();
  };
  private readonly sight = new IntersectionObserver(
    (entries) => {
      this.seen = entries.at(-1)!.isIntersecting;
      if (this.seen) inTurn(this.draw);
      else due.delete(this.draw);
    },
    // The second is for a list that scrolls within the page.
    { rootMargin: "200px", scrollMargin: "200px" } as IntersectionObserverInit,
  );

  override connectedCallback(): void {
    super.connectedCallback();
    this.sight.observe(this);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sight.disconnect();
    this.seen = false;
    due.delete(this.draw);
    this.fitter.stop();
  }
  protected override shouldUpdate(): boolean {
    return this.seen || !this.near;
  }
  protected override updated(): void {
    this.fitter.watch(this.renderRoot);
  }

  /** Kept for as long as the tangram is: a new one would be drawn again. */
  private kept?: { of: RegistryEntry; sample: Sample | undefined };
  private get sample(): Sample | undefined {
    if (this.sampled) return this.sampled(this.tangram);
    const of = this.tangrams[this.tangram]!;
    if (this.kept?.of !== of) {
      const parsed = definitionSchema.safeParse(of.definition);
      const { hass, tangrams, tangram } = this;
      const sample = parsed.success
        ? sampleOf(tangram, parsed.data, { hass, tangrams })
        : undefined;
      this.kept = { of, sample };
    }
    return this.kept!.sample;
  }

  private inside() {
    if (this.waiting) return html`<div class="waiting"></div>`;
    if (!this.near || !this.tangrams[this.tangram]) return nothing;
    const { sample } = this;
    if (!sample) return html`<p>This tangram has an error.</p>`;
    if (sample.missing.length)
      return html`<p>Nothing in this house fits ${sample.missing.join(", ")}.</p>`;
    return html`<div class="fit">
      <tgs-studio-preview
        quiet
        demo
        .hass=${this.hass}
        .tangrams=${this.tangrams}
        .instance=${sample.instance}
        .mocks=${sample.mocks}
      ></tgs-studio-preview>
    </div>`;
  }

  override render() {
    return html`<div class="drawn" inert aria-hidden="true">${this.inside()}</div>`;
  }
}
define("tgs-tangram-drawing", TangramDrawing);
