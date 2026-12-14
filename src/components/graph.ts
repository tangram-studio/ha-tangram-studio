// A history line, edge to edge in a stack under a list or a button: Home Assistant's own graph footer
// (`hui-graph-header-footer`, made through its card helpers' `createHeaderFooterElement`, as its
// entities card makes it). Measured in 2026.11's frontend: options `entity`, `hours_to_show` (24),
// `detail` (1 or 2) and `limits`; it subscribes to history itself, opens more-info on a press, and
// draws its line in `--accent-color`, a fifth as high as it is wide. Decided 2026-12-04: this one for
// now, a graph of our own later as a choice.
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { createHeaderFooter, type Made as FooterElement } from "../ha/adapters/card-helpers";
import type { Hass } from "../ha/types";
import type { GraphConfig } from "../schema/components";
import { cssColor } from "./style";

/** What Home Assistant's graph is given: its own options, nothing of ours. */
export function graphConfig(options: Partial<GraphConfig>) {
  return {
    type: "graph",
    entity: options.entity,
    ...(options.hours_to_show !== undefined && { hours_to_show: options.hours_to_show }),
    ...(options.detail !== undefined && { detail: options.detail }),
    ...(options.limits && { limits: options.limits }),
  };
}

export class TangramGraph extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { attribute: false },
    element: { state: true },
    failed: { state: true },
  };
  declare hass: Hass;
  declare config: GraphConfig;
  declare element: FooterElement | undefined;
  declare failed: boolean;
  private made = "";

  static override styles = css`
    :host {
      /* Edge to edge: the card's corners round it, as on Home Assistant's entities card. */
      display: block;
      overflow: hidden;
    }
    .failed {
      margin: 0;
      padding: 8px;
      font-size: 12px;
      color: var(--secondary-text-color);
    }
  `;

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("config")) void this.make();
    if (this.element && this.hass) this.element.hass = this.hass;
  }

  private async make(): Promise<void> {
    const config = graphConfig(this.config ?? {});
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
    const color = this.config?.color;
    return html`<div style=${color ? `--accent-color: ${cssColor(color)}` : ""}>
      ${this.element}
    </div>`;
  }
}
customElements.define("tgs-graph", TangramGraph);
