// A history line, edge to edge in a stack under a list or a button: Home Assistant's own graph footer
// (`hui-graph-header-footer`, made through its card helpers' `createHeaderFooterElement`, as its
// entities card makes it). Measured in 2026.11's frontend: options `entity`, `hours_to_show` (24),
// `detail` (1 or 2) and `limits`; it subscribes to history itself, opens more-info on a press, and
// draws its line in `--accent-color`, a fifth as high as it is wide. Decided 2026-12-04: this one for
// now, a graph of our own later as a choice.
import { define } from "../define";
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

/** The `hass` the graph is given: its history made up where the entity is (the Studio's preview). */
export function graphHass(hass: Hass): Hass {
  const { connection, madeUpHistory } = hass;
  if (!madeUpHistory) return hass;
  const subscribeMessage: Hass["connection"]["subscribeMessage"] = async (
    callback,
    message,
    options,
  ) => {
    const { type, entity_ids: ids, start_time: from } = message;
    const id = type === "history/stream" && Array.isArray(ids) ? String(ids[0]) : undefined;
    const values = id === undefined ? undefined : madeUpHistory(id);
    if (!values) return connection.subscribeMessage(callback, message, options);
    // The graph takes its first message only once the subscription is on its way.
    await Promise.resolve();
    const start = Date.parse(String(from));
    const step = (Date.now() - start) / values.length;
    // Not on the hour, where a moment's difference would put a value in the next hour's average.
    const states = values.map((s, at) => ({
      s: String(s),
      lu: (start + (at + 0.3) * step) / 1000,
    }));
    callback({ states: { [id!]: states } } as never);
    return () => undefined;
  };
  return {
    ...hass,
    connection: new Proxy(connection, {
      get(target, key) {
        if (key === "subscribeMessage") return subscribeMessage;
        const own = Reflect.get(target, key) as unknown;
        return typeof own === "function" ? (own.bind(target) as unknown) : own;
      },
    }),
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
    if (this.element && this.hass) this.element.hass = graphHass(this.hass);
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
    element.hass = graphHass(this.hass);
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
define("tgs-graph", TangramGraph);
