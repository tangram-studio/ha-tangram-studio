import { define } from "../define";
import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { StackConfig, StackPartConfig } from "../schema/components";
import { COMPONENT_LEVEL } from "../schema/components";
import type { Node } from "../schema/check";
import { setVariables } from "../tangram/themes";
import { inner, Part, shared } from "./base";
import { placeDividers } from "./divider";
import "./picture";
import { placeOf, standing, written } from "./place";
import { unframed } from "./held-card";
import { renderComponent } from "./render";
import { isWide } from "./shape-model";

/**
 * One part of a stack. It shows only while the part's own conditions hold, as a card's frame does
 * for the card in it, and while what it draws shows (a stack in it, all hidden, does not).
 *
 * A divider is drawn here too: a line as Home Assistant's entities card draws the one above its
 * footer, 1px of `--divider-color` across the whole card.
 */
/** What `inner` leaves out, and the part drawn here does itself (see `moving`). */
const movesIn = ({ type, animation, change_animation, css }: Node): Node => ({
  ...(type !== "text" && animation !== undefined && { animation }),
  ...(type !== "text" && change_animation !== undefined && { change_animation }),
  ...(type !== "text" && css !== undefined && { css }),
});

export class TangramStackPart extends Part<StackPartConfig> {
  static override properties = {
    ...Part.properties,
    across: { type: Boolean, reflect: true },
    placed: { type: String, reflect: true },
  };
  declare across: boolean;
  /**
   * What its place is on: a `canvas`, or a `picture`, where left and right stay as they are right to
   * left. It puts itself there, so that its own state and conditions can move it.
   */
  declare placed: "canvas" | "picture" | "band" | undefined;
  private stands: Record<string, string> = {};

