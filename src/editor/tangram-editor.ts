import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { definitionSchema, type Definition } from "../schema/tangram";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { changed, withDefaults } from "./defaults";
import { labelFor, paramsForm, slotsForm, withTemplates, type Field } from "./forms";
import { subButtonsFromForm, subButtonsToForm } from "./lines";

type Config = Record<string, unknown>;
type Change = CustomEvent<{ value: Config }>;

const label = (field: Field): string => field.title ?? labelFor(field.name);

/** The options of a `custom:tangram-card`: which tangram, and what that one declares. */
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
    a {
      color: var(--primary-color);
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
    // By its present name, also where an old one is used; an edit then writes that.
    const named = String(config.tangram ?? "");
    const id = idOf(named, snapshot.tangrams) ?? named;
    const picker: Field[] = [
      {
        name: "tangram",
        required: true,
        selector: { select: { mode: "dropdown", options: Object.keys(snapshot.tangrams).sort() } },
      },
    ];
    const entry = Object.hasOwn(snapshot.tangrams, id) ? snapshot.tangrams[id] : undefined;
    const parsed = entry && definitionSchema.safeParse(entry.definition);
    return html`<ha-form
        .hass=${hass}
        .data=${{ tangram: id }}
        .schema=${picker}
        .computeLabel=${label}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          if (event.detail.value.tangram === id) return;
          // Another tangram declares other parameters and slots.
          const rest = { ...config };
          delete rest.params;
          delete rest.slots;
          this.save({ ...rest, ...event.detail.value });
        }}
      ></ha-form>
      ${
        entry && hass.user?.is_admin
          ? html`<p>
              <a href="/tangram-studio/${id}" target="_blank">Open ${id} in the Studio</a>
            </p>`
          : nothing
      }
      ${parsed?.success ? this.options(config, parsed.data) : nothing}
      ${
        parsed && !parsed.success
          ? html`<p>This tangram has an error; its options appear once it is fixed.</p>`
          : nothing
      }`;
  }

  private options(config: Config, definition: Definition) {
    const params = (config.params ?? {}) as Config;
    const slots = (config.slots ?? {}) as Config;
    const shown = withDefaults(definition.params, params);
    const slotFields = slotsForm(definition);
    return html`<ha-form
        .hass=${this.hass}
        .data=${shown}
        .schema=${withTemplates(paramsForm(definition), shown)}
        .computeLabel=${label}
        .computeHelper=${(field: Field) => definition.params?.[field.name]?.description}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          this.save({ ...config, params: changed(event.detail.value, params, shown) });
        }}
      ></ha-form>
      ${
        slotFields.length
          ? html`<ha-form
              .hass=${this.hass}
              .data=${Object.fromEntries(
                slotFields.map(({ name }) => [name, subButtonsToForm(slots[name])]),
              )}
              .schema=${slotFields}
              .computeLabel=${label}
              @value-changed=${(event: Change) => {
                event.stopPropagation();
                const next = { ...slots };
                for (const { name } of slotFields) {
                  const items = subButtonsFromForm(event.detail.value[name]);
                  if (items) next[name] = items;
                  else delete next[name];
                }
                const saved: Config = { ...config, slots: next };
                if (Object.keys(next).length === 0) delete saved.slots;
                this.save(saved);
              }}
            ></ha-form>`
          : nothing
      }`;
  }

  private save(edited: Config): void {
    const { tangram } = edited;
    const id =
      typeof tangram === "string" && this.snapshot
        ? (idOf(tangram, this.snapshot.tangrams) ?? tangram)
        : tangram;
    const config = { ...edited, tangram: id };
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}

customElements.define("tangram-card-editor", TangramCardEditor);
