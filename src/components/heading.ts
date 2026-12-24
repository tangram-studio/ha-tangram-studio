import { css, html, nothing } from "lit";
import { doesSomething } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import type { HeadingConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import "./text";

const NONE = { action: "none" } as const;

/**
 * A heading over cards, drawn as Home Assistant's heading card (2026.12): on the view's background,
 * a title (16px) or a subtitle (14px, in the secondary text colour), an 18px icon before it, and an
 * arrow after it while a tap does something. Or a card's own header (`card`), as Home Assistant's
 * cards draw their `title`: 24px, the title 20px from the card's top and 16px from its side, put
 * first in a stack.
 */
export class TangramHeading extends Part<Omit<HeadingConfig, "type">> {
  static override styles = [
    shared,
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
        align-items: center;
        padding: 0 4px;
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

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const style = now.heading_style ?? "title";
    const actionable = [now.tap_action, now.hold_action, now.double_tap_action].some(doesSomething);
    const title = now.title ?? (now.name || now.entity ? ("name" as const) : undefined);
    return html`<div class="container ${style}">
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
    </div>`;
  }
}
customElements.define("tgs-heading", TangramHeading);
