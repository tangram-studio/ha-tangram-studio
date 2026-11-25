import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { messageOf, saveTangram } from "../studio/backend";
import { expose, slug, type Draft } from "../studio/draft";
import { buttonForm, labelFor, withTemplates, type Field } from "./forms";
import { buttonFromForm, buttonToForm, clean } from "./lines";

type Config = Record<string, unknown>;

/** About the card's place on the dashboard, which stays with it. */
const PLACE = ["grid_options", "layout_options", "view_layout", "visibility", "card_mod"];

const BLOCKS = ["style", "slider", "menu", "stepper"];

/** A button card as a tangram, with its entity as a parameter, and what this card gives it. */
export function tangramFrom(config: Config, id: string): { draft: Draft; params: Config } {
  const options = Object.entries(clean(config)).filter(([key]) => !PLACE.includes(key));
  const render = {
    ...Object.fromEntries(
      options.map(([key, value]) => [key, BLOCKS.includes(key) ? clean(value as Config) : value]),
    ),
    type: "button",
  };
  const draft: Draft = { tangram: id, level: "card", render };
  if (typeof config.entity !== "string") return { draft, params: {} };
  const exposed = expose(draft, ["entity"], { type: "entity" });
  return { draft: exposed.draft, params: { params: { entity: config.entity } } };
}

/** The options of a `custom:tangram-button`. */
class TangramButtonEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    name: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  /** Of the tangram this button is being made into. */
  declare name: string | undefined;
  declare problem: string | undefined;

  static override styles = css`
    ha-form {
      display: block;
    }
    .make {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin-top: 16px;
    }
    button,
    input {
      font: inherit;
      color: inherit;
      height: 36px;
      padding: 0 12px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
      background: none;
    }
    button {
      cursor: pointer;
    }
    button:disabled {
      opacity: 0.5;
    }
    input {
      flex: 1;
      min-width: 120px;
    }
    p {
      margin: 8px 0 0;
      color: var(--secondary-text-color);
    }
    .problem {
      color: var(--error-color);
    }
  `;

  setConfig(config: Config): void {
    this.config = config;
  }

  override render() {
    const { hass, config } = this;
    if (!hass || !config) return nothing;
    const data = buttonToForm(config);
    return html`<ha-form
        .hass=${hass}
        .data=${data}
        .schema=${withTemplates(
          buttonForm(typeof config.entity === "string" ? config.entity : undefined),
          data,
        )}
        .computeLabel=${(field: Field) => field.title ?? labelFor(field.name)}
        @value-changed=${this.changed}
      ></ha-form>
      ${hass.user?.is_admin ? this.make() : nothing}`;
  }

  private make() {
    if (this.name === undefined) {
      return html`<div class="make">
        <button @click=${() => (this.name = "")}>Make this a tangram</button>
      </div>`;
    }
    return html`<div class="make">
        <input
          aria-label="Name"
          placeholder="Name of the tangram"
          .value=${this.name}
          @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value)}
        />
        <button ?disabled=${!slug(this.name)} @click=${this.create}>Create</button>
        <button @click=${() => (this.name = undefined)}>Cancel</button>
      </div>
      <p class=${this.problem ? "problem" : ""} role="status">
        ${
          this.problem ??
          "The button becomes a blueprint you can use in many places, and this card its first use. Edit it later in the Studio."
        }
      </p>`;
  }

  private readonly create = async (): Promise<void> => {
    const { config, hass } = this;
    if (!config) return;
    const id = slug(this.name ?? "");
    const placed = Object.fromEntries(Object.entries(config).filter(([k]) => PLACE.includes(k)));
    const { draft, params } = tangramFrom(config, id);
    try {
      await saveTangram(hass, draft);
      this.save({ type: "custom:tangram-card", tangram: id, ...params, ...placed });
    } catch (error) {
      this.problem = messageOf(error);
    }
  };

  private readonly changed = (event: CustomEvent<{ value: Config }>): void => {
    event.stopPropagation();
    this.save(buttonFromForm(event.detail.value));
  };

  private save(config: Config): void {
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}
customElements.define("tangram-button-editor", TangramButtonEditor);
