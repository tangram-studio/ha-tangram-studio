import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { featureTag, notForHaFeatures } from "./features-model";
import { iconButton } from "../studio/ui";
import { loadHaEditor } from "../ha/adapters/ha-editors";
import { labelFor } from "./forms";

// A part's card features (`features`, as a tile card takes them) in Home Assistant's own editor:
// its list of features (`hui-card-features-editor`), which adds, removes and orders them, and each
// feature's own editor, which a feature names as a custom one does (`getConfigElement`, or
// `getConfigForm`). Where those are missing, or the list is not one they can show (a parameter
// gives it, or there is no entity or area to offer features for), it is edited as YAML.

type Feature = { type: string } & Record<string, unknown>;
type Change = CustomEvent<{ value: unknown }>;
type Localize = NonNullable<Hass["localize"]>;

interface Context {
  entity_id?: string;
  area_id?: string;
}
interface FeatureEditor extends HTMLElement {
  hass?: Hass;
  context?: Context;
  setConfig(config: unknown): void;
}
interface FeatureForm {
  schema: unknown[];
  computeLabel?: (schema: { name: string }, localize: Localize) => string | undefined;
  computeHelper?: (schema: { name: string }, localize: Localize) => string | undefined;
}
interface FeatureClass {
  getConfigElement?: () => Promise<FeatureEditor> | FeatureEditor;
  getConfigForm?: () => Promise<FeatureForm> | FeatureForm;
}

class FeaturesEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    value: { attribute: false },
    entity: { attribute: false },
    area: { attribute: false },
    ha: { state: true },
    editing: { state: true },
    editor: { state: true },
  };
  declare hass: Hass | undefined;
  declare value: unknown;
  declare entity: string | undefined;
  declare area: string | undefined;
  declare ha: boolean | undefined;
  /** The feature open in its own editor. */
  declare editing: number | undefined;
  declare editor: FeatureEditor | FeatureForm | null | undefined;

  static override styles = css`
    .bar {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 4px 0;
    }
    .grow {
      flex: 1;
    }
    .dim {
      color: var(--secondary-text-color);
      font-size: 0.9em;
    }
    h4 {
      margin: 0;
      font-size: 14px;
      font-weight: 500;
    }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.ha === undefined)
      void loadHaEditor(this.hass, "hui-card-features-editor").then((ok) => (this.ha = ok));
  }

  protected override willUpdate(changed: PropertyValues): void {
    // Another part, or a list without the feature open.
    if (changed.has("entity") && changed.get("entity") !== undefined) this.close();
    const list = this.list;
    if (this.editing !== undefined && !isNode(list[this.editing])) this.close();
  }

  private get list(): Feature[] {
    return Array.isArray(this.value) ? (this.value as Feature[]) : [];
  }

  /** What the features are about. */
  private get context(): Context {
    return {
      ...(this.entity && { entity_id: this.entity }),
      ...(this.area && { area_id: this.area }),
    };
  }

  private close(): void {
    this.editing = undefined;
    this.editor = undefined;
  }

  private emit(value: unknown): void {
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value } }));
  }

  private put(features: Feature[]): void {
    this.emit(features.length ? features : undefined);
  }

  override render() {
    if (this.value === undefined && !this.entity && !this.area)
      return html`<p class="dim">
        Choose an entity or an area first: its features are listed then.
      </p>`;
    const why = notForHaFeatures(this.value, this.entity ?? this.area);
    if (!this.ha || why) {
      return html`${this.yaml(this.value, (next) => this.emit(next))}
      ${this.ha && why ? html`<div class="dim">Home Assistant's editor is not used here: ${why}.</div>` : nothing}`;
    }
    if (this.editing !== undefined) return this.one(this.editing);
    return html`<hui-card-features-editor
      .hass=${this.hass}
      .context=${this.context}
      .features=${this.list}
      @features-changed=${(event: CustomEvent<{ features: Feature[] }>) => {
        event.stopPropagation();
        this.put(event.detail.features);
      }}
      @edit-detail-element=${(event: CustomEvent<{ subElementConfig: { index: number } }>) => {
        event.stopPropagation();
        void this.open(event.detail.subElementConfig.index);
      }}
    ></hui-card-features-editor>`;
  }

  /** The editor a feature gives for its options, or null when it gives none. */
  private async open(index: number): Promise<void> {
    const feature = this.list[index];
    if (!feature) return;
    this.editing = index;
    this.editor = undefined;
    let editor: FeatureEditor | FeatureForm | null = null;
    try {
      await customElements.whenDefined(featureTag(feature.type));
      const made = customElements.get(featureTag(feature.type)) as FeatureClass | undefined;
      if (made?.getConfigElement) {
        const element = await made.getConfigElement();
        element.addEventListener("config-changed", (event) => {
          event.stopPropagation();
          const config = (event as CustomEvent<{ config: Feature }>).detail.config;
          this.change(index, config);
        });
        editor = element;
      } else if (made?.getConfigForm) {
        editor = await made.getConfigForm();
      }
    } catch {
      editor = null;
    }
    if (this.editing === index) this.editor = editor;
  }

  private change(index: number, config: Feature): void {
    const clean = Object.fromEntries(
      Object.entries(config).filter(([, value]) => value !== undefined),
    ) as Feature;
    const next = [...this.list];
    next[index] = clean;
    this.put(next);
  }

  private one(index: number) {
    const feature = this.list[index]!;
    const editor = this.editor;
    const words = this.hass?.localize?.(
      `ui.panel.lovelace.editor.features.types.${feature.type}.label`,
    );
    const header = html`<div class="bar">
      ${iconButton("mdi:arrow-left", "Back to the features", () => this.close())}
      <h4 class="grow">${words || labelFor(feature.type.replace(/^custom:/, ""))}</h4>
    </div>`;
    if (editor === undefined) return header;
    if (editor === null)
      return html`${header}${this.yaml(feature, (next) =>
        isNode(next) && typeof next.type === "string"
          ? this.change(index, next as Feature)
          : undefined,
      )}`;
    if (editor instanceof HTMLElement) {
      editor.hass = this.hass;
      editor.context = this.context;
      try {
        editor.setConfig(feature);
      } catch {
        return html`${header}${this.yaml(feature, (next) => this.change(index, next as Feature))}`;
      }
      return html`${header}${editor}`;
    }
    const localize = this.hass?.localize;
    return html`${header}<ha-form
        .hass=${this.hass}
        .data=${feature}
        .schema=${editor.schema}
        .computeLabel=${(schema: { name: string }) =>
          (localize && editor.computeLabel?.(schema, localize)) ||
          localize?.(`ui.panel.lovelace.editor.card.generic.${schema.name}`) ||
          labelFor(schema.name)}
        .computeHelper=${(schema: { name: string }) =>
          localize && editor.computeHelper?.(schema, localize)}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          this.change(index, event.detail.value as Feature);
        }}
      ></ha-form>`;
  }

  private yaml(value: unknown, set: (value: unknown) => void) {
    return html`<ha-form
      .hass=${this.hass}
      .data=${{ features: value }}
      .schema=${YAML}
      .computeLabel=${() => "YAML"}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const next = (event.detail.value as { features?: unknown }).features;
        if (JSON.stringify(next) !== JSON.stringify(value)) set(next);
      }}
    ></ha-form>`;
  }
}

const YAML = [{ name: "features", selector: { object: {} } }];

define("tgs-features-editor", FeaturesEditor);
