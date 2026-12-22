import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import {
  PRESETS,
  PRESET_LABELS,
  isEntityId,
  preset,
  plain,
  shownPreset,
  timeOf,
  type Mock,
  type Mocks,
  type Preset,
} from "./mock";
import { typed } from "./typed";
import { choose, iconButton, ui } from "./ui";

type Choice = Preset | "real" | "custom";

/** The entities a preview uses, each shown as it really is or as made up. */
export class StatesPanel extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entities: { attribute: false },
    mocks: { attribute: false },
    adding: { state: true },
    refused: { state: true },
  };
  declare hass: Hass;
  /** Named by the preview, in order. */
  declare entities: string[];
  declare mocks: Mocks;
  declare adding: string;
  /** What was typed as the time of a change and is none, by entity: kept in its field. */
  declare refused: Record<string, string>;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
      }
      .entity {
        display: grid;
        /* The last column keeps the X's width when there is none, so the select never moves. */
        grid-template-columns: minmax(0, 1fr) 176px 40px;
        align-items: center;
        gap: 4px 8px;
        padding: 8px 0;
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
        gap: 8px;
      }
      .add {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 8px;
      }
      .add ha-input {
        flex: 1;
      }
    `,
  ];

  constructor() {
    super();
    this.entities = [];
    this.mocks = {};
    this.adding = "";
    this.refused = {};
  }

  /**
   * What each entity showed before a preset was first chosen for it here (a variant's made-up
   * state, or nothing): every preset starts from it, so Unavailable then Long name keeps the
   * variant's state. Forgotten when the mocks come from elsewhere, such as another variant.
   */
  private readonly origin = new Map<string, Mock | undefined>();
  private sent: Mocks | undefined;

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("mocks") && this.mocks !== this.sent) {
      this.origin.clear();
      this.refused = {};
    }
  }

  private set(mocks: Mocks): void {
    this.sent = mocks;
    this.dispatchEvent(new CustomEvent("mocks-changed", { detail: mocks }));
  }
  private put(id: string, mock: Mock | undefined): void {
    const next = { ...this.mocks };
    if (mock === undefined) delete next[id];
    else next[id] = mock;
    this.set(next);
  }
  /** A made-up state changed by hand: a preset chosen next starts from it. */
  private edit(id: string, mock: Mock | undefined): void {
    this.origin.delete(id);
    this.put(id, mock);
  }
  private choose(id: string, choice: Choice): void {
    this.refuse(id, undefined);
    const real = this.hass.states[id];
    const base = plain(this.mocks[id]);
    if (choice === "real") this.put(id, undefined);
    else if (choice === "custom") {
      // Made up from here on: a preset chosen next starts from it.
      this.origin.delete(id);
      this.put(id, { ...base, state: base?.state ?? real?.state ?? "on" });
    } else {
      if (!this.origin.has(id)) this.origin.set(id, this.mocks[id]);
      this.put(id, preset(choice, real, this.origin.get(id)));
    }
  }

  override render() {
    const ids = [...new Set([...this.entities, ...Object.keys(this.mocks)])];
    return html`${ids.map((id) => this.entity(id))}
      <div class="add">
        <ha-input
          label="Entity id"
          placeholder="light.made_up"
          .value=${live(this.adding)}
          @input=${(event: Event) => (this.adding = (event.target as HTMLInputElement).value)}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter") this.add();
          }}
        ></ha-input>
        <ha-button
          appearance="plain"
          ?disabled=${!isEntityId(this.adding.trim())}
          @click=${() => this.add()}
          >Make up an entity</ha-button
        >
      </div>`;
  }

  private add(): void {
    const id = this.adding.trim();
    if (!isEntityId(id)) return;
    this.put(id, { state: this.hass.states[id]?.state ?? "on" });
    this.adding = "";
  }

  private entity(id: string) {
    const real = this.hass.states[id];
    const mock = this.mocks[id];
    const choice = shownPreset(mock, real);
    const choices: Choice[] = real ? ["real", ...PRESETS, "custom"] : [...PRESETS, "custom"];
    return html`<div class="entity">
      <div class="id" title=${id}>
        ${id}
        <small>${real ? `Really ${real.state}` : "Not in Home Assistant"}</small>
      </div>
      ${choose(
        "State",
        choice === "real" && !real ? "custom" : choice,
        choices.map((value) => ({ value, label: PRESET_LABELS[value] })),
        (value) => this.choose(id, value as Choice),
      )}
      ${
        mock
          ? iconButton("mdi:close", `Show ${id} as it really is`, () => {
              this.refuse(id, undefined);
              this.put(id, undefined);
            })
          : html`<span></span>`
      }
      ${choice === "custom" && mock ? this.made(id, mock) : nothing}
    </div>`;
  }

  private refuse(id: string, text: string | undefined): void {
    const refused = { ...this.refused };
    if (text === undefined) delete refused[id];
    else refused[id] = text;
    this.refused = refused;
  }

  private made(id: string, mock: Mock) {
    const refused = this.refused[id];
    return html`<div class="made">
      <ha-input
        label="State"
        .value=${typed(mock.state ?? "")}
        @change=${(event: Event) => {
          const state = (event.target as HTMLInputElement).value;
          const rest = { ...mock };
          delete rest.state;
          this.edit(id, state === "" ? rest : { ...rest, state });
        }}
      ></ha-input>
      <ha-input
        label="Changed"
        hint=${
          refused === undefined
            ? "How long ago, such as 15m, 2h or 3d, or a time. Empty: now"
            : "Not a time. Write how long ago, such as 15m, 2h or 3d, or 2026-12-31 18:30"
        }
        .invalid=${refused !== undefined}
        .value=${typed(refused ?? mock.last_changed ?? "")}
        @change=${(event: Event) => {
          const value = (event.target as HTMLInputElement).value.trim();
          const wrong = value !== "" && timeOf(value) === undefined;
          this.refuse(id, wrong ? value : undefined);
          if (wrong) return;
          const rest = { ...mock };
          delete rest.last_changed;
          this.edit(id, value ? { ...rest, last_changed: value } : rest);
        }}
      ></ha-input>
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
          this.edit(id, Object.keys(attributes).length ? { ...rest, attributes } : rest);
        }}
      ></ha-yaml-editor>
    </div>`;
  }
}
customElements.define("tgs-states-panel", StatesPanel);
