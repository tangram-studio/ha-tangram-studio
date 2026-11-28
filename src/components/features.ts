import { LitElement, css, nothing } from "lit";
import { HassContexts } from "../ha/context";
import type { Hass } from "../ha/types";

// Home Assistant's own card features (a brightness bar, fan speeds, climate modes...) drawn by its
// own `hui-card-features`, so every feature it has, and every one it adds, works here as in a tile
// card. That element comes with the dashboards; if it is not there yet, making a tile card loads it.

import type { FeatureConfig } from "./features-model";

interface FeaturesElement extends HTMLElement {
  hass?: Hass;
  context?: { entity_id?: string };
  features?: FeatureConfig[];
  color?: string;
  position?: "bottom" | "inline";
  columns?: number;
}

const TAG = "hui-card-features";
let loading: Promise<unknown> | undefined;

/** Resolves once Home Assistant's card features can be made, or never where there are none. */
export function loadFeatures(entity: string): Promise<unknown> {
  if (customElements.get(TAG)) return Promise.resolve();
  loading ??= (async () => {
    const helpers = await window.loadCardHelpers?.();
    helpers?.createCardElement({ type: "tile", entity, features: [{ type: "toggle" }] });
    await customElements.whenDefined(TAG);
  })().catch((error: unknown) => {
    loading = undefined;
    console.warn("Tangram Studio: could not load Home Assistant's card features", error);
  });
  return loading;
}

export class TangramFeatures extends LitElement {
  static override properties = {
    hass: { attribute: false },
    entity: {},
    features: { attribute: false },
    position: {},
    columns: { type: Number },
    color: {},
    tint: {},
    ready: { state: true },
  };
  declare hass: Hass;
  declare entity: string;
  declare features: FeatureConfig[];
  declare position: "bottom" | "inline";
  declare columns: number;
  declare color: string | undefined;
  /** The colour features are drawn in; Home Assistant's own sets it on the element itself. */
  declare tint: string | undefined;
  declare ready: boolean;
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
  `;

  protected override willUpdate(): void {
    if (!this.ready && this.entity) {
      this.ready = customElements.get(TAG) !== undefined;
      if (!this.ready) void loadFeatures(this.entity).then(() => (this.ready = true));
    }
    if (!this.ready) return;
    // Made again when the features change: Home Assistant's own keeps a feature once made.
    const wanted = JSON.stringify([this.entity, this.features]);
    if (wanted !== this.made || !this.element) {
      this.made = wanted;
      this.element = document.createElement(TAG) as FeaturesElement;
      this.element.context = { entity_id: this.entity };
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
    return this.ready ? this.element : nothing;
  }
}
customElements.define("tgs-features", TangramFeatures);
