import { css, html, nothing, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ComponentConfig, SectionConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./ha-card";
import { renderComponent } from "./render";
import { styleVariables } from "./style";

/** One component as a card: its background, border and design options. */
export class TangramFrame extends Part<ComponentConfig> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;
  protected override get reveal(): boolean {
    return this.editing;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        border-radius: var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
        border-width: var(--tangram-border-width, var(--ha-card-border-width, 1px));
        border-color: var(
          --tangram-border-color,
          var(--ha-card-border-color, var(--divider-color))
        );
        background: var(
          --tangram-background,
          var(--ha-card-background, var(--card-background-color))
        );
        position: relative;
        box-sizing: border-box;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        height: 100%;
        overflow: hidden;
      }
      .plain {
        padding: 8px;
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    if (now.type === "section") {
      return html`<tgs-section .hass=${hass} .config=${now}></tgs-section>`;
    }
    if (now.type === "ha_card") {
      return html`<tgs-ha-card .hass=${hass} .config=${now}></tgs-ha-card>`;
    }
    // Badges stand on the view's background, not on a card.
    if (now.type === "badge" || now.type === "badges") {
      return renderComponent(hass, now, this.problems);
    }
    const filled = now.type === "button" || now.type === "slider" || now.type === "list";
    const style = now.type === "button" || now.type === "list" ? now.style : undefined;
    // What the computed options got wrong is said by whoever draws them; here, that is us.
    const content: TemplateResult = renderComponent(hass, now, this.problems);
    return html`<ha-card style=${styleMap(styleVariables(style))}>
      ${filled ? content : html`<div class="plain">${content}</div>`}
    </ha-card>`;
  }
}
customElements.define("tgs-frame", TangramFrame);

/** Cards on the same twelve columns as a section of a dashboard. */
export class TangramSection extends Part<Omit<SectionConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(12, minmax(0, 1fr));
        grid-auto-rows: auto;
        gap: var(--ha-section-grid-row-gap, 8px) var(--ha-section-grid-column-gap, 8px);
      }
      .problems {
        font-size: 12px;
        color: var(--error-color);
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    return html`<div class="grid">
        ${this.now.cards.map(
          (card) =>
            html`<tgs-frame
              style="grid-column: span ${columnsOf(card)}"
              .hass=${this.hass}
              .config=${card}
            ></tgs-frame>`,
        )}
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
customElements.define("tgs-section", TangramSection);

type Card = SectionConfig["cards"][number];

/** How many of the twelve columns a card takes unless it says so. */
export function columnsOf(card: Card): number {
  const columns = card.grid_options?.columns;
  if (typeof columns === "number") return Math.min(12, columns);
  return columns === "full" ||
    card.type === "ha_card" ||
    card.type === "list" ||
    card.type === "badges"
    ? 12
    : 6;
}
