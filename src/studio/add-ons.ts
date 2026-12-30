import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { placeNear } from "../components/menu";
import { searchBox, ui } from "./ui";

export interface AddOnChoice {
  value: string;
  label: string;
  /** What it changes, in a sentence. */
  about?: string | undefined;
}

/** From here on, the list to add from has a box to find one in. */
const MANY = 8;

/**
 * The add-ons on top of a look: only those that are on are in view, each with a press that takes it
 * off, and the rest are in a list, however many there are. Says `add-ons-changed` with the new ones.
 */
export class AddOns extends LitElement {
  static override properties = {
    choices: { attribute: false },
    on: { attribute: false },
    always: { attribute: false },
    finding: { state: true },
    open: { state: true },
  };
  declare choices: readonly AddOnChoice[];
  /** Those that are on, the last on top. */
  declare on: readonly string[];
  /** On here whatever is chosen: those on every card. */
  declare always: readonly string[];
  declare finding: string;
  declare open: boolean;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
      }
      .on {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      .title {
        color: var(--secondary-text-color);
        font-size: 14px;
      }
      .one {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        box-sizing: border-box;
        min-height: 32px;
        max-width: 100%;
        padding-inline: 12px;
        border-radius: 999px;
        background: color-mix(in srgb, var(--primary-color) 14%, transparent);
        font-size: 14px;
        --mdc-icon-size: 18px;
      }
      .one .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .one button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        margin-inline-end: -8px;
        border-radius: 50%;
      }
      .one button:hover {
        background: color-mix(in srgb, var(--primary-text-color) 10%, transparent);
      }
      .list {
        position: fixed;
        inset: auto;
        margin: 0;
        box-sizing: border-box;
        width: min(320px, calc(100vw - 16px));
        max-height: min(360px, calc(100vh - 16px));
        padding: 8px;
        overflow: auto;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        box-shadow: 0 6px 24px rgb(0 0 0 / 25%);
      }
      .list .find {
        margin-bottom: 8px;
      }
      .list .item {
        display: block;
        box-sizing: border-box;
        width: 100%;
        min-height: 40px;
        padding: 8px 12px;
        border-radius: 8px;
      }
      .list .item:hover {
        background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
      }
      .list .about {
        display: block;
        color: var(--secondary-text-color);
        font-size: 12px;
      }
      button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
    `,
  ];

  constructor() {
    super();
    this.choices = [];
    this.on = [];
    this.always = [];
    this.finding = "";
    this.open = false;
  }

  private get list(): HTMLElement | null {
    return this.renderRoot.querySelector<HTMLElement>(".list");
  }

  private say(on: readonly string[]): void {
    this.dispatchEvent(new CustomEvent("add-ons-changed", { detail: on }));
  }

  private async show(event: Event): Promise<void> {
    if (this.open) {
      this.close();
      return;
    }
    const button = event.currentTarget as HTMLElement;
    this.finding = "";
    this.open = true;
    await this.updateComplete;
    const { list } = this;
    if (!list) return;
    list.showPopover();
    const at = button.getBoundingClientRect();
    // From where the button starts; the list's place is worked out from where it ends.
    const rtl = getComputedStyle(this).direction === "rtl";
    placeNear(list, rtl ? at : new DOMRect(at.left, at.top, list.offsetWidth, at.height));
    list.querySelector<HTMLElement>("input, .item")?.focus();
  }

  /** Closed by a choice or a key, the focus goes back to the button. */
  private close(): void {
    this.list?.hidePopover();
    this.renderRoot.querySelector<HTMLElement>(".add-one")?.focus();
  }

  private readonly key = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      // Only the list closes, not what it is in.
      event.stopPropagation();
      event.preventDefault();
      this.close();
      return;
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const rows = [...(this.list?.querySelectorAll<HTMLElement>("input, .item") ?? [])];
    rows[rows.indexOf(event.target as HTMLElement) + by]?.focus();
  };

  override render() {
    const label = (id: string) => this.choices.find(({ value }) => value === id)?.label ?? id;
    const always = this.always.filter((id) => !this.on.includes(id));
    const rest = this.choices.filter(
      ({ value }) => !this.on.includes(value) && !always.includes(value),
    );
    return html`<div class="on" role="group" aria-label="Add-ons">
      <span class="title">Add-ons</span>
      ${always.map(
        (id) =>
          html`<span class="one" title="On all your tangram cards"
            ><span class="name">${label(id)}</span></span
          >`,
      )}
      ${this.on.map(
        (id) =>
          html`<span class="one"
            ><span class="name">${label(id)}</span
            ><button
              title=${`Take off ${label(id)}`}
              aria-label=${`Take off ${label(id)}`}
              @click=${() => {
                this.say(this.on.filter((one) => one !== id));
                this.renderRoot.querySelector<HTMLElement>(".add-one")?.focus();
              }}
            >
              <ha-icon icon="mdi:close"></ha-icon></button
          ></span>`,
      )}
      <ha-button
        class="add-one"
        size="s"
        appearance="plain"
        aria-haspopup="dialog"
        aria-expanded=${this.open ? "true" : "false"}
        ?disabled=${!rest.length}
        @click=${(event: Event) => void this.show(event)}
      >
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
      </ha-button>
      ${this.open ? this.pickFrom(rest) : nothing}
    </div>`;
  }

  private pickFrom(rest: readonly AddOnChoice[]) {
    const wanted = this.finding.trim().toLowerCase();
    const found = rest.filter(({ label, about }) =>
      `${label} ${about ?? ""}`.toLowerCase().includes(wanted),
    );
    return html`<div
      class="list"
      popover="auto"
      role="dialog"
      aria-label="Add an add-on"
      @keydown=${this.key}
      @toggle=${(event: Event) => {
        if ((event as ToggleEvent).newState === "closed") this.open = false;
      }}
    >
      ${
        rest.length > MANY
          ? searchBox("Find an add-on", this.finding, (text) => (this.finding = text))
          : nothing
      }
      ${found.map(
        ({ value, label, about }) =>
          html`<button
            class="item"
            @click=${() => {
              this.say([...this.on, value]);
              this.close();
            }}
          >
            ${label}${about ? html`<span class="about">${about}</span>` : nothing}
          </button>`,
      )}
      ${found.length ? nothing : html`<p class="dim">None is called that.</p>`}
    </div>`;
  }
}
define("tgs-add-ons", AddOns);
