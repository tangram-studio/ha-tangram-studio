// A small history line along the bottom of a list or a button: Home Assistant's own graph footer
// (`hui-graph-header-footer`, made through its card helpers' `createHeaderFooterElement`, as its
// entities card makes it). Measured in 2026.11's frontend: options `entity`, `hours_to_show` (24),
// `detail` (1 or 2) and `limits`; it subscribes to history itself, opens more-info on a press, and
// draws its line in `--accent-color`, a fifth as high as it is wide. Ido, 2026-12-04: this one for
// now, a graph of our own later as a choice.
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { createHeaderFooter, type Made as FooterElement } from "../ha/adapters/card-helpers";
import type { Hass } from "../ha/types";
import type { GraphOptions } from "../schema/components";
import { cssColor } from "./style";

/** What Home Assistant's graph is given: its own options, nothing of ours. */
export function graphConfig(options: GraphOptions, entity: string | undefined) {
  return {
    type: "graph",
    entity: options.entity ?? entity,
    ...(options.hours_to_show !== undefined && { hours_to_show: options.hours_to_show }),
    ...(options.detail !== undefined && { detail: options.detail }),
    ...(options.limits && { limits: options.limits }),
  };
}

export class TangramGraph extends LitElement {
  static override properties = {
    hass: { attribute: false },
    options: { attribute: false },
    entity: { attribute: false },
    element: { state: true },
    failed: { state: true },
  };
  declare hass: Hass;
  declare options: GraphOptions;
  declare entity: string | undefined;
  declare element: FooterElement | undefined;
  declare failed: boolean;
  private made = "";

  static override styles = css`
    :host {
      display: block;
      /* Edge to edge along the card's bottom, as on Home Assistant's entities card. */
      margin: 4px calc(-1 * var(--tgs-padding-right, var(--tangram-padding, 8px)))
        calc(-1 * var(--tgs-padding-bottom, var(--tangram-padding, 8px)));
      overflow: hidden;
      border-radius: 0 0 var(--tangram-border-radius, var(--ha-card-border-radius, 12px))
        var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
    }
    .failed {
      margin: 0;
      padding: 4px var(--tgs-padding-right, var(--tangram-padding, 8px))
        var(--tgs-padding-bottom, var(--tangram-padding, 8px));
      font-size: 12px;
      color: var(--secondary-text-color);
    }
  `;

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("options") || changed.has("entity")) void this.make();
    if (this.element && this.hass) this.element.hass = this.hass;
  }

  private async make(): Promise<void> {
    const config = graphConfig(this.options ?? {}, this.entity);
    const wanted = JSON.stringify(config);
    if (wanted === this.made) return;
    this.made = wanted;
    if (!config.entity) {
      this.element = undefined;
      return;
    }
    const element = await createHeaderFooter(config);
    if (wanted !== this.made) return;
    this.failed = !element;
    if (!element) return;
    element.hass = this.hass;
    this.element = element;
  }

  override render() {
    if (this.failed) {
      return html`<p class="failed">Home Assistant's graph cannot be drawn in this version</p>`;
    }
    if (!this.element) return nothing;
    const color = this.options?.color;
    return html`<div style=${color ? `--accent-color: ${cssColor(color)}` : ""}>
      ${this.element}
    </div>`;
  }
}
customElements.define("tgs-graph", TangramGraph);
