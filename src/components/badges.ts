import { css, html, nothing } from "lit";
import type { BadgeConfig, BadgesConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./badge";

const JUSTIFY = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  justify: "space-between",
} as const;

/** A row of badges on a card of their own: one group aligned as asked, another at the far end. */
export class TangramBadges extends Part<Omit<BadgesConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .group {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .main {
        flex: 1 1 auto;
      }
      .end {
        flex: 0 1 auto;
        justify-content: flex-end;
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { badges, end_badges, alignment = "start" } = this.now;
    const group = (list: Omit<BadgeConfig, "type">[]) =>
      list.map((badge) => html`<tgs-badge .hass=${this.hass} .config=${badge}></tgs-badge>`);
    return html`<div class="row">
        <div class="group main" style="justify-content: ${JUSTIFY[alignment]}">
          ${group(badges)}
        </div>
        ${end_badges?.length ? html`<div class="group end">${group(end_badges)}</div>` : nothing}
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
customElements.define("tgs-badges", TangramBadges);
