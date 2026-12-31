// Pop-ups (S9): cards that open over the dashboard, drawn with the browser's own `<dialog>` (top
// layer, focus kept inside, Escape closes, the page behind inert). A pop-up opens while the
// address ends in its `#hash`, when its trigger comes to hold, or when an action asks for it.
// Every way of opening adds a history entry, so the phone's back button closes it.
import { said } from "../ha/said";
import { inWords } from "../ha/action-words";
import { define } from "../define";
import { onDomEvent } from "../ha/adapters/actions";
import { announceLocation, appHass, appRoot, isAppRoot, notify } from "../ha/adapters/app-root";
import { LitElement, css, html, nothing, unsafeCSS, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import type { PopupConfig } from "../schema/components";
import { registry } from "../tangram/registry-client";
import { resolveInstance } from "../tangram/resolve";
import { runAction } from "../ha/actions";
import { adoptThemes, Look, Part, shared } from "./base";
import "./stack";
import "./frame";
import {
  isShown,
  nameOf,
  popupOf,
  requestOf,
  swipeCloses,
  withoutHash,
  type PopupRequest,
} from "./popup-model";

const NARROW = unsafeCSS("(max-width: 600px)");

/**
 * Where a pop-up is put: the Studio's preview, which carries `popupHost`, or else inside Home
 * Assistant's `home-assistant` element. That element is where Home Assistant listens for what the
 * cards ask (`hass-action`, `hass-more-info`; measured in 2026.11's app.js), so events from a
 * pop-up in the page's body would reach no one.
 */
function hostOf(from: Element | null): ParentNode {
  for (let at: Element | null = from; at;) {
    if ((at as { popupHost?: boolean }).popupHost) return at.shadowRoot ?? at;
    at = at.parentElement ?? ((at.getRootNode() as ShadowRoot).host || null);
  }
  return appRoot();
}

/** Whether a pop-up is on a dashboard rather than in the Studio. */
const onDashboard = (host: ParentNode): boolean => isAppRoot(host);

/** Tells Home Assistant (and the Studio) that the address changed, as its own navigation does. */
function changed(replace: boolean): void {
  announceLocation(replace);
}

/** Goes to `#hash` on the same page, adding a history entry. */
export function goTo(hash: string): void {
  history.pushState(history.state, "", `${withoutHash(location.href)}#${hash}`);
  changed(false);
}

/** The header's parts and the close button, and the cards. */
class PopupBody extends Part<PopupConfig> {
  static override properties = { ...Part.properties, closable: { type: Boolean } };
  declare closable: boolean;
  /** Its own conditions are the pop-up's, and say whether it opens; here it always shows. */
  protected override get reveal(): boolean {
    return true;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: flex;
        flex-direction: column;
        min-height: 0;
      }
      header {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 8px 8px 4px;
        filter: var(--tangram-filter, none);
      }
      header tgs-stack {
        flex: 1;
        min-width: 0;
      }
      header .spacer {
        flex: 1;
      }
      .close {
        flex: none;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        border: none;
        border-radius: 50%;
        background: var(--tgs-surface);
        color: var(--primary-text-color);
        cursor: pointer;
      }
      .cards {
        padding: 4px 12px 16px;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now } = this;
    const head = now.show_header !== false && (now.header?.length ?? 0) > 0;
    const closable = this.closable && now.show_header !== false && now.show_close !== false;
    return html`${
        head || closable
          ? html`<header part="header">
              ${
                head
                  ? html`<tgs-stack
                      .hass=${this.hass}
                      .config=${{ direction: "horizontal", parts: now.header }}
                    ></tgs-stack>`
                  : html`<span class="spacer"></span>`
              }
              ${
                closable
                  ? html`<button
                      class="close"
                      aria-label=${said(this.hass, "Close", "ui.common.close")}
                      @click=${() => this.dispatchEvent(new CustomEvent("tgs-close"))}
                    >
                      <ha-icon icon="mdi:close" aria-hidden="true"></ha-icon>
                    </button>`
                  : nothing
              }
            </header>`
          : nothing
      }
      <div class="cards">
        <tgs-section .hass=${this.hass} .config=${{ cards: this.now.cards }}></tgs-section>
      </div>`;
  }
}
define("tgs-popup-body", PopupBody);

