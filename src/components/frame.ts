import { css, html, nothing, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ComponentConfig, GroupConfig, SectionConfig } from "../schema/components";
import { availability } from "../ha/types";
import { Part, shared } from "./base";
import "./footer";
import "./ha-card";
import "./picture";
import "./popup";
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
      /* Unavailable: the whole card fades, its background too, as Bubble Card's; what is inside
         does not fade again. */
      ha-card.unavailable {
        opacity: var(--tangram-off-opacity, 50%);
      }
      .inside {
        display: contents;
        --tangram-off-opacity: 100%;
      }
    `,
  ];

  /** A group whose cards are all hidden takes no place, as a hidden card; a stack's parts too. */
  protected override offers(): boolean {
    const type = this.now?.type;
    if (type !== "group" && type !== "stack") return true;
    const inside = this.renderRoot?.querySelector?.(`tgs-${type}`) as HTMLElement | null;
    return inside?.hidden !== true;
  }

  private readonly groupHidden = (): void => this.requestUpdate();

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    if (now.type === "section") {
      return html`<tgs-section
        .hass=${hass}
        .config=${now}
        .editing=${this.editing}
      ></tgs-section>`;
    }
    if (now.type === "group") {
      return html`<tgs-group
        .hass=${hass}
        .config=${now}
        .editing=${this.editing}
        @tgs-hidden=${this.groupHidden}
      ></tgs-group>`;
    }
    if (now.type === "footer") {
      return html`<tgs-footer .hass=${hass} .config=${now} .editing=${this.editing}></tgs-footer>`;
    }
    if (now.type === "popup") {
      return html`<tgs-popup .hass=${hass} .config=${now} .editing=${this.editing}></tgs-popup>`;
    }
    if (now.type === "ha_card") {
      return html`<tgs-ha-card .hass=${hass} .config=${now}></tgs-ha-card>`;
    }
    // Badges and headings stand on the view's background, not on a card.
    if (now.type === "badge" || now.type === "badges" || now.type === "heading") {
      return renderComponent(hass, now, this.problems);
    }
    const style =
      now.type === "button" || now.type === "list" || now.type === "picture" || now.type === "stack"
        ? now.style
        : undefined;
    if (now.type === "picture") {
      return html`<ha-card style=${styleMap(styleVariables(style))}>
        <tgs-picture .hass=${hass} .config=${now}></tgs-picture>
      </ha-card>`;
    }
    const filled =
      now.type === "button" || now.type === "slider" || now.type === "list" || now.type === "stack";
    // What the computed options got wrong is said by whoever draws them; here, that is us.
    const content: TemplateResult = renderComponent(hass, now, this.problems);
    // Disabled too (finding 56): disabling an unavailable card does not bring it back to full.
    const gone =
      now.type === "button" &&
      ["unavailable", "unknown", "missing"].includes(availability(hass, now.entity));
    const drawn = filled ? content : html`<div class="plain">${content}</div>`;
    return html`<ha-card
      class=${gone ? "unavailable" : ""}
      style=${styleMap(styleVariables(style))}
      @tgs-hidden=${now.type === "stack" ? this.groupHidden : nothing}
    >
      ${gone ? html`<div class="inside">${drawn}</div>` : drawn}
    </ha-card>`;
  }
}
customElements.define("tgs-frame", TangramFrame);

/** Cards on the same twelve columns as a section of a dashboard. */
export class TangramSection extends Part<Omit<SectionConfig, "type">> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;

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
      tgs-popup.shown,
      tgs-footer.shown {
        margin-top: var(--ha-section-grid-row-gap, 8px);
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  /** Whether any of its cards shows (or it has none). */
  get showsAny(): boolean {
    const frames = [...(this.renderRoot?.querySelectorAll?.(".grid > tgs-frame") ?? [])];
    return frames.length === 0 || frames.some((frame) => !(frame as HTMLElement).hidden);
  }

  private readonly cardHidden = (event: Event): void => {
    if ((event.target as HTMLElement).localName !== "tgs-frame") return;
    this.dispatchEvent(new CustomEvent("tgs-cards-hidden"));
  };

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { cards } = this.now;
    // A pop-up or a footer takes no place: it is shown in place only while being edited, under
    // the grid.
    const apart = (type: string) => type === "popup" || type === "footer";
    const popups = cards.filter((card) => card.type === "popup");
    const footers = cards.filter((card) => card.type === "footer");
    return html`<div class="grid" @tgs-hidden=${this.cardHidden}>
        ${cards
          .filter((card) => !apart(card.type))
          .map(
            (card) =>
              html`<tgs-frame
                style="grid-column: span ${columnsOf(card)}"
                .hass=${this.hass}
                .config=${card}
                .editing=${this.editing}
              ></tgs-frame>`,
          )}
      </div>
      ${popups.map(
        (card) =>
          html`<tgs-popup
            class=${this.editing ? "shown" : ""}
            .hass=${this.hass}
            .config=${card}
            .editing=${this.editing}
          ></tgs-popup>`,
      )}
      ${footers.map(
        (card) =>
          html`<tgs-footer
            class=${this.editing ? "shown" : ""}
            .hass=${this.hass}
            .config=${card}
            .editing=${this.editing}
          ></tgs-footer>`,
      )}
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
customElements.define("tgs-section", TangramSection);

