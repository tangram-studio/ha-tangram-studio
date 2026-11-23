import { VERSION } from "./version";

// Loaded on every Home Assistant page. Components register here as they are built.
// The Studio panel element is defined up front and loads its implementation on first use.

const PANEL_TAG = "tangram-studio-panel";

if (!customElements.get(PANEL_TAG)) {
  customElements.define(
    PANEL_TAG,
    class extends HTMLElement {
      connectedCallback(): void {
        void import("./studio/studio-panel").then(({ mountStudio }) => mountStudio(this));
      }
    },
  );
}

console.info(`Tangram Studio ${VERSION} loaded`);