/**
 * The dialog itself. It asks to close with `tgs-close`; whoever opened it moves the history and
 * then calls `shut()`.
 */
export class PopupDialog extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { attribute: false },
    look: { attribute: false },
    label: { attribute: false },
  };
  declare hass: Hass;
  declare config: PopupConfig;
  /** What it is called where nothing in it says: the tangram it was opened from. */
  declare label: string | undefined;
  /**
   * The pop-up's options as they are now, for its `theme` and `style`: drawn at the end of the
   * page, the dialog is not inside the pop-up's element, so they are put on it too.
   */
  declare look: Node | undefined;
  private readonly dress = new Look();

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    adoptThemes(root);
    return root;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (this.hass && this.config) this.dress.apply(this, this.hass, this.look ?? this.config);
  }
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether `close_when` held last time it was checked; unknown until it first is. */
  private closing: boolean | undefined;
  private pull: { id: number; y: number; t: number; dy: number } | undefined;

  static override styles = [
    shared,
    css`
      dialog {
        box-sizing: border-box;
        width: min(var(--tangram-popup-width, 640px), calc(100vw - 32px));
        max-width: none;
        max-height: calc(100vh - 64px);
        padding: 0;
        border: none;
        --tgs-popup-radius: var(--tangram-popup-radius, var(--ha-dialog-border-radius, 24px));
        border-radius: var(--tgs-popup-radius);
        background: var(--tangram-popup-background, var(--card-background-color, #fff));
        color: var(--primary-text-color);
        box-shadow: 0 8px 32px rgb(0 0 0 / 30%);
        backdrop-filter: var(--tangram-backdrop-filter, none);
        overflow: hidden;
      }
      dialog[open] {
        display: flex;
        flex-direction: column;
      }
      dialog:focus-visible {
        outline: none;
      }
      dialog::backdrop {
        background: var(--tangram-popup-backdrop-color, rgb(0 0 0 / 45%));
      }
      .grip {
        display: none;
      }
      @media ${NARROW} {
        dialog {
          width: 100vw;
          max-height: 90vh;
          margin: auto 0 0;
          border-radius: var(--tgs-popup-radius) var(--tgs-popup-radius) 0 0;
          padding-bottom: env(safe-area-inset-bottom);
        }
        .grip {
          display: block;
          flex: none;
          padding: 8px 0 0;
          touch-action: none;
          cursor: grab;
        }
        .grip::before {
          content: "";
          display: block;
          width: 36px;
          height: 4px;
          margin: 0 auto;
          border-radius: 2px;
          background: var(--divider-color, rgb(0 0 0 / 20%));
        }
      }
      @media (prefers-reduced-motion: no-preference) {
        dialog[open] {
          animation: appear 0.2s ease-out;
        }
        @media ${NARROW} {
          dialog[open] {
            animation: rise 0.25s ease-out;
          }
        }
      }
      @keyframes appear {
        from {
          opacity: 0;
          transform: scale(0.96);
        }
      }
      @keyframes rise {
        from {
          transform: translateY(100%);
        }
      }
    `,
  ];

  private get dialog(): HTMLDialogElement | null {
    return this.renderRoot.querySelector("dialog");
  }

  override render() {
    if (!this.config) return nothing;
    return html`<dialog
      aria-label=${nameOf(this.config, this.hass, this.label)}
      @cancel=${(event: Event) => {
        // Escape: closed the same way as by the button, so the history follows.
        event.preventDefault();
        this.ask();
      }}
      @click=${this.outside}
      @pointerdown=${this.touched}
      @keydown=${this.touched}
      @wheel=${this.touched}
      @focusin=${this.touched}
    >
      <div
        class="grip"
        @pointerdown=${this.grab}
        @pointermove=${this.drag}
        @pointerup=${this.release}
        @pointercancel=${this.reset}
      ></div>
      <tgs-popup-body
        .hass=${this.hass}
        .config=${this.config}
        closable
        @tgs-close=${this.ask}
      ></tgs-popup-body>
      ${
        this.config.close_when?.length
          ? html`<tgs-popup-trigger
              .hass=${this.hass}
              .config=${{ type: "trigger", visibility: this.config.close_when }}
              @tgs-hidden=${this.closeWhen}
            ></tgs-popup-trigger>`
          : nothing
      }
    </dialog>`;
  }

  /** `close_when`: closes when its conditions come to hold, not while they go on holding. */
  private readonly closeWhen = (event: Event): void => {
    const holds = !(event.target as HTMLElement).hidden;
    const before = this.closing;
    this.closing = holds;
    if (holds && before === false) this.ask();
  };

  protected override firstUpdated(): void {
    this.dialog?.showModal();
    this.touched();
    this.run(this.config.open_action);
  }

  private run(action: PopupConfig["open_action"]): void {
    if (action) runAction(this, { tap_action: action }, "tap");
  }

  protected override updated(changed: PropertyValues): void {
    if (changed.has("config")) this.touched();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  /** Closes it and takes it away; called once the history has moved. */
  shut(): void {
    clearTimeout(this.timer);
    if (this.dialog?.open) this.run(this.config.close_action);
    this.dialog?.close();
    this.remove();
  }

  private readonly ask = (): void => {
    this.dispatchEvent(new CustomEvent("tgs-close"));
  };

  /** Any touch or key starts the wait for `close_after` again. */
  private readonly touched = (): void => {
    clearTimeout(this.timer);
    const seconds = this.config?.close_after;
    if (seconds) this.timer = setTimeout(this.ask, seconds * 1000);
  };

  /** A click on the backdrop lands on the dialog itself, outside its box. */
  private readonly outside = (event: MouseEvent): void => {
    const dialog = this.dialog;
    if (!dialog) return;
    if (event.target !== dialog) {
      // Any press on what it holds; the press is acted on first.
      if (
        this.config.close_inside &&
        event
          .composedPath()
          .some((at) => at instanceof HTMLElement && at.classList.contains("cards"))
      )
        setTimeout(this.ask, 0);
      return;
    }
    if (this.config.close_outside === false) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left &&
      event.clientX <= box.right &&
      event.clientY >= box.top &&
      event.clientY <= box.bottom;
    if (!inside) this.ask();
  };

  // On a narrow screen the sheet follows a pull down on its grip, and closes past a point.
  private readonly grab = (event: PointerEvent): void => {
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    this.pull = { id: event.pointerId, y: event.clientY, t: event.timeStamp, dy: 0 };
  };
  private readonly drag = (event: PointerEvent): void => {
    const { pull, dialog } = this;
    if (!pull || pull.id !== event.pointerId || !dialog) return;
    pull.dy = Math.max(0, event.clientY - pull.y);
    dialog.style.transform = `translateY(${pull.dy}px)`;
  };
  private readonly release = (event: PointerEvent): void => {
    const { pull } = this;
    if (!pull || pull.id !== event.pointerId) return;
    const closes = swipeCloses(pull.dy, event.timeStamp - pull.t);
    this.reset();
    if (closes) this.ask();
  };
  private readonly reset = (): void => {
    this.pull = undefined;
    if (this.dialog) this.dialog.style.transform = "";
  };
}
define("tgs-popup-dialog", PopupDialog);

