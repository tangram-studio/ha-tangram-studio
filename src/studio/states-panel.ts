import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import {
  PRESETS,
  PRESET_LABELS,
  isEntityId,
  ownStates,
  after,
  preset,
  plain,
  shownPreset,
  timeOf,
  type Mock,
  type Mocks,
  type Preset,
} from "./mock";
import { labelFor, type Field } from "../editor/forms";
import { valueEditor } from "../editor/values";
import { attributeField, shownIn, takenFrom } from "./attributes-model";
import { typed } from "./typed";
import { choose, iconButton, ui } from "./ui";

/** One of the entity's own states is `own:` and that state. */
type Choice = Preset | "real" | "custom" | `own:${string}`;

/** A state as Home Assistant says it. */
export function stateWords(hass: Hass, id: string, state: string): string {
  const attributes = hass.states[id]?.attributes ?? {};
  const entity = { entity_id: id, state, attributes, last_changed: "", last_updated: "" };
  return hass.formatEntityState(entity, state) || state;
}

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
        border-bottom: 1px solid var(--divider-color);
      }
      .who {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        --mdc-icon-size: 20px;
        color: var(--secondary-text-color);
      }
      .who .words {
        color: var(--primary-text-color);
      }
      .who > :first-child {
        flex: none;
      }
      .made {
        grid-column: 1 / -1;
        display: grid;
        gap: 8px;
      }
      .attribute {
        display: flex;
        align-items: flex-start;
        gap: 4px;
      }
      .attribute > .value {
        flex: 1;
        min-width: 0;
      }
      .attribute > ha-icon-button {
        margin-top: 8px;
      }
      .add {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 16px;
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
    else if (choice.startsWith("own:")) {
      const state = choice.slice(4);
      const own = ownStates(id, real).find(([one]) => one === state);
      this.origin.delete(id);
      if (own) this.put(id, after(base, own[1]));
    } else if (choice === "custom") {
      // Made up from here on: a preset chosen next starts from it.
      this.origin.delete(id);
      this.put(id, { ...base, state: base?.state ?? real?.state ?? "on" });
    } else {
      if (!this.origin.has(id)) this.origin.set(id, this.mocks[id]);
      this.put(id, preset(choice as Preset, real, this.origin.get(id)));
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
    const states = ownStates(id, real);
    const named = shownPreset(mock, real);
    const own = states.find(
      ([, one]) =>
        named === "custom" &&
        mock?.last_changed === undefined &&
        JSON.stringify(mock) === JSON.stringify(one),
    );
    const choice: Choice = own ? `own:${own[0]}` : named;
    const name = mock?.attributes?.friendly_name ?? real?.attributes.friendly_name;
    const choices: { value: Choice; label: string }[] = [
      ...(real ? [{ value: "real" as const, label: PRESET_LABELS.real }] : []),
      ...states.map(([state]) => ({
        value: `own:${state}` as const,
        label: stateWords(this.hass, id, state),
      })),
      ...[...PRESETS, "custom" as const].map((value) => ({ value, label: PRESET_LABELS[value] })),
    ];
    return html`<div class="entity">
      <div class="who" title=${id}>
        ${
          real
            ? html`<ha-state-icon .hass=${this.hass} .stateObj=${real}></ha-state-icon>`
            : html`<ha-icon icon="mdi:flask-outline"></ha-icon>`
        }
        <span class="words"
          ><span>${typeof name === "string" ? name : id}</span
          ><span class="dim"
            >${[
              typeof name === "string" ? id : "",
              real ? `really ${real.state}` : "not in Home Assistant",
            ]
              .filter(Boolean)
              .join(" · ")}</span
          ></span
        >
      </div>
      ${choose("State", choice === "real" && !real ? "custom" : choice, choices, (value) =>
        this.choose(id, value as Choice),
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
      ${this.attributeRows(id, mock)}
    </div>`;
  }

  /** Attributes laid over the real ones, a row each. */
  private attributeRows(id: string, mock: Mock) {
    const made = mock.attributes ?? {};
    const real: Record<string, unknown> = this.hass.states[id]?.attributes ?? {};
    const put = (attributes: Record<string, unknown>) => {
      const rest = { ...mock };
      delete rest.attributes;
      this.edit(id, Object.keys(attributes).length ? { ...rest, attributes } : rest);
    };
    const left = Object.keys(real)
      .filter((name) => !Object.hasOwn(made, name))
      .sort();
    const add = (name: string) => {
      if (name && !Object.hasOwn(made, name)) put({ ...made, [name]: real[name] ?? "" });
    };
    const form = (field: Field, value: unknown, set: (value: unknown) => void) =>
      valueEditor({ hass: this.hass, path: [] }, field, value, set);
    return html`${Object.entries(made).map(([name, value]) => {
      const like = value === "" || value == null ? real[name] : value;
      const title = labelFor(name);
      return html`<div class="attribute">
        ${form({ ...attributeField(like), title }, shownIn(value), (next) =>
          put({ ...made, [name]: takenFrom(next, real[name]) }),
        )}
        ${iconButton("mdi:close", `Remove ${title}`, () =>
          put(Object.fromEntries(Object.entries(made).filter(([key]) => key !== name))),
        )}
      </div>`;
    })}
    ${form(
      {
        name: "attribute",
        title: "Add an attribute",
        selector: { select: { mode: "dropdown", custom_value: true, options: left } },
      },
      undefined,
      (name) => add(String(name ?? "").trim()),
    )}`;
  }
}
customElements.define("tgs-states-panel", StatesPanel);
