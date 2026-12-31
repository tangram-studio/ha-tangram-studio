import { said } from "../ha/said";
import { define } from "../define";
import { css, html, nothing } from "lit";
import { repeat } from "lit/directives/repeat.js";
import type { BadgesConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./badge";
import { barStyles } from "./bar";
import { keysOf } from "./made";
import { currentOf, orderedRow, PLACE_EVENTS } from "./nav-bar-model";

const JUSTIFY = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  justify: "space-between",
} as const;

/**
 * A row of badges on a card of their own, aligned as asked; a spacer pushes those after it away. It
 * can be a bar as the nav bar's, mark the badge whose view the page is on, and be in the order of
 * what changed last.
 */
export class TangramBadges extends Part<Omit<BadgesConfig, "type">> {
  static override styles = [
    shared,
    barStyles,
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
      .row:has(> .bar) {
        flex-wrap: nowrap;
      }
      /* What is shared out is the bar's room, so it takes all of it. */
      .bar.wide {
        flex: 1 1 0;
      }
      /* With every badge hidden, so is the bar. */
      .bar:not(:has(> .place > tgs-badge:not([hidden]))) {
        display: none;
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

  override connectedCallback(): void {
    super.connectedCallback();
    for (const name of PLACE_EVENTS) window.addEventListener(name, this.moved);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const name of PLACE_EVENTS) window.removeEventListener(name, this.moved);
  }

  /** The page went to another view: another badge may be the current one. */
  private readonly moved = (): void => {
    if (this.now?.highlight === "current") this.requestUpdate();
  };

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { align = "start", bar, highlight = "none", sort } = this.now;
    const row = orderedRow(this.now.badges, sort, this.hass);
    const keys = keysOf(row);
    const badges = repeat(
      row,
      (_, index) => keys[index],
      (badge) => {
        if (badge.type === "spacer") return html`<span class="spacer"></span>`;
        const current = highlight === "current" ? currentOf(badge.tap_action, location) : undefined;
        return html`<div
          class="place ${current ? "current" : ""}"
          role=${highlight === "current" ? "listitem" : nothing}
        >
          <tgs-badge .hass=${this.hass} .config=${badge} .current=${current}></tgs-badge>
        </div>`;
      },
    );
    const wide = align === "justify" || row.some(({ type }) => type === "spacer");
    const justify = `justify-content: ${JUSTIFY[align]}`;
    const drawn = bar
      ? html`<div class="row" style=${justify}>
          <div
            class="bar ${wide ? "wide" : ""}"
            role=${highlight === "current" ? "list" : nothing}
            style=${align === "justify" ? justify : nothing}
          >
            ${badges}
          </div>
        </div>`
      : html`<div class="row" role=${highlight === "current" ? "list" : nothing} style=${justify}>
          ${badges}
        </div>`;
    // Badges that say where the page is are a way around, as the nav bar is.
    return html`${highlight === "current" ? html`<nav aria-label=${said(this.hass, "Navigation")}>${drawn}</nav>` : drawn}
    ${
      this.problems.length
        ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
        : nothing
    }`;
  }
}
define("tgs-badges", TangramBadges);