/** Opens a dialog in a host, for `config`. */
function openDialog(host: ParentNode, hass: Hass, config: PopupConfig): PopupDialog {
  const dialog = document.createElement("tgs-popup-dialog") as PopupDialog;
  dialog.hass = hass;
  dialog.config = config;
  // Read left to right or right to left as the page does.
  dialog.dir = document.documentElement.dir || "ltr";
  host.append(dialog);
  return dialog;
}

/** Watches conditions as any part does, and says when they hold; draws nothing. */
class PopupTrigger extends Part<Node> {
  override render() {
    return nothing;
  }
}
define("tgs-popup-trigger", PopupTrigger);

/**
 * A pop-up on a dashboard. While the dashboard is being edited (and in the Studio) it shows its
 * cards in place, with a button to open it; otherwise it takes no place and waits for its hash.
 */
export class TangramPopup extends Part<PopupConfig> {
  static override properties = { ...Part.properties, editing: { type: Boolean } };
  declare editing: boolean;
  private dialog: PopupDialog | undefined;
  /** How the open dialog came: by its hash, or by an entry of our own in the history. */
  private by: "hash" | "entry" | undefined;
  /** The address had the hash when the page was opened, so there is nothing to go back to. */
  private landed = false;
  private seen = false;
  private holds: boolean | undefined;
  private entry = 0;