/**
 * Cards under a title, on twelve columns of their own, standing on the view as a vertical stack
 * does. The title is a heading, sized by the heading variables.
 */
export class TangramGroup extends Part<Omit<GroupConfig, "type">> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;

  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .head {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        /* As Home Assistant's stack card draws its title (2026.11's frontend). */
        padding: var(--tangram-heading-padding, 24px 16px 16px);
        font-family: var(--ha-card-header-font-family, inherit);
        font-size: var(--tangram-heading-size, var(--ha-card-header-font-size, 24px));
        font-weight: var(--tangram-heading-weight, 400);
        letter-spacing: -0.012em;
        line-height: var(--ha-line-height-condensed, 1.2);
        color: var(--ha-card-header-color, var(--primary-text-color));
      }
      .head tgs-icon {
        --tgs-icon-size: 1em;
      }
      .head tgs-line {
        flex: 1;
        min-width: 0;
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  /** Nothing to show while every card in it is hidden: then it takes no place, title and all. */
  protected override offers(): boolean {
    const section = this.renderRoot?.querySelector?.("tgs-section") as TangramSection | null;
    return section?.showsAny ?? true;
  }

  private readonly cardsHidden = (): void => this.requestUpdate();

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const title = now.title ?? (now.name || now.entity ? ("name" as const) : undefined);
    return html`<div style=${styleMap(styleVariables(now.style))}>
      ${
        title === undefined && !now.icon
          ? nothing
          : html`<div class="head" role="heading" aria-level="2">
              ${now.icon ? html`<tgs-icon .hass=${hass} .config=${{ icon: now.icon }}></tgs-icon>` : nothing}
              ${
                title === undefined
                  ? nothing
                  : html`<tgs-line
                      .hass=${hass}
                      .config=${{ entity: now.entity, name: now.name, line: title }}
                    ></tgs-line>`
              }
            </div>`
      }
      <tgs-section
        .hass=${hass}
        .config=${{ cards: now.cards }}
        .editing=${this.editing}
        @tgs-cards-hidden=${this.cardsHidden}
      ></tgs-section>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }
    </div>`;
  }
}
customElements.define("tgs-group", TangramGroup);

type Card = SectionConfig["cards"][number];

/** How many of the twelve columns a card takes: all of them unless it says so, as Home Assistant's cards. */
export function columnsOf(card: Card): number {
  const columns = "grid_options" in card ? card.grid_options?.columns : undefined;
  return typeof columns === "number" ? Math.min(12, columns) : 12;
}
