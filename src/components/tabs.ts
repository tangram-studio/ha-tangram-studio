// Tabs: cards split into tabs, one tab's cards shown at a time. Each tab's button is a part of its
// own, so its `visibility` and `hidden` are worked out as any part's; its cards are a group's. A
// tab's cards are drawn the first time it is shown, then kept, so a view opens as fast as with its
// first tab alone. The bar follows the WAI-ARIA tabs pattern: arrows, Home and End move along it.
import { define } from "../define";
import { css, html, nothing, unsafeCSS, type PropertyValues } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import type { TabConfig, TabsConfig } from "../schema/components";
import { Part, shared } from "./base";
import { legibleOn } from "./near-colour";
import { cssColor } from "./style";
import {
  SHOW_TABS,
  nextShown,
  shownTab,
  slugOf,
  storageKey,
  swipeOf,
  tabInHash,
  tabKey,
} from "./tabs-model";
import "./icon";

const PLACE_EVENTS = ["location-changed", "popstate", "hashchange"];

/** A tab's button: its icon and name. The tabs card around it makes it a tab for assistive tech. */
export class TangramTab extends Part<TabConfig> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;
  protected override get reveal(): boolean {
    return this.editing;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-width: 0;
        --mdc-icon-size: 20px;
      }
      :host([hidden]) {
        display: none;
      }
      /* In the tab's colour: white on the tab picked, as Home Assistant's segmented control. */
      tgs-icon {
        flex: none;
        color: inherit;
      }
      .name {
        min-width: 0;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .revealed {
        opacity: 0.6;
        font-style: italic;
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { name, icon, icon_badge } = this.now;
    const why = this.revealed;
    return html`${
        icon
          ? html`<tgs-icon
              .hass=${this.hass}
              .config=${{ icon, badge: icon_badge, state_color: false }}
            ></tgs-icon>`
          : nothing
      }<span class="name ${why ? "revealed" : ""}" title=${why ? `Hidden: ${why}` : nothing}
        >${name}</span
      >`;
  }
}
define("tgs-tab", TangramTab);

/** The tabs card: its bar, and the cards of the tabs shown so far. */
export class TangramTabs extends Part<TabsConfig> {
  static override properties = {
    ...Part.properties,
    editing: { type: Boolean },
    picked: { state: true },
  };
  declare editing: boolean;
  /** The name of the tab picked here, or by the address or the browser's storage. */
  declare picked: string | undefined;
  /** The tabs whose cards were drawn, by name: they are kept while others are shown. */
  private readonly opened = new Set<string>();
  /** Picked by hand: only then does the change fade in. */
  private moved = false;
  private touch: { x: number; y: number } | undefined;
  private restored = false;

