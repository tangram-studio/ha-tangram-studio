import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { StackConfig, StackPartConfig } from "../schema/components";
import { COMPONENT_LEVEL } from "../schema/components";
import { Part, shared } from "./base";
import "./picture";
import { renderComponent } from "./render";
import { styleVariables } from "./style";

/**
 * One part of a stack. It shows only while the part's own conditions hold, as a card's frame does
 * for the card in it, and while what it draws shows (a stack in it, all hidden, does not).
 *
 * A divider is drawn here too: a line as Home Assistant's entities card draws the one above its
 * footer, 1px of `--divider-color` across the whole card.
 */
export class TangramStackPart extends Part<StackPartConfig> {
  static override properties = { ...Part.properties, across: { type: Boolean, reflect: true } };
  declare across: boolean;

  static override styles = [
    shared,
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
      :host([across][beside-spacer][primitive]:not([spacer])) {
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
      tgs-picture {
        display: block;
      }
    `,
  ];

  /** The element of the component drawn here. */
  private drawn(): HTMLElement | null {
    return (this.renderRoot?.querySelector?.(".inner > *:not(.padded), .padded > *") ??
      null) as HTMLElement | null;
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
    this.toggleAttribute("heading", this.now?.type === "heading");
    this.toggleAttribute(
      "primitive",
      this.now !== undefined && COMPONENT_LEVEL[this.now.type] === "primitive",
    );
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    // A part's own style, as its frame would set it were it a card on its own.
    const style = "style" in this.now ? this.now.style : undefined;
    return html`<div
      class="inner"
      style=${styleMap(styleVariables(style))}
      @tgs-hidden=${this.drawnHidden}
    >
      ${this.drawPart(this.now)}
    </div>`;
  }

  private drawPart(part: StackPartConfig): TemplateResult | typeof nothing {
    const { hass } = this;
    switch (part.type) {
      case "divider":
      case "spacer":
        return nothing;
      case "stack":
        return html`<tgs-stack .hass=${hass} .config=${part}></tgs-stack>`;
      case "picture":
        return html`<tgs-picture .hass=${hass} .config=${part}></tgs-picture>`;
      // Edge to edge, as Home Assistant's graph footer.
      case "graph":
        return renderComponent(hass, part, this.problems);
      default:
        // What stands in a card's padding when drawn alone stands in it here too.
        return COMPONENT_LEVEL[part.type] === "primitive"
          ? html`<div class="padded">${renderComponent(hass, part, this.problems)}</div>`
          : renderComponent(hass, part, this.problems);
    }
  }
}
customElements.define("tgs-stack-part", TangramStackPart);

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

  /** Each divider is drawn only between two shown parts, and never twice in a row. */
  private placeDividers(): void {
    let before = false;
    let waiting: HTMLElement | undefined;
    for (const part of this.parts()) {
      if (isDivider(part)) {
        part.toggleAttribute("idle", true);
        if (!part.hidden && before && !waiting) waiting = part;
        continue;
      }
      if (part.hidden || isSpacer(part)) continue;
      waiting?.toggleAttribute("idle", false);
      waiting = undefined;
      before = true;
    }
  }

  private readonly partHidden = (event: Event): void => {
    if (event.target === this) return;
    this.placeDividers();
    this.requestUpdate();
  };

  protected override updated(): void {
    // Which parts are lines, and which show, is known once they have drawn.
    void Promise.all(
      this.parts().map((part) => (part as unknown as TangramStackPart).updateComplete),
    ).then(() => this.placeDividers());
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
customElements.define("tgs-stack", TangramStack);

const isDivider = (element: Element): boolean => element.hasAttribute("divider");
const isSpacer = (element: Element): boolean => element.hasAttribute("spacer");
/** Parts that draw nothing of their own. */
const isEmpty = (element: Element): boolean => isDivider(element) || isSpacer(element);
