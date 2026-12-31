import { define } from "./define";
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
    import("./studio/studio-panel").then(
      ({ mountStudio }) => {
        this.querySelector(":scope > [role=alert]")?.remove();
        this.update ??= mountStudio(this);
        this.update(this.props);
      },
      () => this.askReload(),
    );
  }

  /** A page left open over an update asks for a file that is no longer there. */
  private askReload(): void {
    if (this.querySelector(":scope > [role=alert]")) return;
    const said = document.createElement("div");
    said.setAttribute("role", "alert");
    said.style.cssText = "padding: 24px; color: var(--primary-text-color); font-size: 16px";
    const text = document.createElement("p");
    text.textContent =
      "The Studio could not be loaded. Tangram Studio may have been updated since this page was opened.";
    const button = document.createElement("button");
    button.textContent = "Reload the page";
    button.style.cssText =
      "min-height: 40px; padding: 0 16px; border: 0; border-radius: 20px; font: inherit; cursor: pointer; background: var(--primary-color); color: var(--text-primary-color)";
    button.addEventListener("click", () => location.reload());
    said.append(text, button);
    this.append(said);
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

define(PANEL_TAG, StudioPanel);

console.info(`Tangram Studio ${VERSION} loaded`);