  static override styles = [
    shared,
    css`
      :host {
        display: flex;
        flex-direction: column;
        gap: var(--ha-section-grid-row-gap, 8px);
      }
      :host([position="bottom"]) {
        flex-direction: column-reverse;
      }
      [role="tablist"] {
        display: flex;
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
        font-weight: var(--ha-font-weight-medium, 500);
        color: var(--primary-text-color);
        user-select: none;
        -webkit-tap-highlight-color: transparent;
      }
      [role="tab"] {
        position: relative;
        flex: 1 1 0;
        min-width: 0;
        box-sizing: border-box;
        padding: 0 12px;
        cursor: pointer;
        z-index: 0;
      }
      /* In the text's colour, which reads on the tab's fill, and inside, where the bar cuts nothing. */
      [role="tab"]:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: -4px;
      }
      /* Home Assistant's segmented control, as its tile card's features draw it. */
      .segmented {
        position: relative;
        height: var(--tangram-tabs-height, var(--feature-height, 42px));
        border-radius: var(--tangram-tabs-radius, var(--feature-border-radius, 12px));
        box-sizing: border-box;
        border: var(--tangram-tabs-border-width, 0px) solid
          var(--tangram-border-color, var(--divider-color));
        isolation: isolate;
      }
      .segmented::before {
        content: "";
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--tangram-tabs-background, var(--disabled-color));
        opacity: 0.2;
      }
      .segmented [role="tab"] {
        /* Even with the bar's own corners, inside its line. */
        border-radius: calc(
          var(--tangram-tabs-radius, var(--feature-border-radius, 12px)) - var(
              --tangram-tabs-border-width,
              0px
            )
        );
      }
      .segmented [role="tab"]::before {
        content: "";
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--tgs-tab-color);
        opacity: 0;
        transition:
          background-color 0.18s ease-in-out,
          opacity 80ms ease-in-out;
      }
      .segmented [role="tab"]:hover::before {
        opacity: 0.2;
      }
      /* White, as Home Assistant's, and dark on a light colour. */
      .segmented [role="tab"][aria-selected="true"] {
        color: #fff;
        color: ${unsafeCSS(legibleOn("var(--tgs-tab-color)", undefined, "0.6"))};
      }
      .segmented [role="tab"][aria-selected="true"]::before {
        opacity: 1;
      }
      /* Home Assistant's tab bar, as in its dialogs: the picked tab underlined. */
      .underline {
        box-sizing: border-box;
        height: var(--tangram-tabs-height, 48px);
        border-bottom: 1px solid var(--divider-color);
      }
      .underline [role="tab"] {
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
        transition: color 0.18s ease-in-out;
      }
      .underline [role="tab"]::after {
        content: "";
        position: absolute;
        inset: auto 0 -1px;
        height: 2px;
        background: var(--tgs-tab-color);
        transform: scaleX(0);
        transition: transform 0.18s ease-in-out;
      }
      .underline [role="tab"][aria-selected="true"] {
        color: var(--tgs-tab-color);
      }
      .underline [role="tab"][aria-selected="true"]::after {
        transform: none;
      }
      [role="tabpanel"][hidden] {
        display: none;
      }
      .moved [role="tabpanel"] {
        animation: tgs-tab-in 0.15s ease-out;
      }
      @keyframes tgs-tab-in {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .moved [role="tabpanel"] {
          animation: none;
        }
        [role="tab"],
        [role="tab"]::before,
        [role="tab"]::after {
          transition: none;
        }
      }
      /* Fills are taken away: an outline stands for them, and the highlight for what is on. */
      @media (forced-colors: active) {
        .segmented::before {
          border: 1px solid ButtonBorder;
          opacity: 1;
        }
        [role="tab"]::before,
        [role="tab"]::after {
          forced-color-adjust: none;
        }
        .segmented [role="tab"]::before,
        .underline [role="tab"]::after {
          background: Highlight;
        }
        .segmented [role="tab"][aria-selected="true"] {
          forced-color-adjust: none;
          color: HighlightText;
        }
      }
      .problems {
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    for (const name of PLACE_EVENTS) window.addEventListener(name, this.placeChanged);
    window.addEventListener(SHOW_TABS, this.shown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const name of PLACE_EVENTS) window.removeEventListener(name, this.placeChanged);
    window.removeEventListener(SHOW_TABS, this.shown);
  }

  /** In the Studio, a part selected in a tab shows that tab. */
  private readonly shown = (event: Event): void => {
    if (!this.editing) return;
    const names = (event as CustomEvent<string[]>).detail;
    const index = this.names.findIndex((name) => names.includes(name));
    if (index >= 0 && this.names[index] !== this.picked) this.pick(index);
  };

  private get names(): string[] {
    return (this.now?.tabs ?? []).map(tabKey);
  }

  /** Whether each tab shows: a tab whose conditions do not hold has hidden its button. */
  private get shows(): boolean[] {
    const buttons = [...(this.renderRoot?.querySelectorAll?.("tgs-tab") ?? [])] as HTMLElement[];
    return this.names.map((_, index) => buttons[index]?.hidden !== true);
  }

  /** With no tab to show, it takes no place. */
  protected override offers(): boolean {
    return !this.now?.tabs?.length || this.shows.includes(true);
  }

  private readonly placeChanged = (): void => {
    if (this.now?.remember !== "url") return;
    const named = tabInHash(this.names, location.hash);
    if (named !== undefined && named !== this.picked) {
      this.moved = true;
      this.picked = named;
    }
  };

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    this.toggleAttribute("position", false);
    if (this.now?.position === "bottom") this.setAttribute("position", "bottom");
    if (!this.restored && this.now) {
      this.restored = true;
      this.picked = this.remembered();
    }
  }

  /** The tab the address or the browser remembers, if it is told to. */
  private remembered(): string | undefined {
    const { remember } = this.now;
    if (remember === "url") return tabInHash(this.names, location.hash);
    if (remember === "browser") {
      try {
        const name = localStorage.getItem(storageKey(location.pathname, this.names)) ?? undefined;
        return name !== undefined && this.names.includes(name) ? name : undefined;
      } catch {
        return undefined;
      }
    }
    return undefined;
  }

  private pick(index: number, focus = false): void {
    const name = this.names[index];
    if (name === undefined) return;
    this.moved = true;
    this.picked = name;
    // Being edited, a pick is not kept: it would change the address or the storage of the view.
    if (!this.editing) this.keep(name);
    if (focus) {
      void this.updateComplete.then(() =>
        (this.renderRoot.querySelector(`#tab-${index}`) as HTMLElement | null)?.focus(),
      );
    }
  }

  private keep(name: string): void {
    const { remember } = this.now;
    if (remember === "url") {
      const hash = `#${slugOf(name)}`;
      if (location.hash !== hash) history.replaceState(history.state, "", hash);
    } else if (remember === "browser") {
      try {
        localStorage.setItem(storageKey(location.pathname, this.names), name);
      } catch {
        // Storage refused (a private window): the tab is simply not remembered.
      }
    }
  }

  private readonly keyed = (event: KeyboardEvent): void => {
    const shows = this.shows;
    const at = shownTab(this.names, shows, this.picked, this.now.default);
    const rtl = getComputedStyle(this).direction === "rtl";
    const step =
      event.key === "ArrowRight" ? (rtl ? -1 : 1) : event.key === "ArrowLeft" ? (rtl ? 1 : -1) : 0;
    let next: number | undefined;
    if (step) next = nextShown(shows, at, step);
    else if (event.key === "Home") next = shows.indexOf(true);
    else if (event.key === "End") next = shows.lastIndexOf(true);
    if (next === undefined || next < 0) return;
    event.preventDefault();
    this.pick(next, true);
  };

  private readonly touched = (event: TouchEvent): void => {
    const touch = event.touches[0];
    // A slider, or anything else that is dragged sideways, keeps its own swipe.
    const dragged = event
      .composedPath()
      .some(
        (node) =>
          node instanceof HTMLElement &&
          (node.localName === "tgs-slider" ||
            node.localName === "input" ||
            node.localName.startsWith("ha-control-")),
      );
    this.touch =
      touch && event.touches.length === 1 && !dragged
        ? { x: touch.clientX, y: touch.clientY }
        : undefined;
  };

  private readonly lifted = (event: TouchEvent): void => {
    const start = this.touch;
    const touch = event.changedTouches[0];
    this.touch = undefined;
    if (!start || !touch) return;
    const step = swipeOf(touch.clientX - start.x, touch.clientY - start.y);
    if (!step) return;
    const shows = this.shows;
    const at = shownTab(this.names, shows, this.picked, this.now.default);
    const rtl = getComputedStyle(this).direction === "rtl";
    const next = nextShown(shows, at, rtl ? -step : step);
    if (next !== at) this.pick(next);
  };

  private readonly tabHidden = (event: Event): void => {
    if ((event.target as HTMLElement).localName === "tgs-tab") this.requestUpdate();
  };

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { tabs, tabs_style = "segmented", swipe } = this.now;
    const current = shownTab(this.names, this.shows, this.picked, this.now.default);
    const name = this.names[current];
    if (name !== undefined) this.opened.add(name);
    const moved = this.moved;
    this.moved = false;
    return html`<div
        class=${tabs_style}
        role="tablist"
        aria-label=${tabs.map((tab) => tab.name).join(", ")}
        @keydown=${this.keyed}
        @tgs-hidden=${this.tabHidden}
      >
        ${repeat(
          tabs,
          (_, index) => index,
          (tab, index) =>
            html`<tgs-tab
              role="tab"
              id="tab-${index}"
              aria-controls="panel-${index}"
              aria-selected=${index === current ? "true" : "false"}
              tabindex=${index === current ? "0" : "-1"}
              style=${styleMap({
                "--tgs-tab-color": tab.color
                  ? cssColor(tab.color)
                  : "var(--tangram-tabs-selected-color, var(--tangram-active-color, var(--primary-color)))",
              })}
              .hass=${this.hass}
              .config=${tab}
              .editing=${this.editing}
              @click=${() => this.pick(index)}
            ></tgs-tab>`,
        )}
      </div>
      <div
        class="panels ${moved ? "moved" : ""}"
        @touchstart=${swipe ? this.touched : nothing}
        @touchend=${swipe ? this.lifted : nothing}
      >
        ${repeat(
          tabs,
          (_, index) => index,
          (tab, index) =>
            this.opened.has(tabKey(tab))
              ? html`<div
                  role="tabpanel"
                  id="panel-${index}"
                  aria-labelledby="tab-${index}"
                  ?hidden=${index !== current}
                >
                  <tgs-group
                    .hass=${this.hass}
                    .config=${{ cards: tab.cards ?? [] }}
                    .editing=${this.editing}
                  ></tgs-group>
                </div>`
              : nothing,
        )}
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
define("tgs-tabs", TangramTabs);
