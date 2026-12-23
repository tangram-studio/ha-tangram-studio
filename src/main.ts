import "./cards/cards";
import type { StudioProps } from "./studio/studio-panel";
import { VERSION } from "./version";

// The cards, plus the Studio panel element, which loads its
// implementation on first use.

const PANEL_TAG = "tangram-studio-panel";

/** Home Assistant sets these before and after the implementation has loaded. */
class StudioPanel extends HTMLElement {
  private readonly props: StudioProps = {};
  private update?: (props: StudioProps) => void;

  constructor() {
    super();
    // Home Assistant may make the panel and give it these before the class is defined. They are then
    // the element's own and hide the setters below, so they are taken off and set again.
    const early = this as unknown as Record<string, unknown>;
    for (const name of ["hass", "narrow", "route"]) {
      if (!Object.hasOwn(early, name)) continue;
      const value = early[name];
      delete early[name];
      early[name] = value;
    }
  }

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
