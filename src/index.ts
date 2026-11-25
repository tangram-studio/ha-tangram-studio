import "./cards/cards";
import type { StudioProps } from "./studio/studio-panel";
import { VERSION } from "./version";

// Loaded on every Home Assistant page: the cards, plus the Studio panel element, which loads its
// implementation on first use.

const PANEL_TAG = "tangram-studio-panel";

/** Home Assistant sets these before and after the implementation has loaded. */
class StudioPanel extends HTMLElement {
  private readonly props: StudioProps = {};
  private update?: (props: StudioProps) => void;

  connectedCallback(): void {
    void import("./studio/studio-panel").then(({ mountStudio }) => {
      this.update ??= mountStudio(this);
      this.update(this.props);
    });
  }

  set hass(hass: StudioProps["hass"]) {
    this.set({ hass });
  }
  set narrow(narrow: boolean) {
    this.set({ narrow });
  }
  set route(route: StudioProps["route"]) {
    this.set({ route });
  }

  private set(props: StudioProps): void {
    Object.assign(this.props, props);
    this.update?.(this.props);
  }
}

if (!customElements.get(PANEL_TAG)) customElements.define(PANEL_TAG, StudioPanel);

console.info(`Tangram Studio ${VERSION} loaded`);
