import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { doesSomething } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import type { HeadingConfig } from "../schema/components";
import { headingOfArea } from "./area";
import { Part, shared } from "./base";
import { heldCard, heldCardIn } from "./held-card";
import { placeSubDividers } from "./divider";
import "./icon";
import "./sub-button";
import "./text";

const NONE = { action: "none" } as const;

/**
 * A heading over cards, drawn as Home Assistant's heading card (2026.12): on the view's background,
 * a title (16px) or a subtitle (14px, in the secondary text colour), an 18px icon before it, and an
 * arrow after it while a tap does something. Or a card's own header (`card`), as Home Assistant's
 * cards draw their `title`: 24px, the title 20px from the card's top and 16px from its side, put
 * first in a stack. Its sub-buttons stand at the end of the row, and go below the text when they
 * would leave it too little room.
 */
export class TangramHeading extends Part<Omit<HeadingConfig, "type">> {
  static override styles = [
    shared,
    heldCard,
    css`
      :host {
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        height: 100%;
        min-height: 24px;
      }
      .container {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px var(--tangram-sub-gap, 8px);
        /* In a stack, which stands on a card, it is as far from the edges as a button's content. */
        padding: var(--tgs-heading-inset, 0) var(--tgs-heading-inset, 4px);
      }
      /* The text and the line: with less than this left, the sub-buttons wrap to a row below. */
      .start {
        display: flex;
        flex: 1 1 var(--tangram-text-min-width, 72px);
        align-items: center;
        min-width: 0;
      }
      .subs {
        display: flex;
        flex: 0 1 auto;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        gap: var(--tangram-sub-gap, 8px);
        min-width: 0;
        /* As high while all of them are hidden, so that nothing under it moves. */
        min-height: var(--tangram-sub-height, 36px);
        margin-inline-start: auto;
      }
      /* Over cards, they end where a button's own do: part of it is the heading's padding. */
      .container:not(.card) .subs {
        margin-inline-end: calc(
          var(--tgs-padding-right, var(--tangram-padding, 8px)) - var(--tgs-heading-inset, 4px)
        );
      }
      /* With every sub-button hidden, they take no width. */
      .subs:not(:has(> :not([hidden]))) {
        width: 0;
      }
      .content {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        color: var(--tangram-heading-title-color, var(--primary-text-color));
        font-size: var(--tangram-heading-title-size, var(--ha-font-size-l, 16px));
        font-weight: var(--tangram-heading-title-weight, var(--ha-font-weight-normal, 400));
        line-height: var(--ha-line-height-normal, 1.6);
        letter-spacing: 0.1px;
        --tgs-icon-size: 18px;
        --mdc-icon-size: 18px;
      }
      .content.subtitle {
        color: var(--tangram-heading-subtitle-color, var(--secondary-text-color));
        font-size: var(--tangram-heading-subtitle-size, var(--ha-font-size-m, 14px));
        font-weight: var(--tangram-heading-subtitle-weight, var(--ha-font-weight-medium, 500));
        line-height: var(--ha-line-height-condensed, 1.2);
      }
      /* Measured on Home Assistant 2026.12.0's entities card: the title 20px down and 16px in, on
         a 1.2 line; a list after it, with its own 8px, has its first row 16.2px under it. */
      .container.card {
        padding: var(--tangram-header-padding, 20px 16px 8.2px);
      }
      .content.card {
        gap: 10px;
        font-family: var(--ha-card-header-font-family, inherit);
        font-size: var(--tangram-header-size, var(--ha-card-header-font-size, 24px));
        font-weight: var(--tangram-header-weight, 400);
        letter-spacing: -0.012em;
        line-height: 1.2;
        color: var(--ha-card-header-color, var(--primary-text-color));
        --tgs-icon-size: 1em;
        --mdc-icon-size: 1em;
      }
      .content[role="button"] {
        cursor: pointer;
      }
      tgs-icon {
        color: inherit;
        flex: none;
      }
      tgs-line {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      ha-icon {
        flex: none;
      }
      .content {
        flex: 0 1 auto;
      }
      /* As Bubble Card's separator: 6px with round ends, 30px after the text and 22px before
         the end; in a divider's colour (the Bubble theme sets its card colour at 60%). */
      .line {
        flex: 1 1 0;
        min-width: 0;
        height: var(--tangram-line-width, 6px);
        margin-inline: 20px 12px;
        border-radius: var(--tangram-line-width, 6px);
        background: var(--tangram-line-color, var(--tangram-divider-color, var(--divider-color)));
        opacity: var(--tangram-line-opacity, 1);
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => ({
    ...this.now,
    tap_action: this.now.tap_action ?? NONE,
    hold_action: this.now.hold_action ?? NONE,
  }));

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (this.hass && this.now) this.now = headingOfArea(this.hass, this.now);
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const style = now.heading_style ?? "title";
    const actionable = [now.tap_action, now.hold_action, now.double_tap_action].some(doesSomething);
    const title = now.title ?? (now.name || now.entity ? ("name" as const) : undefined);
    return html`<div class="container ${style}">
      <div class="start">
        <div
          class="content ${style}"
          role=${actionable ? "button" : "heading"}
          aria-level=${actionable ? nothing : style === "title" ? 2 : 3}
          tabindex=${actionable ? 0 : nothing}
          @pointerdown=${actionable ? this.gestures.down : nothing}
          @pointermove=${actionable ? this.gestures.move : nothing}
          @pointerup=${actionable ? this.gestures.up : nothing}
          @pointercancel=${actionable ? this.gestures.cancel : nothing}
          @pointerleave=${actionable ? this.gestures.cancel : nothing}
          @keydown=${actionable ? this.gestures.key : nothing}
          @click=${actionable ? this.gestures.click : nothing}
        >
          ${
            now.icon
              ? html`<tgs-icon
                  .hass=${hass}
                  .config=${{ icon: now.icon, state_color: false }}
                ></tgs-icon>`
              : nothing
          }
          ${
            title === undefined || title === false
              ? nothing
              : html`<tgs-line
                  .hass=${hass}
                  .config=${{ entity: now.entity, name: now.name, line: title }}
                ></tgs-line>`
          }
          ${actionable ? html`<ha-icon icon="mdi:chevron-right"></ha-icon>` : nothing}
        </div>
        ${now.line ? html`<span class="line" aria-hidden="true"></span>` : nothing}
      </div>
      ${
        now.sub_buttons?.length
          ? html`<div class="subs" @tgs-hidden=${() => placeSubDividers(this.renderRoot)}>
              ${now.sub_buttons.map((item) =>
                item.type === "divider"
                  ? html`<tgs-divider divider .hass=${hass} .config=${item}></tgs-divider>`
                  : item.type === "ha_card"
                    ? heldCardIn(hass, item)
                    : html`<tgs-sub-button .hass=${hass} .config=${item}></tgs-sub-button>`,
              )}
            </div>`
          : nothing
      }
    </div>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    placeSubDividers(this.renderRoot);
  }
}
define("tgs-heading", TangramHeading);
