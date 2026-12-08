import { css, html, nothing } from "lit";
import type { BadgesConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./badge";

const JUSTIFY = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  justify: "space-between",
} as const;

/** A row of badges on a card of their own, aligned as asked; a spacer pushes those after it away. */
export class TangramBadges extends Part<Omit<BadgesConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .spacer {
        flex: 1 1 0;
        margin-inline: -4px;
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { badges, alignment = "start" } = this.now;
    return html`<div class="row" style="justify-content: ${JUSTIFY[alignment]}">
        ${badges.map((badge) =>
          badge.type === "spacer"
            ? html`<span class="spacer"></span>`
            : html`<tgs-badge .hass=${this.hass} .config=${badge}></tgs-badge>`,
        )}
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
customElements.define("tgs-badges", TangramBadges);
