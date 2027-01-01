import { define } from "../define";
import { css, html, nothing } from "lit";
import { runAction } from "../ha/actions";
import { withCode } from "./alarm-code";
import type { MenuOptions } from "../schema/components";
import { Part, shared } from "./base";
import { menuItems, type MenuItem } from "./menu-model";
import type { ServiceCall } from "./slider-model";
import { entityName } from "./text";

const GAP = 4;
/** Kept free between a list and the screen's edge. */
const EDGE = 8;
/** A pause this long between letters starts another name. */
const TYPING_MS = 700;

/** A list shown above everything else next to what opened it: the menu, and a part's actions. */
export const menuStyles = css`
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
    max-height: min(440px, calc(100vh - 16px));
    padding: 6px;
    overflow: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
    border: 1px solid var(--tangram-menu-border-color, var(--divider-color));
    border-radius: var(--tangram-menu-radius, 14px);
    background: var(--tangram-menu-background, var(--card-background-color, #fff));
    /* On a filled card, not the text made to read over the fill: the list has its own background. */
    color: var(--tgs-plain-text, var(--primary-text-color));
    box-shadow: 0 6px 24px rgb(0 0 0 / 25%);
    backdrop-filter: var(--tangram-backdrop-filter, none);
    filter: var(--tangram-filter, none);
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
`;

/**
 * Puts a list beside what opened it: below if it fits there, or else above. Where it fits on neither
 * side, it takes the one with more room and scrolls, rather than cover what opened it.
 */
export function placeNear(popup: HTMLElement, anchor: DOMRect): void {
  popup.style.maxHeight = "";
  const below = window.innerHeight - EDGE - (anchor.bottom + GAP);
  const above = anchor.top - GAP - EDGE;
  const under = popup.offsetHeight <= below || below >= above;
  const room = under ? below : above;
  if (popup.offsetHeight > room) popup.style.maxHeight = `${Math.max(0, room)}px`;
  const { offsetWidth: width, offsetHeight: height } = popup;
  const left = Math.min(Math.max(EDGE, anchor.right - width), window.innerWidth - width - EDGE);
  const top = under ? anchor.bottom + GAP : anchor.top - GAP - height;
  popup.style.left = `${left}px`;
  popup.style.top = `${Math.max(EDGE, Math.min(top, window.innerHeight - height - EDGE))}px`;
}

/** What has been typed towards a choice's name, until a pause. */
let typed = "";
let typedAt = -Infinity;

/**
 * The keys of a list to choose from, as the WAI-ARIA menu pattern has them: arrows, Home and End
 * move, a letter goes to the next choice that starts with it, and Tab closes the list.
 */
export function menuKey(event: KeyboardEvent, buttons: HTMLElement[], close: () => void): void {
  if (event.key === "Tab") return close();
  const at = buttons.findIndex((button) => button.matches(":focus"));
  let next = {
    ArrowDown: (at + 1) % buttons.length,
    ArrowUp: (at - 1 + buttons.length) % buttons.length,
    Home: 0,
    End: buttons.length - 1,
  }[event.key];
  const modified = event.ctrlKey || event.metaKey || event.altKey;
  // Space picks, unless it is inside a name being typed.
  if (event.key === " " && event.timeStamp - typedAt > TYPING_MS) return;
  if (next === undefined && event.key.length === 1 && !modified) {
    if (event.timeStamp - typedAt > TYPING_MS) typed = "";
    typedAt = event.timeStamp;
    typed += event.key.toLowerCase();
    // The same letter again goes on to the next one with it.
    const same = [...typed].every((letter) => letter === typed[0]);
    const wanted = same ? typed[0]! : typed;
    const from = same ? at + 1 : Math.max(0, at);
    next = buttons
      .map((_, i) => (from + i) % buttons.length)
      .find((i) => (buttons[i]!.textContent ?? "").trim().toLowerCase().startsWith(wanted));
    event.preventDefault();
  }
  if (next === undefined) return;
  event.preventDefault();
  buttons[next]?.focus();
}

/** Where focus was in a part when a list opened from it, to go back to when the list closes. */
export function focusedIn(element: Element): HTMLElement | undefined {
  const root = element.getRootNode();
  const active = root instanceof ShadowRoot || root instanceof Document ? root.activeElement : null;
  return active instanceof HTMLElement ? active : undefined;
}

/**
 * Whether focus is lost to the page or left on `element` (a list that has just closed), rather
 * than somewhere else on the page, where it went on purpose.
 */
export function focusLeftOn(element: Element): boolean {
  let active: Element | null = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  if (!active || active === document.body) return true;
  for (let at: Node | null = active; at;) {
    if (at === element) return true;
    at = at instanceof ShadowRoot ? at.host : (at.parentNode ?? null);
  }
  return false;
}

/** When the last press began, anywhere on the page. */
let pressedAt = -Infinity;
for (const type of ["pointerdown", "keydown"])
  globalThis.addEventListener?.(type, () => (pressedAt = Date.now()), {
    capture: true,
    passive: true,
  });
/** How long after a press what it does may still come: a tap waits to see if it is a double one. */
const PRESS_MS = 700;

/** A list to choose from, shown above everything else next to what opened it. */
export class TangramMenu extends Part<{
  entity?: string | undefined;
  name?: string | undefined;
  menu: MenuOptions;
}> {
  static override styles = [shared, menuStyles];

  private closedAt = 0;
  private opener: HTMLElement | undefined;
  /** What had focus when it opened, which gets it back when the list closes. */
  private returnTo: HTMLElement | undefined;

  private get popup(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>("[popover]");
  }

  /** The press going on closed the list, as any press outside it does: it does not open it again. */
  private get justClosed(): boolean {
    return this.closedAt >= pressedAt && Date.now() - this.closedAt < PRESS_MS;
  }

  /** Opens next to `anchor`; a second press on it closes the list again. */
  open(anchor: HTMLElement): void {
    if (this.justClosed) return;
    this.opener = anchor;
    this.returnTo = focusedIn(this);
    // After the press has ended, or the browser would count it as a press outside the list.
    window.setTimeout(() => {
      const { popup } = this;
      if (this.justClosed) return;
      if (!popup?.isConnected || popup.matches(":popover-open") || !this.items().length) return;
      popup.showPopover();
      placeNear(popup, anchor.getBoundingClientRect());
      (popup.querySelector<HTMLElement>('[aria-checked="true"]') ?? this.buttons()[0])?.focus();
    });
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
    if ((event as ToggleEvent).newState !== "closed") return;
    this.closedAt = Date.now();
    // Escape, or a press elsewhere: focus goes back unless it already went somewhere else.
    const back = this.returnTo ?? this.opener;
    window.setTimeout(() => {
      if (focusLeftOn(this)) back?.focus();
    });
  };

  private readonly key = (event: KeyboardEvent): void =>
    menuKey(event, this.buttons(), () => this.popup?.hidePopover());

  private async call({ domain, service, data }: ServiceCall): Promise<void> {
    const code = await withCode(this, this.hass, this.now.entity ?? "", service);
    // Home Assistant says itself why a call failed, such as a wrong code.
    if (code) await this.hass.callService(domain, service, { ...data, ...code }).catch(() => {});
  }

  private choose(item: MenuItem): void {
    this.popup?.hidePopover();
    (this.returnTo ?? this.opener)?.focus();
    if (item.action) {
      runAction(this, { entity: this.now.entity, tap_action: item.action }, "tap");
    } else if (item.call && !item.selected) {
      void this.call(item.call);
    }
  }
}
define("tgs-menu", TangramMenu);
