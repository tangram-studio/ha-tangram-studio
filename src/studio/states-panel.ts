import { define } from "../define";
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
  placeOf,
  shownPreset,
  timeOf,
  type Mock,
  type Mocks,
  type Preset,
} from "./mock";
import { labelFor, type Field } from "../editor/forms";
import { listControl, optionRow } from "../editor/rows";
import { isLine, optionLine, valueEditor } from "../editor/values";
import { attributeField, shownIn, takenFrom } from "./attributes-model";
import { typed } from "./typed";
import { iconButton, linkStyles, ui } from "./ui";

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
    demo: { type: Boolean },
    adding: { state: true },
    refused: { state: true },
  };
  declare hass: Hass;
  /** Named by the preview, in order. */
  declare entities: string[];
  declare mocks: Mocks;
  /** Whether the entities themselves are a demo's, which has no real ones and takes no others. */
  declare demo: boolean;
  declare adding: string;
  /** What was typed as the time of a change and is none, by entity: kept in its field. */
  declare refused: Record<string, string>;

  static override styles = [
    ui,
    linkStyles,
    css`
      :host {
        display: block;
      }
      .who {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
        padding-block: 4px;
        --mdc-icon-size: 20px;
        color: var(--secondary-text-color);
      }
      .who .words {
        color: var(--primary-text-color);
      }
      .who > :first-child {
        flex: none;
      }
      .entry[aria-invalid="true"] {
        border-color: var(--error-color);
      }
      .add {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 12px;
      }
      .add .entry {
        flex: 1;
        min-width: 0;
      }
      .add ha-button {
        flex: none;
      }
    `,
  ];

  constructor() {
    super();
    this.entities = [];
    this.mocks = {};
    this.demo = false;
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
    // Whatever its state is, it stays in its area.
    const place = placeOf(this.mocks[id]);
    if (choice === "real") this.put(id, undefined);
    else if (choice.startsWith("own:")) {
      const state = choice.slice(4);
      const own = ownStates(id, real).find(([one]) => one === state);
      this.origin.delete(id);
      if (own) this.put(id, { ...after(base, own[1]), ...place });
    } else if (choice === "custom") {
      // Made up from here on: a preset chosen next starts from it.
      this.origin.delete(id);
      this.put(id, { ...base, state: base?.state ?? real?.state ?? "on", ...place });
    } else {
      if (!this.origin.has(id)) this.origin.set(id, this.mocks[id]);
      this.put(id, { ...preset(choice as Preset, real, this.origin.get(id)), ...place });
    }
  }

  override render() {
    const ids = [...new Set([...this.entities, ...Object.keys(this.mocks)])];
    return html`<div class="lines">${ids.map((id) => this.entity(id))}</div>
      ${this.demo ? nothing : this.adder()}`;
  }

  private adder() {
    return html`<div class="add">
      <input
        class="entry"
        type="text"
        aria-label="Entity id"
        placeholder="light.made_up"
        .value=${live(this.adding)}
        @input=${(event: Event) => (this.adding = (event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter") this.add();
        }}
      />
      <ha-button
        size="s"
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
        JSON.stringify({ ...mock, area: undefined, floor: undefined }) === JSON.stringify(one),
    );
    const choice: Choice = own ? `own:${own[0]}` : named;
    const name = mock?.attributes?.friendly_name ?? real?.attributes.friendly_name;
    const choices: { value: Choice; label: string }[] = [
      ...(real
        ? [{ value: "real" as const, label: this.demo ? "As at first" : PRESET_LABELS.real }]
        : []),
      ...states.map(([state]) => ({
        value: `own:${state}` as const,
        label: stateWords(this.hass, id, state),
      })),
      ...[...PRESETS, "custom" as const].map((value) => ({ value, label: PRESET_LABELS[value] })),
    ];
    return html`<div class="option row ${mock ? "set" : ""}">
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
                real
                  ? `${this.demo ? "at first" : "really"} ${real.state}`
                  : "not in Home Assistant",
              ]
                .filter(Boolean)
                .join(" · ")}</span
            ></span
          >
        </div>
        <div class="control">
          ${listControl(
            `State of ${typeof name === "string" ? name : id}`,
            choices,
            choice === "real" && !real ? "custom" : choice,
            (value) => this.choose(id, value as Choice),
          )}
        </div>
        <span class="end"
          >${
            mock
              ? iconButton(
                  "mdi:close",
                  `Show ${id} as it ${this.demo ? "was at first" : "really is"}`,
                  () => {
                    this.refuse(id, undefined);
                    this.put(id, undefined);
                  },
                )
              : nothing
          }</span
        >
      </div>
      ${choice === "custom" && mock ? this.made(id, mock) : nothing}`;
  }

  private refuse(id: string, text: string | undefined): void {
    const refused = { ...this.refused };
    if (text === undefined) delete refused[id];
    else refused[id] = text;
    this.refused = refused;
  }

  private made(id: string, mock: Mock) {
    const refused = this.refused[id];
    const text = (
      name: string,
      value: string,
      set: (text: string) => void,
      wrong = false,
      none = "",
    ) =>
      html`<input
        class="entry"
        type="text"
        aria-label=${name}
        placeholder=${none}
        aria-invalid=${wrong ? "true" : "false"}
        .value=${typed(value)}
        @change=${(event: Event) => set((event.target as HTMLInputElement).value)}
      />`;
    return html`${optionRow({
      name: "State",
      under: true,
      control: text("State", mock.state ?? "", (state) => {
        const rest = { ...mock };
        delete rest.state;
        this.edit(id, state === "" ? rest : { ...rest, state });
      }),
    })}
    ${optionRow({
      name: "Changed",
      about: "How long ago, such as 15m, 2h or 3d, or a time. Empty: now",
      under: true,
      unused:
        refused === undefined
          ? undefined
          : "Not a time. Write how long ago, such as 15m, 2h or 3d, or 2026-12-31 18:30",
      control: text(
        "Changed",
        refused ?? mock.last_changed ?? "",
        (written) => {
          const value = written.trim();
          const wrong = value !== "" && timeOf(value) === undefined;
          this.refuse(id, wrong ? value : undefined);
          if (wrong) return;
          const rest = { ...mock };
          delete rest.last_changed;
          this.edit(id, value ? { ...rest, last_changed: value } : rest);
        },
        refused !== undefined,
        "Now",
      ),
    })}
    ${(["area", "floor"] as const)
      .filter((key) => key === "area" || mock.area !== undefined)
      .map((key) =>
        optionRow({
          name: key === "area" ? "Area" : "Floor",
          about:
            key === "area"
              ? "Such as living_room. With one here, only what is made up is there"
              : "The floor that area is on, such as ground_floor",
          under: true,
          control: text(
            key === "area" ? "Area" : "Floor",
            mock[key] ?? "",
            (written) => {
              const value = written
                .trim()
                .toLowerCase()
                .replaceAll(/[^a-z0-9]+/g, "_")
                .replaceAll(/^_+|_+$/g, "");
              const rest = { ...mock };
              delete rest[key];
              if (key === "area" && !value) delete rest.floor;
              this.edit(id, value ? { ...rest, [key]: value } : rest);
            },
            false,
            "None",
          ),
        }),
      )}
    ${this.attributeRows(id, mock)}`;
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
    const context = { hass: this.hass, path: [] };
    return html`${Object.entries(made).map(([name, value]) => {
      const like = value === "" || value == null ? real[name] : value;
      const title = labelFor(name);
      const field: Field = { ...attributeField(like), title };
      const set = (next: unknown) => put({ ...made, [name]: takenFrom(next, real[name]) });
      const end = iconButton("mdi:close", `Remove ${title}`, () =>
        put(Object.fromEntries(Object.entries(made).filter(([key]) => key !== name))),
      );
      return isLine(field)
        ? optionLine(context, { field, value: shownIn(value), raw: value, set, end, under: true })
        : optionRow({
            name: title,
            under: true,
            whole: true,
            end,
            control: valueEditor(context, field, shownIn(value), set),
          });
    })}
    ${optionLine(context, {
      field: {
        name: "attribute",
        title: "Attribute",
        selector: { select: { mode: "dropdown", custom_value: true, options: left } },
      },
      value: undefined,
      raw: undefined,
      set: (name) => add(String(name ?? "").trim()),
      usual: { words: "Add one" },
      under: true,
    })}`;
  }
}
define("tgs-states-panel", StatesPanel);
