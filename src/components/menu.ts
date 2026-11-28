import { css, html, nothing } from "lit";
import { runAction } from "../ha/actions";
import type { MenuOptions } from "../schema/components";
import { Part, shared } from "./base";
import { menuItems, type MenuItem } from "./menu-model";
import { entityName } from "./text";

const GAP = 4;

/** A list to choose from, shown above everything else next to what opened it. */
export class TangramMenu extends Part<{
  entity?: string | undefined;
  name?: string | undefined;
  menu: MenuOptions;
}> {
  static override styles = [
    shared,
    css`
      :host {
        display: contents;
      }
      [popover] {
        position: fixed;
        inset: auto;
        margin: 0;
        box-sizing: border-box;
        min-width: 160px;
        max-width: min(320px, calc(100vw - 16px));
        max-height: min(400px, calc(100vh - 16px));
        padding: 6px;
        overflow: auto;
        overscroll-behavior: contain;
        border: 1px solid var(--tangram-menu-border-color, var(--divider-color));
        border-radius: var(--tangram-menu-radius, 14px);
        background: var(--tangram-menu-background, var(--card-background-color, #fff));
        color: var(--primary-text-color);
        box-shadow: 0 6px 24px rgb(0 0 0 / 25%);
        pointer-events: auto;
        text-align: start;
      }
      button {
        display: flex;
        align-items: center;
        gap: 10px;
        width: 100%;
        min-height: 44px;
        padding: 6px 12px;
        border: 0;
        border-radius: 10px;
        background: none;
        color: inherit;
        font: inherit;
        font-size: 14px;
        text-align: start;
        cursor: pointer;
        --mdc-icon-size: 20px;
      }
      button:hover {
        background: var(--tgs-surface);
      }
      button:focus-visible {
        outline-offset: -2px;
      }
      button[aria-checked="true"] {
        background: var(
          --tangram-menu-selected-color,
          color-mix(in srgb, var(--primary-color) 18%, transparent)
        );
        font-weight: 600;
      }
      span {
        overflow-wrap: anywhere;
      }
    `,
  ];

  private closedAt = 0;
  private opener: HTMLElement | undefined;

  private get popup(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>("[popover]");
  }

  /** Opens next to `anchor`; a second press on it closes the list again. */
  open(anchor: HTMLElement): void {
    if (Date.now() - this.closedAt < 300) return;
    this.opener = anchor;
    // After the press has ended, or the browser would count it as a press outside the list.
    window.setTimeout(() => {
      const { popup } = this;
      // The same press may just have closed it.
      if (Date.now() - this.closedAt < 300) return;
      if (!popup?.isConnected || popup.matches(":popover-open") || !this.items().length) return;
      popup.showPopover();
      this.place(popup, anchor.getBoundingClientRect());
      (popup.querySelector<HTMLElement>('[aria-checked="true"]') ?? this.buttons()[0])?.focus();
    });
  }

  private place(popup: HTMLElement, anchor: DOMRect): void {
    const { offsetWidth: width, offsetHeight: height } = popup;
    const left = Math.min(Math.max(8, anchor.right - width), window.innerWidth - width - 8);
    const below = anchor.bottom + GAP;
    const top = below + height <= window.innerHeight - 8 ? below : anchor.top - GAP - height;
    popup.style.left = `${left}px`;
    popup.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
  }

  private items(): MenuItem[] {
    return menuItems(this.hass, this.now.entity, this.now.menu);
  }

  private buttons(): HTMLElement[] {
    return [...this.renderRoot.querySelectorAll<HTMLElement>("button")];
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    return html`<div
      popover="auto"
      role="menu"
      aria-label=${entityName(this.hass, this.now.entity, this.now.name) || "Options"}
      @beforetoggle=${this.toggled}
      @keydown=${this.key}
    >
      ${this.items().map(
        (item) =>
          html`<button
            role=${item.action ? "menuitem" : "menuitemradio"}
            aria-checked=${item.action ? nothing : String(item.selected)}
            @click=${() => this.choose(item)}
          >
            ${item.icon ? html`<ha-icon aria-hidden="true" .icon=${item.icon}></ha-icon>` : nothing}
            <span>${item.label}</span>
          </button>`,
      )}
    </div>`;
  }

  private readonly toggled = (event: Event): void => {
    if ((event as ToggleEvent).newState === "closed") this.closedAt = Date.now();
  };

  private readonly key = (event: KeyboardEvent): void => {
    const buttons = this.buttons();
    const at = buttons.findIndex((button) => button.matches(":focus"));
    const next = {
      ArrowDown: (at + 1) % buttons.length,
      ArrowUp: (at - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[next]?.focus();
  };

  private choose(item: MenuItem): void {
    this.popup?.hidePopover();
    this.opener?.focus();
    if (item.action) {
      runAction(this, { entity: this.now.entity, tap_action: item.action }, "tap");
    } else if (item.call && !item.selected) {
      const { domain, service, data } = item.call;
      this.hass.callService(domain, service, data).catch(() => undefined);
    }
  }
}
customElements.define("tgs-menu", TangramMenu);
