import { LitElement, css, html } from "lit";
import { VERSION } from "../version";

// Placeholder Studio shell: proves the panel is registered, admin-only and loading this chunk.
class TangramStudioApp extends LitElement {
  static override styles = css`
    :host {
      display: block;
      padding: 24px;
      color: var(--primary-text-color);
      font-family: var(--ha-font-family-body, sans-serif);
    }
  `;

  override render() {
    return html`<h1>Tangram Studio</h1>
      <p>Version ${VERSION}. Nothing to show yet.</p>`;
  }
}

customElements.define("tangram-studio-app", TangramStudioApp);

export function mountStudio(host: HTMLElement): void {
  if (!host.querySelector("tangram-studio-app")) {
    host.append(document.createElement("tangram-studio-app"));
  }
}
