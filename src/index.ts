import "./cards/cards";
import { VERSION } from "./version";

// Loaded on every Home Assistant page: the cards, plus the Studio panel element, which loads its
// implementation on first use.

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
