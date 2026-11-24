import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { definitionSchema } from "../schema/tangram";
import { registry, type Snapshot } from "../tangram/registry-client";
import { labelFor, paramsForm, withoutEmpty, type Field } from "./forms";

type Config = Record<string, unknown>;

/** The options of a `custom:tangram-card`: which tangram, and the parameters that one declares. */
class TangramCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    snapshot: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  declare snapshot: Snapshot | undefined;
  private unsubscribe: (() => void) | undefined;

  static override styles = css`
    ha-form {
      display: block;
      margin-bottom: 24px;
    }
    p {
      color: var(--secondary-text-color);
    }
  `;

  setConfig(config: Config): void {
    this.config = config;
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
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => (this.snapshot = snapshot));
  }

  override render() {
    const { hass, config, snapshot } = this;
    if (!hass || !config || !snapshot) return nothing;
    const id = String(config.tangram ?? "");
    const picker: Field[] = [
      {
        name: "tangram",
        required: true,
        selector: { select: { mode: "dropdown", options: Object.keys(snapshot.tangrams).sort() } },
      },
    ];
    const entry = Object.hasOwn(snapshot.tangrams, id) ? snapshot.tangrams[id] : undefined;
    const parsed = entry && definitionSchema.safeParse(entry.definition);
    const params = (config.params ?? {}) as Config;
    const label = (field: Field): string => labelFor(field.name);
    const helper = (field: Field): string | undefined =>
      parsed?.data?.params?.[field.name]?.description;
    const shown = { ...defaults(parsed?.data?.params), ...params };
    return html`<ha-form
        .hass=${hass}
        .data=${{ tangram: id }}
        .schema=${picker}
        .computeLabel=${label}
        @value-changed=${(event: CustomEvent<{ value: Config }>) => {
          event.stopPropagation();
          // Another tangram declares other parameters and slots.
          const rest = { ...config };
          delete rest.params;
          delete rest.slots;
          if (event.detail.value.tangram !== id) this.save({ ...rest, ...event.detail.value });
        }}
      ></ha-form>
      ${
        parsed?.success
          ? html`<ha-form
              .hass=${hass}
              .data=${shown}
              .schema=${paramsForm(parsed.data)}
              .computeLabel=${label}
              .computeHelper=${helper}
              @value-changed=${(event: CustomEvent<{ value: Config }>) => {
                event.stopPropagation();
                this.save({ ...config, params: this.changed(event.detail.value, params, shown) });
              }}
            ></ha-form>`
          : entry
            ? html`<p>This tangram has an error; its options appear once it is fixed.</p>`
            : nothing
      }`;
  }

  /** Saves what the user set and leaves defaults to the tangram, so changing one still reaches here. */
  private changed(value: Config, params: Config, shown: Config): Config {
    const kept = Object.entries(withoutEmpty(value)).filter(
      ([key, v]) => Object.hasOwn(params, key) || v !== shown[key],
    );
    return Object.fromEntries(kept);
  }

  private save(config: Config): void {
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}

const defaults = (params: Record<string, { default?: unknown }> | undefined): Config =>
  Object.fromEntries(
    Object.entries(params ?? {}).flatMap(([name, { default: value }]) =>
      value === undefined ? [] : [[name, value]],
    ),
  );

customElements.define("tangram-card-editor", TangramCardEditor);
