import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { shared } from "../components/base";
import { renderComponent } from "../components/render";
import { styleVariables } from "../components/style";
import { BUTTON_FORM, labelFor, withoutEmpty, type Field } from "../editor/forms";
import "../editor/tangram-editor";
import type { Hass } from "../ha/types";
import type { ComponentConfig } from "../schema/components";
import { registry, type Snapshot } from "../tangram/registry-client";
import { resolveComponent, resolveInstance, type Resolved } from "../tangram/resolve";

// Keys Home Assistant itself puts on any card; they are not part of ours.
const HA_KEYS = ["grid_options", "layout_options", "view_layout", "visibility", "card_mod"];
type CardConfig = Record<string, unknown>;

abstract class TangramCardBase extends LitElement {
  static override properties = {
    hass: { attribute: false },
    resolved: { state: true },
    errors: { state: true },
  };
  declare hass: Hass;
  /** The last configuration that resolved; kept on screen when a later one doesn't. */
  declare resolved: ComponentConfig | undefined;
  declare errors: string[];

  private config?: CardConfig;
  private snapshot?: Snapshot;
  private unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.errors = [];
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        height: 100%;
      }
      ha-card {
        border-radius: var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
        border-width: var(--tangram-border-width, var(--ha-card-border-width, 1px));
        border-color: var(
          --tangram-border-color,
          var(--ha-card-border-color, var(--divider-color))
        );
        background: var(
          --tangram-background,
          var(--ha-card-background, var(--card-background-color))
        );
        position: relative;
        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: hidden;
      }
      .content {
        flex: 1;
        display: grid;
        grid-template-columns: minmax(0, 1fr);
      }
      .plain {
        padding: 8px;
      }
      details {
        position: relative;
        padding: 8px 12px;
        font-size: 12px;
        background: color-mix(in srgb, var(--error-color) 15%, transparent);
      }
      summary {
        color: var(--error-color);
        font-weight: 600;
        cursor: pointer;
      }
      ul {
        margin: 6px 0 0;
        padding-left: 18px;
        overflow-wrap: anywhere;
      }
      .loading {
        min-height: 56px;
      }
    `,
  ];

  protected abstract resolve(config: CardConfig, snapshot: Snapshot): Resolved;

  setConfig(config: CardConfig): void {
    this.config = Object.fromEntries(
      Object.entries(config).filter(([key]) => !HA_KEYS.includes(key)),
    );
    this.update_();
  }

  getCardSize(): number {
    return this.resolved?.type === "button" && this.resolved.bottom_sub_buttons?.length ? 2 : 1;
  }

  // `rows: auto` lets the height follow the content, so an error message is never clipped.
  getGridOptions(): Record<string, unknown> {
    return { columns: 6, min_columns: 3, rows: "auto" };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override updated(): void {
    if (!this.hass || !this.isConnected || this.unsubscribe) return;
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => {
      this.snapshot = snapshot;
      this.update_();
    });
  }

  private update_(): void {
    if (!this.config || !this.snapshot) return;
    const result = this.resolve(this.config, this.snapshot);
    if (result.ok) this.resolved = result.config;
    this.errors = result.ok ? [] : result.errors;
  }

  override render() {
    if (!this.hass || !this.config) return nothing;
    const { resolved, errors } = this;
    const style = resolved?.type === "button" ? resolved.style : undefined;
    return html`<ha-card style=${styleMap(styleVariables(style))}>
      ${
        resolved
          ? html`<div
              class=${resolved.type === "button" || resolved.type === "slider" ? "content" : "plain"}
            >
              ${renderComponent(this.hass, resolved)}
            </div>`
          : errors.length
            ? nothing
            : html`<div class="loading"></div>`
      }
      ${
        errors.length
          ? html`<details role="alert" ?open=${!resolved}>
              <summary>
                ${resolved ? "Not updated: showing the last valid version" : "Tangram error"}
              </summary>
              <ul>
                ${errors.map((error) => html`<li>${error}</li>`)}
              </ul>
            </details>`
          : nothing
      }
    </ha-card>`;
  }
}

/** `custom:tangram-card`: an instance of a tangram (a blueprint for components). */
class TangramCard extends TangramCardBase {
  static getConfigElement(): HTMLElement {
    return document.createElement("tangram-card-editor");
  }

  static getStubConfig(): CardConfig {
    return { tangram: "" };
  }

  override setConfig(config: CardConfig): void {
    if (typeof config.tangram !== "string") throw new Error("Set tangram to a tangram's id");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveInstance(config, tangrams);
  }
}

/** `custom:tangram-button`: the button component used directly, without a tangram. */
class TangramButtonCard extends TangramCardBase {
  static getConfigForm() {
    return {
      schema: BUTTON_FORM,
      computeLabel: (field: Field) => field.title ?? labelFor(field.name),
    };
  }

  static getStubConfig(hass: Hass): CardConfig {
    const entity = Object.keys(hass.states).find((id) => id.startsWith("light."));
    return entity ? { entity } : { title: { text: "Button" }, icon: "mdi:gesture-tap" };
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    const clean = withoutEmpty(config);
    for (const key of ["style", "slider"]) {
      if (clean[key] && typeof clean[key] === "object") {
        clean[key] = withoutEmpty(clean[key] as CardConfig);
      }
    }
    return resolveComponent({ ...clean, type: "button" }, tangrams);
  }
}

customElements.define("tangram-card", TangramCard);
customElements.define("tangram-button", TangramButtonCard);

declare global {
  interface Window {
    customCards?: Record<string, unknown>[];
  }
}
window.customCards ??= [];
window.customCards.push(
  {
    type: "tangram-card",
    name: "Tangram",
    description: "An instance of a tangram: your own reusable blueprint for components.",
  },
  { type: "tangram-button", name: "Tangram button", description: "The Tangram Studio button." },
);
