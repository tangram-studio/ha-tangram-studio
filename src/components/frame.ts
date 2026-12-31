import { define } from "../define";
import { css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import type {
  BadgeConfig,
  ComponentConfig,
  GroupConfig,
  SectionConfig,
  StackPartConfig,
  StyleConfig,
} from "../schema/components";
import { asItWorks, isActive, stateColor, type Hass } from "../ha/types";
import type { Node } from "../schema/check";
import { inner, Part, shared } from "./base";
import { thatFit, aloneIn, columnsOf } from "./columns";
import { drawsAfter } from "./custom-css";
import { keysOf } from "./made";
import "./nav-bar";
import "./ha-card";
import "./picture";
import "./popup";
import "./tabs";
import { renderComponent } from "./render";
import { cssColor } from "./style";

/** One component as a card: its background, border and design options. */
export class TangramFrame extends Part<ComponentConfig> {
  static override properties = {
    ...Part.properties,
    editing: { type: Boolean },
    given: { attribute: false },
  };
  declare editing: boolean;
  /** What is wrong with it, found by the stack it stands in. */
  declare given: string[] | undefined;
  protected override get reveal(): boolean {
    return this.editing;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // A group shows while anything but its headings does.
    this.toggleAttribute("heading", this.now?.type === "heading");
    this.toggleAttribute("revealed", this.revealed !== undefined);
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        height: 100%;
      }
      /* The editor's own mark, so its corners are not the theme's. */
      :host([revealed]) {
        position: relative;
        outline: 2px dashed var(--secondary-text-color);
        outline-offset: 2px;
        border-radius: 4px;
      }
      /* On the outline's corner, off what the card shows; it says why once it is pointed at. */
      .revealed {
        position: absolute;
        inset-block-start: -10px;
        inset-inline-end: -10px;
        z-index: 2;
        display: flex;
        align-items: center;
        box-sizing: border-box;
        height: 20px;
        padding: 0 3px;
        border-radius: 10px;
        font-size: 12px;
        line-height: 20px;
        white-space: nowrap;
        background: var(--secondary-text-color);
        color: var(--card-background-color, #fff);
      }
      .revealed ha-icon {
        --mdc-icon-size: 14px;
      }
      .revealed .why {
        position: absolute;
        opacity: 0;
        pointer-events: none;
      }
      .revealed:hover .why {
        position: static;
        padding-inline: 4px;
        opacity: 1;
      }
      /* The border is drawn over the card, as a shadow inside an overlay, not as the card's own
         border: a fill shaped by the card's corners (a slider, a tint, artwork) then meets the
         border exactly, where inside a real border its corners would be one border too wide. */
      ha-card {
        --tgs-border-width: var(--tangram-border-width, var(--ha-card-border-width, 1px));
        border-radius: var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
        border-width: 0;
        isolation: isolate;
        background: var(
          --tangram-background,
          var(--ha-card-background, var(--card-background-color))
        );
        box-shadow: var(--tangram-box-shadow, var(--ha-card-box-shadow, none));
        backdrop-filter: var(--tangram-backdrop-filter, var(--ha-card-backdrop-filter, none));
        filter: var(--tangram-filter, none);
        position: relative;
        box-sizing: border-box;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        height: 100%;
        overflow: hidden;
      }
      /* Without a fill and a border there is no card to see: no shadow of one, and no blur. */
      ha-card.bare {
        box-shadow: none;
        backdrop-filter: none;
      }
      /* While it is on, its colour is this element's own, for the shadow alone to take. */
      ha-card.on {
        color: var(--tgs-on-color);
        box-shadow: var(
          --tangram-on-shadow,
          var(--tangram-box-shadow, var(--ha-card-box-shadow, none))
        );
      }
      ha-card.on > * {
        color: var(--primary-text-color);
      }
      @media (prefers-reduced-motion: no-preference) {
        ha-card {
          transition: box-shadow 180ms ease-in-out;
        }
      }
      /* Without a fill to meet the border, what is inside keeps clear of it, where it stands on
         Home Assistant's cards. */
      ha-card.clear {
        padding: var(--tgs-border-width);
      }
      /* A picture is shaped as Home Assistant's camera and picture cards, whatever the theme gives
         other cards, unless the theme shapes pictures too. */
      ha-card:not(.edged)::after,
      .edge {
        content: "";
        position: absolute;
        inset: 0;
        z-index: 10;
        border-radius: inherit;
        box-shadow: inset 0 0 0 var(--tgs-border-width)
          var(--tangram-border-color, var(--ha-card-border-color, var(--divider-color)));
        pointer-events: none;
      }
      /* A stack of parts that each have a card of their own draws none around them. */
      ha-card:has(> tgs-stack[apart]) {
        padding: 0;
        border-radius: 0;
        background: none;
        box-shadow: none;
        backdrop-filter: none;
        filter: none;
        overflow: visible;
      }
      ha-card:has(> tgs-stack[apart])::after,
      ha-card:has(> tgs-stack[apart]) > .edge {
        display: none;
      }
      ha-card.picture {
        --tgs-border-width: var(--tangram-picture-border-width, var(--ha-card-border-width, 1px));
        border-radius: var(--tangram-picture-radius, var(--ha-card-border-radius, 12px));
      }
      /* The system's own few colours draw no shadow, which is what the border is. */
      @media (forced-colors: active) {
        ha-card:not(.edged)::after,
        .edge {
          border: 1px solid CanvasText;
        }
      }
      .plain {
        padding: 8px;
      }
    `,
  ];

  /**
   * A group whose cards are all hidden takes no place, as a hidden card; a stack's parts too, and
   * tabs none of which shows.
   */
  protected override get face(): HTMLElement {
    return this.renderRoot.querySelector<HTMLElement>("ha-card") ?? this;
  }

  /** A badge takes it itself, in its own round shape. */
  protected override get cssFace(): string | undefined {
    const { type } = this.now ?? {};
    return type === "badge" ? undefined : type && NO_CARD.has(type) ? ":host" : "ha-card";
  }

  /**
   * A pop-up and a nav bar stand apart from the frame, fixed to the window: moving it would take them
   * along. A badge moves itself, in its own round shape.
   */
  protected override get moving(): Node {
    const { type } = this.now ?? {};
    return type === "popup" || type === "nav_bar" || type === "badge" ? {} : super.moving;
  }

  protected override offers(): boolean {
    const type = this.now?.type;
    if (type !== "group" && type !== "stack" && type !== "canvas" && type !== "tabs") return true;
    const inside = this.renderRoot?.querySelector?.(`tgs-${type}`) as HTMLElement | null;
    return inside?.hidden !== true;
  }

  private readonly groupHidden = (): void => this.requestUpdate();

  override render() {
    const drawn = this.drawn();
    if (!this.revealed || drawn === nothing) return drawn;
    // Being edited shows what a dashboard would hide: marked, so it is not taken for shown.
    const why = this.revealed;
    return html`${drawn}
      <div class="revealed" title="Hidden on the dashboard (${why}); shown here while editing">
        <ha-icon icon="mdi:eye-off"></ha-icon><span class="why">Hidden: ${why}</span>
      </div>`;
  }

  private drawn() {
    if (!this.hass || !this.now) return nothing;
    const { hass } = this;
    const now = inner(this.now);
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
    // A tab alone, as the Studio starts one: as tabs of one tab.
    if (now.type === "tab") {
      return html`<tgs-tabs
        .hass=${hass}
        .config=${{ type: "tabs", tabs: [now] }}
        .editing=${this.editing}
      ></tgs-tabs>`;
    }
    if (now.type === "tabs") {
      return html`<tgs-tabs
        .hass=${hass}
        .config=${now}
        .editing=${this.editing}
        @tgs-hidden=${this.groupHidden}
      ></tgs-tabs>`;
    }
    if (now.type === "nav_bar") {
      return html`<tgs-nav-bar
        .hass=${hass}
        .config=${now}
        .editing=${this.editing}
      ></tgs-nav-bar>`;
    }
    if (now.type === "popup") {
      // With its style and theme: its dialog is drawn outside this frame, and needs them itself.
      return html`<tgs-popup
        .hass=${hass}
        .config=${this.now}
        .editing=${this.editing}
      ></tgs-popup>`;
    }
    if (now.type === "ha_card") {
      return html`<tgs-ha-card .hass=${hass} .config=${now}></tgs-ha-card>`;
    }
    // Badges and headings stand on the view's background, not on a card.
    if (now.type === "badge") {
      const { animation, change_animation, css } = this.now as BadgeConfig;
      return renderComponent(hass, { ...now, animation, change_animation, css }, this.problems);
    }
    if (now.type === "badges" || now.type === "heading") {
      return renderComponent(hass, now, this.problems);
    }
    if (now.type === "picture") {
      const edge = drawsAfter((this.now as { css?: string }).css);
      return html`<ha-card class="picture ${edge ? "edged" : ""}">
        <tgs-picture .hass=${hass} .config=${now}></tgs-picture
        >${edge ? html`<div class="edge"></div>` : nothing}
      </ha-card>`;
    }
    const filled =
      now.type === "button" ||
      now.type === "slider" ||
      now.type === "list" ||
      now.type === "stack" ||
      now.type === "canvas" ||
      now.type === "graph";
    // What the computed options got wrong is said by whoever draws them; here, that is us.
    const content: TemplateResult = renderComponent(hass, now, [
      ...(this.given ?? []),
      ...this.problems,
    ]);
    const drawn = filled ? content : html`<div class="plain">${content}</div>`;
    const bare = isBare(this.now.style);
    const edge = drawsAfter((this.now as { css?: string }).css);
    const on = bare ? undefined : onColor(hass, now);
    return html`<ha-card
      class="${fills(now) ? "" : "clear"} ${on ? "on" : ""} ${bare ? "bare" : ""} ${edge ? "edged" : ""}"
      style=${on ? `--tgs-on-color: ${on}` : nothing}
      @tgs-hidden=${now.type === "stack" || now.type === "canvas" ? this.groupHidden : nothing}
    >
      ${drawn}${edge ? html`<div class="edge"></div>` : nothing}
    </ha-card>`;
  }
}
define("tgs-frame", TangramFrame);

/**
 * The colour of what is on in a card: its entity's, or that of the first of its parts that is on. A
 * part with conditions of its own may not show, so it does not count.
 */
function onColor(hass: Hass, config: ComponentConfig | StackPartConfig): string | undefined {
  if (config.type === "stack") {
    for (const part of config.parts) {
      const { hidden, visibility, frame } = part as Partial<
        Record<"hidden" | "visibility" | "frame", unknown>
      >;
      const color = hidden || visibility || frame ? undefined : onColor(hass, part);
      if (color) return color;
    }
    return undefined;
  }
  if ((config.type !== "button" && config.type !== "slider") || !config.entity) return undefined;
  const entity = asItWorks(hass.states[config.entity]);
  const action = entity?.attributes.hvac_action;
  // A thermostat that waits is on, but does nothing.
  if (!isActive(entity) || action === "idle" || action === "off") return undefined;
  const color = "color" in config ? config.color : undefined;
  return typeof color === "string" ? cssColor(color) : stateColor(entity);
}

/** What the frame draws no card around, as it brings its own or stands on the view itself. */
const NO_CARD: ReadonlySet<string> = new Set([
  "section",
  "group",
  "tab",
  "tabs",
  "nav_bar",
  "popup",
  "ha_card",
  "badges",
  "heading",
]);

/** Whether a style takes away all that makes a card one, and gives it no shadow of its own. */
const isBare = (style: StyleConfig | undefined): boolean =>
  (style?.background === "transparent" || style?.background === "none") &&
  parseFloat(String(style.border_width)) === 0 &&
  style.box_shadow === undefined;

/** Whether it, or a part of it, can colour the card up to its edges. */
const fills = (config: ComponentConfig | StackPartConfig): boolean =>
  config.type === "stack"
    ? config.parts.some(fills)
    : config.type === "canvas" ||
      config.type === "button" ||
      config.type === "slider" ||
      config.type === "picture";

/** Cards on the same twelve columns as a section of a dashboard. */
export class TangramSection extends Part<Omit<SectionConfig, "type">> {
  static override properties = {
    ...Part.properties,
    editing: { type: Boolean },
    columns: { type: Number },
    least: { type: Number },
    room: { state: true },
  };
  declare editing: boolean;
  /** How many cards stand side by side where they do not say their width. */
  declare columns: number | undefined;
  /** How narrow one may become, in px, before fewer stand side by side. */
  declare least: number | undefined;
  /** How many there is room for. */
  declare room: number | undefined;

  /** Told after layout and before anything is painted, so that no other number is ever seen. */
  private readonly sized = new ResizeObserver(([entry]) => {
    const grid = entry?.target as HTMLElement | undefined;
    const width = grid?.clientWidth;
    if (!grid || !width || !this.least) return;
    const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    this.room = thatFit(this.columns ?? 1, width, this.least, gap);
  });

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    // Asked again with what it is now.
    if (changed.has("columns") || changed.has("least")) this.watched = undefined;
  }

  private watched: Element | undefined;
  private watch(): void {
    const grid = this.least ? (this.renderRoot.querySelector(".grid") ?? undefined) : undefined;
    if (!this.least) this.room = undefined;
    if (grid === this.watched) return;
    this.watched = grid;
    this.sized.disconnect();
    if (grid) this.sized.observe(grid);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hasUpdated) this.watch();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sized.disconnect();
    this.watched = undefined;
  }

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
      tgs-nav-bar.shown {
        margin-top: var(--ha-section-grid-row-gap, 8px);
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  /** Whether any of its cards but the headings shows (or it has none but headings). */
  get showsAny(): boolean {
    const frames = [...(this.renderRoot?.querySelectorAll?.(".grid > tgs-frame") ?? [])].filter(
      (frame) => !frame.hasAttribute("heading"),
    );
    return frames.length === 0 || frames.some((frame) => !(frame as HTMLElement).hidden);
  }

  private showed = true;
  /** Cards that come and go can change whether any shows, without one of them hiding. */
  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    this.watch();
    if (this.showed === this.showsAny) return;
    this.showed = this.showsAny;
    this.dispatchEvent(new CustomEvent("tgs-cards-hidden"));
  }

  private readonly cardHidden = (event: Event): void => {
    if ((event.target as HTMLElement).localName !== "tgs-frame") return;
    this.dispatchEvent(new CustomEvent("tgs-cards-hidden"));
  };

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { cards } = this.now;
    // A pop-up or a nav bar takes no place: it is shown in place only while being edited, under
    // the grid.
    const apart = (type: string) => type === "popup" || type === "nav_bar";
    const popups = cards.filter((card) => card.type === "popup");
    const placed = cards.filter((card) => !apart(card.type));
    const keys = keysOf(placed);
    const beside = this.room ?? this.columns;
    const alone = aloneIn(placed, beside);
    const navBars = cards.filter((card) => card.type === "nav_bar");
    return html`<div class="grid" @tgs-hidden=${this.cardHidden}>
        ${repeat(
          placed,
          (_, index) => keys[index],
          (card, index) =>
            html`<tgs-frame
              style=${placeOf(card, alone.has(index) ? 1 : beside)}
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
      ${navBars.map(
        (card) =>
          html`<tgs-nav-bar
            class=${this.editing ? "shown" : ""}
            .hass=${this.hass}
            .config=${card}
            .editing=${this.editing}
          ></tgs-nav-bar>`,
      )}
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
define("tgs-section", TangramSection);

/**
 * Cards on twelve columns of their own, standing on the view as a vertical stack does; a heading
 * among them is its title.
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
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  /** Nothing to show while every card but its headings is hidden: then it takes no place, headings and all. */
  protected override offers(): boolean {
    const section = this.renderRoot?.querySelector?.("tgs-section") as TangramSection | null;
    return section?.showsAny ?? true;
  }

  private readonly cardsHidden = (): void => this.requestUpdate();

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    return html`<div>
      <tgs-section
        .hass=${hass}
        .config=${{ cards: now.cards }}
        .columns=${now.columns}
        .least=${now.min_width}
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
define("tgs-group", TangramGroup);

type Card = SectionConfig["cards"][number];

/** Its place on the grid: its columns, and as tall as Home Assistant draws that many rows. */
export function placeOf(card: Card, sideBySide?: number): string {
  const width = `grid-column: span ${columnsOf(card, sideBySide)}`;
  const rows = "grid_options" in card ? card.grid_options?.rows : undefined;
  if (typeof rows !== "number") return width;
  const gap = "var(--ha-section-grid-row-gap, 8px)";
  return `${width}; height: calc(${rows} * (var(--ha-section-grid-row-height, 56px) + ${gap}) - ${gap})`;
}
