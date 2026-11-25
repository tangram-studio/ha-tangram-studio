import { LitElement, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";

interface CardElement extends HTMLElement {
  hass?: Hass;
}
interface CardHelpers {
  createCardElement(config: Record<string, unknown>): CardElement;
}

declare global {
  interface Window {
    loadCardHelpers?: () => Promise<CardHelpers>;
  }
}

/** Any other dashboard card, made by Home Assistant itself. */
export class TangramHaCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { attribute: false },
    element: { state: true },
    failed: { state: true },
  };
  declare hass: Hass;
  declare config: { card: Record<string, unknown> };
  declare element: CardElement | undefined;
  declare failed: string | undefined;
  private made = "";

  protected override createRenderRoot(): this {
    // Cards expect to find their dashboard above them, so nothing of ours stands in between.
    return this;
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("config") && this.config) void this.make();
    if (this.element && this.hass) this.element.hass = this.hass;
  }

  private async make(): Promise<void> {
    // Made again only when it is really another card: making one loses its state, such as a video.
    const wanted = JSON.stringify(this.config.card);
    if (wanted === this.made) return;
    this.made = wanted;
    try {
      const helpers = await window.loadCardHelpers?.();
      if (!helpers || wanted !== this.made) return;
      const element = helpers.createCardElement(this.config.card);
      // A custom card that loads later asks to be made again.
      element.addEventListener(
        "ll-rebuild",
        (event) => {
          event.stopPropagation();
          this.made = "";
          void this.make();
        },
        { once: true },
      );
      element.hass = this.hass;
      this.failed = undefined;
      this.element = element;
    } catch (error) {
      this.failed = error instanceof Error ? error.message : String(error);
    }
  }

  override render() {
    return this.failed ? html`<p role="alert">${this.failed}</p>` : (this.element ?? nothing);
  }
}
customElements.define("tgs-ha-card", TangramHaCard);
