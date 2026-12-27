import { LitElement, css, html, nothing } from "lit";
import type { MenuItem } from "./ui";
import { ui } from "./ui";

export interface Asking {
  title: string;
  /** Said under the title, where the choice alone does not. */
  about?: string;
  tangrams: readonly MenuItem[];
  parts: readonly MenuItem[];
  /** What stands for others: a slot, a repeat, a condition. */
  more?: readonly MenuItem[];
  pick: (value: string) => void;
}

/** Picks a part, or a tangram there is, from a list to search in. */
export class PartPicker extends LitElement {
  static override properties = { asking: { state: true }, find: { state: true } };
  declare asking: Asking | undefined;
  declare find: string;

  static override styles = [
    ui,
    css`
      ha-input {
        display: block;
        width: 100%;
      }
      h3 {
        margin: 16px 0 8px;
      }
      /* As tall whatever is found, so that the dialog does not jump while one types. */
      .found {
        height: min(420px, 50vh);
        overflow: auto;
      }
      @media (max-width: 600px) {
        /* The dialog is the whole page there. */
        .found {
          height: calc(100dvh - 200px);
        }
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
      }
      .grid button {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        min-height: 48px;
        padding: 4px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .grid button:hover {
        border-color: var(--primary-color);
      }
      .grid button:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
      }
      .grid ha-icon {
        flex: none;
        color: var(--secondary-text-color);
      }
      .grid span {
        min-width: 0;
        overflow-wrap: anywhere;
      }
    `,
  ];

  constructor() {
    super();
    this.find = "";
  }

  ask(asking: Asking): void {
    this.find = "";
    this.asking = asking;
  }

  private choose(value: string): void {
    const { asking } = this;
    this.asking = undefined;
    asking?.pick(value);
  }

  private list(title: string, items: readonly MenuItem[]) {
    const wanted = this.find.trim().toLowerCase();
    const found = items.filter(({ label }) =>
      `${label} ${label.replaceAll("_", " ")}`.toLowerCase().includes(wanted),
    );
    if (!found.length) return undefined;
    return html`<h3>${title}</h3>
      <div class="grid" role="group" aria-label=${title}>
        ${found.map(
          ({ value, label, icon }) =>
            html`<button @click=${() => this.choose(value)}>
              ${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}<span>${label}</span>
            </button>`,
        )}
      </div>`;
  }

  override render() {
    const { asking } = this;
    const lists = asking && [
      this.list("Parts", asking.parts),
      this.list("Repeats, conditions and slots", asking.more ?? []),
      this.list("Your tangrams and the standard ones", asking.tangrams),
    ];
    return html`<ha-dialog
      .open=${asking !== undefined}
      .headerTitle=${asking?.title ?? ""}
      width="medium"
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) this.asking = undefined;
      }}
    >
      ${asking?.about ? html`<p class="dim">${asking.about}</p>` : nothing}
      <ha-input
        type="search"
        autofocus
        placeholder="Search"
        .accessibleLabel=${"Search"}
        with-clear
        .value=${this.find}
        @input=${(event: Event) => (this.find = (event.target as HTMLInputElement).value)}
      >
        <ha-icon slot="start" icon="mdi:magnify"></ha-icon>
      </ha-input>
      <div class="found">
        ${lists}
        ${lists?.every((one) => !one) ? html`<p class="dim">Nothing matches.</p>` : nothing}
      </div>
    </ha-dialog>`;
  }
}
customElements.define("tgs-part-picker", PartPicker);
