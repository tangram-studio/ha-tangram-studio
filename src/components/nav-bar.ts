// The nav bar (S10): a bar of badges fixed to the bottom of the view, which navigate or open
// pop-ups, marking the one where the page is. The card itself takes no place in the grid; the bar
// is drawn inside the `home-assistant` element (as pop-ups are, so its badges' actions reach Home
// Assistant), beside the sidebar: it takes the left edge and width of the view (`hui-view`,
// measured in 2026.11.2), and pads the view's bottom so the last cards are not under it.
import { appRoot, isView } from "../ha/adapters/app-root";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import type { NavBarConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./badge";
import { currentOf, ordered } from "./nav-bar-model";

const PLACE_EVENTS = ["location-changed", "popstate", "hashchange"];

/** The badges as a navigation landmark, the current one marked. */
class NavBarBadges extends LitElement {
  static override properties = { hass: { attribute: false }, config: { attribute: false } };
  declare hass: Hass;
  declare config: NavBarConfig;

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      nav {
        display: flex;
        justify-content: center;
        min-width: 0;
      }
      /* Narrower than its badges, it scrolls sideways instead of widening what holds it. */
      ul {
        min-width: 0;
        display: flex;
        gap: 8px;
        margin: 0;
        padding: 8px;
        list-style: none;
        max-width: 100%;
        box-sizing: border-box;
        overflow-x: auto;
        scrollbar-width: thin;
        border-radius: calc(var(--tangram-badge-radius, var(--ha-badge-border-radius, 18px)) + 8px);
        background: var(--tangram-nav-bar-background, var(--card-background-color, #fff));
        box-shadow: var(--tangram-nav-bar-shadow, 0 2px 12px rgb(0 0 0 / 20%));
      }
      li {
        flex: none;
        display: flex;
      }
      li[aria-current] tgs-badge {
        --tangram-badge-background: color-mix(
          in srgb,
          var(--primary-color) 20%,
          var(--card-background-color, #fff)
        );
        --tangram-badge-border-color: var(--primary-color);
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

  private readonly moved = (): void => this.requestUpdate();

  override render() {
    if (!this.hass || !this.config) return nothing;
    const { highlight = "current", order, badges } = this.config;
    return html`<nav aria-label="Navigation">
      <ul>
        ${ordered(badges, order, this.hass).map((badge) => {
          const current =
            highlight === "current" ? currentOf(badge.tap_action, location) : undefined;
          return html`<li aria-current=${current ?? nothing}>
            <tgs-badge .hass=${this.hass} .config=${badge}></tgs-badge>
          </li>`;
        })}
      </ul>
    </nav>`;
  }
}
customElements.define("tgs-nav-bar-badges", NavBarBadges);

/** The bar fixed to the bottom of the view. */
class NavBarPinned extends LitElement {
  static override properties = { hass: { attribute: false }, config: { attribute: false } };
  declare hass: Hass;
  declare config: NavBarConfig;

  static override styles = css`
    :host {
      position: fixed;
      bottom: 0;
      z-index: 4;
      box-sizing: border-box;
      padding: 0 8px calc(8px + env(safe-area-inset-bottom));
      pointer-events: none;
    }
    tgs-nav-bar-badges {
      pointer-events: auto;
    }
  `;

  override render() {
    return html`<tgs-nav-bar-badges
      .hass=${this.hass}
      .config=${this.config}
    ></tgs-nav-bar-badges>`;
  }
}
customElements.define("tgs-nav-bar-pinned", NavBarPinned);

/** The nav bars on the page, in the order they came; only the first draws its bar. */
const navBars = new Set<TangramNavBar>();
const drawing = (): TangramNavBar | undefined => navBars.values().next().value;

/** The nearest ancestor across shadow roots that passes `test`. */
function above(from: Element, test: (element: Element) => boolean): Element | undefined {
  for (let at: Element | null = from; at;) {
    if (test(at)) return at;
    at = at.parentElement ?? ((at.getRootNode() as ShadowRoot).host || null);
  }
  return undefined;
}

/**
 * A nav bar on a dashboard. While the dashboard is being edited, and in the Studio, it is drawn in
 * place; otherwise its bar is fixed to the bottom of the view.
 */
export class TangramNavBar extends Part<NavBarConfig> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;
  private bar: NavBarPinned | undefined;
  private view: HTMLElement | undefined;
  private sizes: ResizeObserver | undefined;

  protected override get reveal(): boolean {
    return this.editing;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .note {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    navBars.add(this);
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.takeDown();
    const was = drawing() === this;
    navBars.delete(this);
    // The next one, if any, draws now.
    if (was) drawing()?.requestUpdate();
  }

  /** The bar is given every new `hass`, whatever this part itself reads. */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has("hass") && this.bar) this.bar.hass = this.hass;
    return super.shouldUpdate(changed);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.editing || drawing() !== this || this.hidden || !this.hass || !this.now) {
      this.takeDown();
      return;
    }
    if (!this.bar) this.putUp();
    if (this.bar) {
      this.bar.hass = this.hass;
      this.bar.config = this.now;
    }
  }

  override render() {
    if (!this.hass || !this.now || !this.editing) return nothing;
    return html`<tgs-nav-bar-badges .hass=${this.hass} .config=${this.now}></tgs-nav-bar-badges> ${
        drawing() !== this
          ? html`<p class="note">Another nav bar is on this page; only one is drawn.</p>`
          : html`<p class="note">Fixed to the bottom of the view outside the editor.</p>`
      }`;
  }

  private putUp(): void {
    const bar = document.createElement("tgs-nav-bar-pinned") as NavBarPinned;
    bar.dir = document.documentElement.dir || "ltr";
    appRoot().append(bar);
    this.bar = bar;
    this.view = above(this, isView) as HTMLElement | undefined;
    this.sizes = new ResizeObserver(this.fit);
    this.sizes.observe(bar);
    if (this.view) this.sizes.observe(this.view);
    addEventListener("resize", this.fit);
    this.fit();
  }

  private takeDown(): void {
    if (!this.bar) return;
    this.sizes?.disconnect();
    this.sizes = undefined;
    removeEventListener("resize", this.fit);
    this.bar.remove();
    this.bar = undefined;
    if (this.view) this.view.style.paddingBottom = "";
    this.view = undefined;
    document.documentElement.style.scrollPaddingBottom = "";
  }

  /** Beside the sidebar, as wide as the view; the view leaves room for it at its end. */
  private readonly fit = (): void => {
    const { bar, view } = this;
    if (!bar) return;
    const box = view?.getBoundingClientRect();
    bar.style.left = `${box ? box.left : 0}px`;
    bar.style.width = box ? `${box.width}px` : "100%";
    const height = `${bar.getBoundingClientRect().height}px`;
    if (view) view.style.paddingBottom = height;
    // What gets focus is scrolled above the bar, not behind it (WCAG 2.4.11).
    document.documentElement.style.scrollPaddingBottom = height;
  };
}
customElements.define("tgs-nav-bar", TangramNavBar);
