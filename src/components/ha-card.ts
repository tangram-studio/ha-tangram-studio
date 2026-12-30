import { define } from "../define";
import { LitElement, html, nothing, type PropertyValues } from "lit";
import { createCard, type Made as CardElement } from "../ha/adapters/card-helpers";
import { HassContexts } from "../ha/context";
import type { Hass } from "../ha/types";

/** Any other dashboard card, made by Home Assistant itself. */
export class TangramHaCard extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { attribute: false },
    element: { state: true },
    failed: { state: true },
    fallback: { attribute: false },
    over: { attribute: false },
  };
  declare hass: Hass;
  declare config: { card: Record<string, unknown> };
  declare element: CardElement | undefined;
  declare failed: string | undefined;
  /** Drawn in its place where Home Assistant's cards cannot be made at all, such as on a page of the site. */
  declare fallback: unknown;
  /** Options laid over the card's own. A change to them is given to the card without making it again. */
  declare over: Record<string, unknown> | undefined;
  private unmade = false;
  private made = "";
  private laid = "{}";
  // Answers the card's own requests for states and the API, so its newer parts, such as a tile's
  // features, show the made-up states in the Studio as the rest of the card does (see context.ts).
  private readonly contexts = new HassContexts(this, () => this.hass);

  protected override createRenderRoot(): this {
    // Cards expect to find their dashboard above them, so nothing of ours stands in between.
    return this;
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("config") && this.config) void this.make();
    if (this.element && this.config) this.lay(this.element);
    if (this.element && this.hass) this.element.hass = this.hass;
    this.contexts.update();
  }

  private lay(element: CardElement): void {
    const wanted = JSON.stringify(this.over ?? {});
    if (wanted === this.laid) return;
    if (!element.setConfig) {
      // Still loading: Home Assistant gives it its configuration first, once it is defined.
      void customElements.whenDefined(element.localName).then(() => {
        if (element === this.element && element.setConfig) this.lay(element);
      });
      return;
    }
    this.laid = wanted;
    element.setConfig({ ...this.config.card, ...this.over });
  }

  private async make(): Promise<void> {
    // Made again only when it is really another card: making one loses its state, such as a video.
    const wanted = JSON.stringify(this.config.card);
    if (wanted === this.made) return;
    this.made = wanted;
    try {
      const element = await createCard(this.config.card);
      if (wanted !== this.made) return;
      if (!element) {
        this.unmade = true;
        this.failed = "Home Assistant's cards cannot be made in this version of Home Assistant";
        return;
      }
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
      this.laid = "{}";
      this.unmade = false;
      this.failed = undefined;
      this.element = element;
    } catch (error) {
      this.failed = error instanceof Error ? error.message : String(error);
    }
  }

  override render() {
    if (this.failed && this.unmade && this.fallback !== undefined) return this.fallback;
    return this.failed ? html`<p role="alert">${this.failed}</p>` : (this.element ?? nothing);
  }
}
define("tgs-ha-card", TangramHaCard);
