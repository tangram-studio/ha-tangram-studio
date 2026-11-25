import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import "../components/frame";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import { resolveInstance, type Resolved, type Tangrams } from "../tangram/resolve";
import { ui } from "./ui";

/** An instance, drawn as a dashboard draws it. */
export class StudioPreview extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangrams: { attribute: false },
    instance: { attribute: false },
    quiet: { type: Boolean },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  declare instance: Node;
  /** Only the component; errors in one line. */
  declare quiet: boolean;
  private result?: Resolved;
  private good?: Extract<Resolved, { ok: true }>["config"];

  static override styles = [
    ui,
    css`
      :host {
        display: block;
      }
      .note {
        margin-top: 8px;
      }
    `,
  ];

  protected override willUpdate(changed: PropertyValues): void {
    if (!changed.has("tangrams") && !changed.has("instance")) return;
    const before = changed.get("instance") as Node | undefined;
    if (before && before.tangram !== this.instance.tangram) delete this.good;
    this.result = resolveInstance(this.instance, this.tangrams);
    if (this.result.ok) this.good = this.result.config;
  }

  override render() {
    const errors = this.result && !this.result.ok ? this.result.errors : [];
    return html`${
      this.good
        ? html`<tgs-frame .hass=${this.hass} .config=${this.good} editing></tgs-frame>`
        : nothing
    }
    ${
      errors.length === 0
        ? nothing
        : this.quiet
          ? html`<p class="dim">${errors[0]}</p>`
          : html`<div class="note error" role="alert">
              ${this.good ? "Showing the last version that works." : nothing}
              <ul>
                ${errors.map((error) => html`<li>${error}</li>`)}
              </ul>
            </div>`
    }`;
  }
}
customElements.define("tgs-studio-preview", StudioPreview);