  protected override get reveal(): boolean {
    return this.editing;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
      }
      .inline {
        border: 1px dashed var(--divider-color);
        border-radius: var(--tgs-radius);
        overflow: hidden;
      }
      .bar {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px 6px 12px;
        font-size: 12px;
        color: var(--primary-text-color);
        background: var(--card-background-color, #fff);
      }
      .bar span {
        flex: 1;
      }
      .bar button {
        font: inherit;
        padding: 4px 10px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        cursor: pointer;
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    for (const name of ["location-changed", "hashchange", "popstate"]) {
      window.addEventListener(name, this.check);
    }
    this.seen = false;
    queueMicrotask(this.check);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const name of ["location-changed", "hashchange", "popstate"]) {
      window.removeEventListener(name, this.check);
    }
    this.dialog?.shut();
    this.dialog = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (this.dialog) this.dialog.look = this.now as Node;
  }

  // An open dialog is given every new `hass`, whatever this part itself reads.
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.has("hass") && this.dialog) this.dialog.hass = this.hass;
    return super.shouldUpdate(changed);
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    if (this.dialog && changed.has("config")) this.dialog.config = this.config;
    if (changed.has("editing") || changed.has("config")) this.check();
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { trigger, hash } = this.now;
    const watch = trigger?.length
      ? html`<tgs-popup-trigger
          .hass=${this.hass}
          .config=${{ type: "trigger", visibility: trigger }}
          @tgs-hidden=${this.triggered}
        ></tgs-popup-trigger>`
      : nothing;
    if (!this.editing) return watch;
    return html`<div class="inline">
      <div class="bar">
        <span>${hash ? `Pop-up, opens at #${hash}` : "Pop-up"}</span>
        <button @click=${() => this.open("entry")}>Open</button>
      </div>
      <tgs-popup-body .hass=${this.hass} .config=${this.config}></tgs-popup-body>
    </div>`;
  }

  /** Opens or closes as the address says. */
  private readonly check = (): void => {
    // Until it has its options, it cannot tell whether the page was opened at its hash.
    if (!this.config) return;
    const first = !this.seen;
    this.seen = true;
    if (this.by === "entry") {
      if ((history.state as Node | null)?.tangramPopup !== this.entry) this.close();
      return;
    }
    const shown = !this.editing && isShown(this.config?.hash, location.hash);
    if (shown && !this.dialog && !this.hidden) {
      this.landed = first;
      this.open("hash");
    } else if (!shown && this.by === "hash") this.close();
  };

  /** The trigger opens it when its conditions come to hold, not while they go on holding. */
  private readonly triggered = (event: Event): void => {
    const holds = !(event.target as HTMLElement).hidden;
    const before = this.holds;
    this.holds = holds;
    // Stopped holding: closes, as Bubble Card's `trigger_close`, on unless set false.
    if (!holds && before === true && this.dialog && this.config.trigger_close !== false) {
      this.ask();
      return;
    }
    if (!holds || before !== false || this.dialog || this.editing || this.hidden) return;
    if (this.config.hash) goTo(this.config.hash);
    else this.open("entry");
  };

  private open(by: "hash" | "entry"): void {
    if (this.dialog || !this.hass) return;
    if (by === "entry") {
      this.entry = Date.now();
      history.pushState({ ...(history.state as Node | null), tangramPopup: this.entry }, "");
    }
    this.by = by;
    this.dialog = openDialog(hostOf(this), this.hass, this.config);
    this.dialog.look = this.now as Node;
    this.dialog.addEventListener("tgs-close", this.ask);
  }

  /** Moves the history back; the dialog closes when the address no longer shows it. */
  private readonly ask = (): void => {
    if (this.by === "hash" && this.landed) {
      history.replaceState(history.state, "", withoutHash(location.href));
      this.landed = false;
      changed(true);
    } else history.back();
  };

  private close(): void {
    this.dialog?.shut();
    this.dialog = undefined;
    this.by = undefined;
  }
}
define("tgs-popup", TangramPopup);

// A tangram opened by an action: one at a time, with an entry of its own in the history.
let opened: { dialog: PopupDialog; entry: number } | undefined;

function closeOpened(): void {
  opened?.dialog.shut();
  opened = undefined;
}

// It closes with its entry: going back, or on to another page from inside it.
for (const name of ["location-changed", "hashchange", "popstate"]) {
  window.addEventListener(name, () => {
    if (opened && (history.state as Node | null)?.tangramPopup !== opened.entry) closeOpened();
  });
}

/** The `hass` of what asked, or of Home Assistant itself. */
function hassOf(from: Element | null): Hass | undefined {
  for (let at: Element | null = from; at;) {
    const hass = (at as { hass?: Hass }).hass;
    if (hass?.states) return hass;
    at = at.parentElement ?? ((at.getRootNode() as ShadowRoot).host || null);
  }
  return appHass();
}

/** Opens what an action or a `fire-dom-event` asks for. */
export async function openRequest(from: Element | null, request: PopupRequest): Promise<void> {
  if (request.popup) {
    goTo(request.popup);
    return;
  }
  const hass = hassOf(from);
  if (!hass || !request.tangram) return;
  const { tangrams } = registry.current ?? (await registry.ready(hass));
  const { tangram, params, slots } = request;
  const made = popupOf(resolveInstance({ tangram, params, slots }, tangrams));
  if ("error" in made) {
    const message = `The pop-up ${request.tangram} cannot open: ${made.error}`;
    console.warn(`Tangram Studio: ${message}`);
    notify("tangram-studio-popup", message, "OK", () => undefined, 10_000);
    return;
  }
  closeOpened();
  const entry = Date.now();
  history.pushState({ ...(history.state as Node | null), tangramPopup: entry }, "");
  const host = hostOf(from);
  const dialog = openDialog(host, hass, made.config);
  const { name } = params ?? {};
  dialog.label = typeof name === "string" && name ? name : inWords(tangram);
  dialog.addEventListener("tgs-close", () => history.back());
  opened = { dialog, entry };
  // On a dashboard, its cards follow Home Assistant's states; in the Studio, the preview's.
  if (onDashboard(host)) follow(hass, dialog, entry);
}

/** Gives a dialog opened by an action the new states while it is open. */
function follow(hass: Hass, dialog: PopupDialog, entry: number): void {
  if (!appHass()) return;
  void hass.connection
    .subscribeMessage(
      () => {
        const now = appHass();
        if (now) dialog.hass = now;
      },
      { type: "subscribe_events", event_type: "state_changed" },
    )
    .then((unsubscribe) => {
      if (opened?.entry !== entry) return void unsubscribe();
      const shut = dialog.shut.bind(dialog);
      dialog.shut = () => {
        void unsubscribe();
        shut();
      };
    });
}

// `{ action: popup }` on our components, and Home Assistant's own cards through `fire-dom-event`.
window.addEventListener("tgs-popup-open", (event) => {
  const request = requestOf((event as CustomEvent).detail);
  if (request) void openRequest(event.composedPath()[0] as Element, request);
});
onDomEvent((event) => {
  const detail = event.detail as unknown;
  const request = isNode(detail) ? requestOf(detail.tangram_popup) : undefined;
  if (request) void openRequest(event.composedPath()[0] as Element, request);
});