  static override styles = [
    shared,
    unframed,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      :host([across]:not([divider])) {
        flex: 1 1 0;
      }
      /* Empty room that takes what is left over, pushing what follows to the far end. */
      :host([spacer]) {
        flex: 1 1 0;
      }
      /* Side by side, the small parts beside a spacer are as wide as what they draw; a card's
         content, which has no width of its own, still shares the rest. */
      :host([across][beside-spacer][part]:not([spacer])) {
        flex: 0 0 auto;
      }
      :host([divider]) {
        flex: none;
        border-block-end: var(--tangram-divider-width, 1px) solid
          var(--tangram-divider-color, var(--divider-color));
        margin-block: var(--tangram-divider-spacing, 8px);
      }
      /* Side by side, the line stands up between the parts. */
      :host([divider][across]) {
        border-block-end: 0;
        border-inline-end: var(--tangram-divider-width, 1px) solid
          var(--tangram-divider-color, var(--divider-color));
        margin-block: 0;
        margin-inline: var(--tangram-divider-spacing, 8px);
      }
      /* With nothing shown on one side of it, a line divides nothing. */
      :host([idle]) {
        display: none;
      }
      .padded {
        padding: 8px;
      }
      :host([heading]) .inner,
      tgs-frame.unframed {
        --tgs-heading-inset: 8px;
      }
      /* One of its own is for this part; a theme's is on the card around them all. */
      :host([filtered]:not([framed])) .inner {
        filter: var(--tangram-filter, none);
      }
      :host([framed]) .inner {
        box-sizing: border-box;
        height: 100%;
        padding: 8px;
      }
      /*
       * Among others with cards of their own, the space between them is inside each one's place, in
       * shares that leave them equally wide: with the space or without it, its place is as wide, so
       * a condition on its width that decides which has one answer.
       */
      :host([framed][beside]) .inner {
        --gap: var(--ha-section-grid-row-gap, 8px);
        padding: calc(var(--gap) * var(--tgs-before)) 0 calc(var(--gap) * var(--tgs-after));
      }
      :host([framed][beside][across]) .inner {
        --gap: var(--ha-section-grid-column-gap, 8px);
        padding-block: 0;
        padding-inline: calc(var(--gap) * var(--tgs-before)) calc(var(--gap) * var(--tgs-after));
      }
      /* On a canvas a part stands where it is put, with nothing around it but what is its own. */
      :host([placed]) .padded,
      :host([placed]) .inner {
        padding: 0;
      }
      /* A press goes through a shape to what it is on; the Studio has it picked by one. */
      :host([placed][wide]) {
        width: 100%;
      }
      /* A text's lines, as those of a button or a row. */
      .title {
        font-size: var(--tangram-title-size, inherit);
        font-weight: var(--tangram-title-weight, inherit);
        font-style: var(--tangram-title-style, inherit);
        color: var(--tangram-title-color, inherit);
      }
      .subtitle {
        font-size: var(--tangram-subtitle-size, 12px);
        font-weight: var(--tangram-subtitle-weight, normal);
        font-style: var(--tangram-subtitle-style, normal);
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
      }
      /* A drawing, or a group of them, that a rule puts elsewhere, or makes another size, goes there. */
      :host([placed="canvas"][glides]) {
        transition:
          width var(--tgs-glide, 1.1s) linear,
          height var(--tgs-glide, 1.1s) linear,
          translate var(--tgs-glide, 1.1s) linear;
      }
      @media (prefers-reduced-motion: reduce) {
        :host([placed="canvas"][glides]) {
          transition: none;
        }
      }
      :host([shape]) {
        pointer-events: var(--tgs-shape-press, none);
      }
      :host([placed]) .padded {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }
      :host([placed][tall]) :is(.inner, .padded, .inner > *) {
        height: 100%;
      }
      :host([placed][tall]) .padded {
        grid-template-rows: minmax(0, 1fr);
      }
      /* A sub-button of width: fill takes the width of its place here, as in a card's row. */
      .padded:has(> [fill]) {
        display: flex;
      }
      /* Beside a taller part, a picture fills the height. */
      :host([across]) .inner:has(> tgs-picture) {
        height: 100%;
      }
    `,
  ];

  /** The element of the component drawn here. */
  private drawn(): HTMLElement | null {
    return (this.renderRoot?.querySelector?.(".inner > *:not(.padded), .padded > *") ??
      null) as HTMLElement | null;
  }

  /** What it draws moves by itself, in its own shape; only a text's lines have nobody to move them. */
  protected override get moving(): Node {
    return this.now?.type === "text" ? super.moving : {};
  }

  protected override get cssFace(): string | undefined {
    return this.now?.type === "text" ? ":host" : undefined;
  }

  protected override offers(): boolean {
    return this.drawn()?.hidden !== true;
  }

  private readonly drawnHidden = (event: Event): void => {
    if (event.target !== this) this.requestUpdate();
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.toggleAttribute("divider", this.now?.type === "divider");
    this.toggleAttribute("spacer", this.now?.type === "spacer");
    const drawing = this.now?.type === "shape" ? this.now : undefined;
    this.toggleAttribute("shape", !!drawing);
    this.toggleAttribute("glides", !!drawing || this.now?.type === "canvas");
    this.toggleAttribute("wide", !!drawing && isWide(drawing));
    this.toggleAttribute("heading", this.now?.type === "heading");
    this.takePlace();
    const { style } = (this.now ?? {}) as { style?: { filter?: unknown } };
    this.toggleAttribute("filtered", style?.filter !== undefined);
    const framed = isFramed(this.now);
    if (framed !== this.hasAttribute("framed")) {
      this.toggleAttribute("framed", framed);
      this.dispatchEvent(new CustomEvent("tgs-framed", { bubbles: true }));
    }
    this.toggleAttribute(
      "part",
      this.now !== undefined && COMPONENT_LEVEL[this.now.type] === "part",
    );
  }

  private takePlace(): void {
    const on = this.placed === "canvas" || this.placed === "picture";
    const part = (this.now ?? {}) as Parameters<typeof standing>[0];
    this.toggleAttribute("tall", on && placeOf(part.place).height !== undefined);
    this.stands = setVariables(
      this,
      this.stands,
      on && this.now ? written(standing(part, this.placed === "canvas")) : {},
    );
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    // Its style and theme are on this element, as on its frame were it a card on its own.
    return html`<div class="inner" @tgs-hidden=${this.drawnHidden}>
      ${this.drawPart({ ...inner(this.now), ...movesIn(this.now as Node) } as StackPartConfig)}
    </div>`;
  }

  private drawPart(part: StackPartConfig): TemplateResult | typeof nothing {
    const { hass } = this;
    if (isFramed(part)) {
      const config = { ...part, frame: undefined };
      return html`<tgs-frame .hass=${hass} .config=${config} .given=${this.problems}></tgs-frame>`;
    }
    switch (part.type) {
      case "divider":
      case "spacer":
        return nothing;
      case "stack":
        return html`<tgs-stack .hass=${hass} .config=${part}></tgs-stack>`;
      case "canvas":
        return html`<tgs-canvas .hass=${hass} .config=${part}></tgs-canvas>`;
      case "picture":
        return html`<tgs-picture .hass=${hass} .config=${part}></tgs-picture>`;
      // Their frames draw them: the cards in them, without a card around each.
      case "group":
      case "tabs":
      case "ha_card":
        return html`<tgs-frame
          class="unframed"
          .hass=${hass}
          .config=${part}
          .given=${this.problems}
        ></tgs-frame>`;
      // Edge to edge, as Home Assistant's graph footer.
      case "graph":
        return renderComponent(hass, part, this.problems);
      default:
        // What stands in a card's padding when drawn alone stands in it here too.
        return COMPONENT_LEVEL[part.type] === "part"
          ? html`<div class="padded">${renderComponent(hass, part, this.problems)}</div>`
          : renderComponent(hass, part, this.problems);
    }
  }
}
define("tgs-stack-part", TangramStackPart);

/**
 * Parts one after another in one card: what is a card on its own is drawn without its frame, and a
 * divider only where something shows on each side of it, so a part that hides takes its line too.
 */
export class TangramStack extends Part<Omit<StackConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .parts {
        display: flex;
        flex-direction: column;
        height: 100%;
      }
      .parts.across {
        flex-direction: row;
      }
      .problems {
        padding: 0 8px 4px;
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  /**
   * Nothing to show while every part but the dividers, spacers and headings is hidden: then it takes
   * no place, its headings too.
   */
  protected override offers(): boolean {
    const parts = this.parts();
    const heading = (part: HTMLElement) => part.hasAttribute("heading");
    const content = parts.filter((part) => !isEmpty(part) && !heading(part));
    if (content.length) return content.some((part) => !part.hidden);
    // Only headings, such as a pop-up's header: they are what it shows.
    return parts.length === 0 || parts.some((part) => heading(part) && !part.hidden);
  }

  private parts(): HTMLElement[] {
    return [
      ...(this.renderRoot?.querySelectorAll?.(".parts > tgs-stack-part") ?? []),
    ] as HTMLElement[];
  }

  private readonly partHidden = (event: Event): void => {
    if (event.target === this) return;
    this.place();
    this.requestUpdate();
  };

  private readonly place = (): void => {
    const parts = this.parts();
    placeDividers(parts);
    const shown = parts.filter((part) => !part.hidden && !isEmpty(part));
    const apart = shown.length > 0 && shown.every((part) => part.hasAttribute("framed"));
    this.toggleAttribute("apart", apart);
    // With a gap of its own, the stack leaves the space itself.
    const beside = apart && this.now?.gap === undefined;
    shown.forEach((part, at) => {
      part.toggleAttribute("beside", beside);
      part.style.setProperty("--tgs-before", String(at / shown.length));
      part.style.setProperty("--tgs-after", String((shown.length - 1 - at) / shown.length));
    });
  };

  protected override updated(): void {
    // Which parts are lines, and which show, is known once they have drawn.
    void Promise.all(
      this.parts().map((part) => (part as unknown as TangramStackPart).updateComplete),
    ).then(this.place);
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const across = now.direction === "horizontal";
    const spaced = now.parts.some((part) => part.type === "spacer");
    return html`<div
        class="parts ${across ? "across" : ""}"
        style=${styleMap({
          gap: now.gap === undefined ? undefined : `${now.gap}px`,
          alignItems: now.align === undefined || now.align === "stretch" ? undefined : now.align,
        })}
        @tgs-hidden=${this.partHidden}
        @tgs-framed=${this.place}
      >
        ${now.parts.map(
          (part) =>
            html`<tgs-stack-part
              ?across=${across}
              ?beside-spacer=${spaced}
              .hass=${hass}
              .config=${part}
            ></tgs-stack-part>`,
        )}
      </div>
      ${
        this.problems.length
          ? html`<div role="alert" class="problems">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
define("tgs-stack", TangramStack);

/** Whether a part of a stack is drawn as a card of its own. */
const isFramed = (part: StackPartConfig | undefined): boolean =>
  part !== undefined && "frame" in part && part.frame === true;

const isDivider = (element: Element): boolean => element.hasAttribute("divider");
const isSpacer = (element: Element): boolean => element.hasAttribute("spacer");
/** Parts that draw nothing of their own. */
const isEmpty = (element: Element): boolean => isDivider(element) || isSpacer(element);
