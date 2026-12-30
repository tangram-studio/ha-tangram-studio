import { define } from "../define";
import { LitElement, css, html, nothing } from "lit";
import { FEATURES_TAG, loadFeatures } from "../ha/adapters/card-features";
import { HassContexts } from "../ha/context";
import type { Hass } from "../ha/types";

// Home Assistant's own card features (a brightness bar, fan speeds, climate modes...) drawn by its
// own `hui-card-features`, so every feature it has, and every one it adds, works here as in a tile
// card. That element comes with the dashboards; if it is not there yet, making a tile card loads it.

import type { FeatureConfig } from "./features-model";

interface FeaturesElement extends HTMLElement {
  hass?: Hass;
  context?: { entity_id?: string; area_id?: string };
  features?: FeatureConfig[];
  color?: string;
  position?: "bottom" | "inline";
  columns?: number;
}

const TAG = FEATURES_TAG;

export class TangramFeatures extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entity: {},
    area: {},
    features: { attribute: false },
    position: {},
    columns: { type: Number },
    color: {},
    tint: {},
    ready: { state: true },
    failed: { state: true },
  };
  declare hass: Hass;
  declare entity: string | undefined;
  /** For features about an area, such as Home Assistant's area controls. */
  declare area: string | undefined;
  declare features: FeatureConfig[];
  declare position: "bottom" | "inline";
  declare columns: number;
  declare color: string | undefined;
  /** The colour features are drawn in; Home Assistant's own sets it on the element itself. */
  declare tint: string | undefined;
  declare ready: boolean;
  declare failed: boolean;
  private element: FeaturesElement | undefined;
  private made = "";
  // Answers the features' own requests for states and the API (see context.ts).
  private readonly contexts = new HassContexts(this, () => this.hass);

  static override styles = css`
    :host {
      display: block;
      min-width: 0;
      pointer-events: auto;
    }
    .failed {
      margin: 0;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
  `;

  protected override willUpdate(): void {
    if (!this.ready && (this.entity || this.area)) {
      this.ready = customElements.get(TAG) !== undefined;
      if (!this.ready && !this.failed)
        void loadFeatures(this.entity ?? "sun.sun").then((ok) => {
          this.ready = ok;
          this.failed = !ok;
        });
    }
    if (!this.ready) return;
    // Made again when the features change: Home Assistant's own keeps a feature once made.
    const wanted = JSON.stringify([this.entity, this.area, this.features]);
    if (wanted !== this.made || !this.element) {
      this.made = wanted;
      this.element = document.createElement(TAG) as FeaturesElement;
      this.element.context = {
        ...(this.entity && { entity_id: this.entity }),
        ...(this.area && { area_id: this.area }),
      };
    }
    const el = this.element;
    el.hass = this.hass;
    el.features = this.features;
    el.position = this.position;
    el.columns = this.columns || 1;
    if (this.color) el.color = this.color;
    if (this.tint) el.style.setProperty("--feature-color", this.tint);
    else el.style.removeProperty("--feature-color");
    this.contexts.update();
  }

  override render() {
    if (this.failed) {
      return html`<p class="failed">
        Home Assistant's card features cannot be drawn in this version
      </p>`;
    }
    return this.ready ? this.element : nothing;
  }
}
define("tgs-features", TangramFeatures);
