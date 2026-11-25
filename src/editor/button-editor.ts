import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { buttonForm, labelFor, withTemplates, type Field } from "./forms";
import { buttonFromForm, buttonToForm } from "./lines";

type Config = Record<string, unknown>;

/** The options of a `custom:tangram-button`. */
class TangramButtonEditor extends LitElement {
  static override properties = { hass: { attribute: false }, config: { state: true } };
  declare hass: Hass;
  declare config: Config | undefined;

  static override styles = css`
    ha-form {
      display: block;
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
    ></ha-form>`;
  }

  private readonly changed = (event: CustomEvent<{ value: Config }>): void => {
    event.stopPropagation();
    const config = buttonFromForm(event.detail.value);
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  };
}
customElements.define("tangram-button-editor", TangramButtonEditor);
