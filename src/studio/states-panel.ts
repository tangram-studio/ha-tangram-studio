import { LitElement, css, html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import {
  PRESETS,
  PRESET_LABELS,
  isEntityId,
  preset,
  presetOf,
  timeOf,
  type Mock,
  type Mocks,
  type Preset,
} from "./mock";
import { iconButton, ui } from "./ui";

type Choice = Preset | "real" | "custom";

/** The entities a preview uses, each shown as it really is or as made up. */
export class StatesPanel extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entities: { attribute: false },
    mocks: { attribute: false },
    adding: { state: true },
  };
  declare hass: Hass;
  /** Named by the preview, in order. */
  declare entities: string[];
  declare mocks: Mocks;
  declare adding: string;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
      }
      .entity {
        display: grid;
        /* The last column keeps the X's width when there is none, so the select never moves. */
        grid-template-columns: minmax(0, 1fr) auto 32px;
        align-items: center;
        gap: 4px 8px;
        padding: 6px 0;
        border-top: 1px solid var(--divider-color);
      }
      .id {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .id small {
        display: block;
        color: var(--secondary-text-color);
      }
      .made {
        grid-column: 1 / -1;
        display: grid;
        gap: 6px;
      }
      select,
      input {
        font: inherit;
        color: inherit;
        background: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: 6px;
        padding: 4px 6px;
      }
      .add {
        display: flex;
        gap: 8px;
        margin-top: 8px;
      }
      .add input {
        flex: 1;
        min-width: 0;
      }
    `,
  ];

  constructor() {
    super();
    this.entities = [];
    this.mocks = {};
    this.adding = "";
  }

  private set(mocks: Mocks): void {
    this.dispatchEvent(new CustomEvent("mocks-changed", { detail: mocks }));
  }
  private put(id: string, mock: Mock | undefined): void {
    const next = { ...this.mocks };
    if (mock === undefined) delete next[id];
    else next[id] = mock;
    this.set(next);
  }
  private choose(id: string, choice: Choice): void {
    const real = this.hass.states[id];
    if (choice === "real") this.put(id, undefined);
    else if (choice === "custom")
      this.put(id, { state: this.mocks[id]?.state ?? real?.state ?? "on" });
    else this.put(id, preset(choice, real));
  }

  override render() {
    const ids = [...new Set([...this.entities, ...Object.keys(this.mocks)])];
    return html`${ids.map((id) => this.entity(id))}
      <form
        class="add"
        @submit=${(event: Event) => {
          event.preventDefault();
          const id = this.adding.trim();
          if (!isEntityId(id)) return;
          this.put(id, { state: this.hass.states[id]?.state ?? "on" });
          this.adding = "";
        }}
      >
        <input
          aria-label="Entity id"
          placeholder="light.made_up"
          .value=${live(this.adding)}
          @input=${(event: Event) => (this.adding = (event.target as HTMLInputElement).value)}
        />
        <button ?disabled=${!isEntityId(this.adding.trim())}>Make up an entity</button>
      </form>`;
  }

  private entity(id: string) {
    const real = this.hass.states[id];
    const mock = this.mocks[id];
    const choice = presetOf(mock, real);
    const choices: Choice[] = real ? ["real", ...PRESETS, "custom"] : [...PRESETS, "custom"];
    return html`<div class="entity">
      <div class="id" title=${id}>
        ${id}
        <small>${real ? `Really ${real.state}` : "Not in Home Assistant"}</small>
      </div>
      <select
        aria-label="State of ${id}"
        .value=${live(choice === "real" && !real ? "custom" : choice)}
        @change=${(event: Event) =>
          this.choose(id, (event.target as HTMLSelectElement).value as Choice)}
      >
        ${choices.map((value) => html`<option value=${value}>${PRESET_LABELS[value]}</option>`)}
      </select>
      ${
        mock
          ? iconButton("mdi:close", `Show ${id} as it really is`, () => this.put(id, undefined))
          : html`<span></span>`
      }
      ${choice === "custom" && mock ? this.made(id, mock) : nothing}
    </div>`;
  }

  private made(id: string, mock: Mock) {
    return html`<div class="made">
      <input
        aria-label="State"
        placeholder="State"
        .value=${live(mock.state ?? "")}
        @change=${(event: Event) => {
          const state = (event.target as HTMLInputElement).value;
          const rest = { ...mock };
          delete rest.state;
          this.put(id, state === "" ? rest : { ...rest, state });
        }}
      />
      <input
        aria-label="Changed (how long ago, such as 15m, 2h or 3d, or a time; empty: now)"
        placeholder="Changed: now, 15m, 2h…"
        .value=${live(mock.last_changed ?? "")}
        @change=${(event: Event) => {
          const value = (event.target as HTMLInputElement).value.trim();
          const rest = { ...mock };
          delete rest.last_changed;
          this.put(id, value && timeOf(value) ? { ...rest, last_changed: value } : rest);
        }}
      />
      <ha-yaml-editor
        .hass=${this.hass}
        .defaultValue=${mock.attributes ?? {}}
        .label=${"Attributes (laid over the real ones)"}
        @value-changed=${(event: CustomEvent<{ value: unknown; isValid?: boolean }>) => {
          event.stopPropagation();
          const { value, isValid } = event.detail;
          if (isValid === false || (value !== null && typeof value !== "object")) return;
          const attributes = (value ?? {}) as Record<string, unknown>;
          const rest = { ...mock };
          delete rest.attributes;
          this.put(id, Object.keys(attributes).length ? { ...rest, attributes } : rest);
        }}
      ></ha-yaml-editor>
    </div>`;
  }
}
customElements.define("tgs-states-panel", StatesPanel);
