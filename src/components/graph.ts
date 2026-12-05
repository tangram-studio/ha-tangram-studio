// A small history line along the bottom of a list or a button: Home Assistant's own graph footer
// (`hui-graph-header-footer`, made through its card helpers' `createHeaderFooterElement`, as its
// entities card makes it). Measured in 2026.11's frontend: options `entity`, `hours_to_show` (24),
// `detail` (1 or 2) and `limits`; it subscribes to history itself, opens more-info on a press, and
// draws its line in `--accent-color`, a fifth as high as it is wide. Ido, 2026-12-04: this one for
// now, a graph of our own later as a choice.
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import type { GraphOptions } from "../schema/components";
import { cssColor } from "./style";

interface FooterElement extends HTMLElement {
  hass?: Hass;
}
interface Helpers {
  createHeaderFooterElement(config: Record<string, unknown>): FooterElement;
}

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
  };
  declare hass: Hass;
  declare options: GraphOptions;
  declare entity: string | undefined;
  declare element: FooterElement | undefined;
  private made = "";

  static override styles = css`
    :host {
      display: block;
      /* Edge to edge along the card's bottom, as on Home Assistant's entities card. */
      margin: 4px calc(-1 * var(--tangram-padding, 8px)) calc(-1 * var(--tangram-padding, 8px));
      overflow: hidden;
      border-radius: 0 0 var(--tangram-border-radius, var(--ha-card-border-radius, 12px))
        var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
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
    const helpers = (await window.loadCardHelpers?.()) as unknown as Helpers | undefined;
    if (!helpers?.createHeaderFooterElement || wanted !== this.made) return;
    const element = helpers.createHeaderFooterElement(config);
    element.hass = this.hass;
    this.element = element;
  }

  override render() {
    if (!this.element) return nothing;
    const color = this.options?.color;
    return html`<div style=${color ? `--accent-color: ${cssColor(color)}` : ""}>
      ${this.element}
    </div>`;
  }
}
customElements.define("tgs-graph", TangramGraph);
