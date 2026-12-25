// Demo or Live, for the whole Studio. In a demo, the default, the preview works on its own copies
// of the entities: a press changes the copy and nothing reaches Home Assistant. Live, a press
// really does what it says, until testing ends. A variant is always a demo.
import { html, type ReactiveController, type ReactiveControllerHost } from "lit";

const KEY = "tangram-studio-live";
const CHANGED = "tgs-live-changed";

/** Whether presses in the Studio's previews really act. */
export function isLive(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setLive(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Not kept, but still changed for this page.
  }
  window.dispatchEvent(new CustomEvent(CHANGED, { detail: on }));
}

/** Redraws its host when the Studio goes live or back to a demo. */
export class LiveController implements ReactiveController {
  constructor(private readonly host: ReactiveControllerHost) {
    host.addController(this);
  }
  get live(): boolean {
    return isLive();
  }
  private readonly changed = (): void => this.host.requestUpdate();
  hostConnected(): void {
    window.addEventListener(CHANGED, this.changed);
  }
  hostDisconnected(): void {
    window.removeEventListener(CHANGED, this.changed);
  }
}

/** The switch: on, presses really act. */
export function liveSwitch(live: boolean, mocked = false) {
  return html`<label
    class="live-switch"
    title=${
      live
        ? `Live: presses in the preview really act${mocked ? ", except on made-up states" : ""}.`
        : "Demo: presses in the preview change only its copies of the entities, never Home Assistant."
    }
    ><ha-switch
      .checked=${live}
      @change=${(event: Event) => setLive((event.target as HTMLInputElement).checked)}
    ></ha-switch
    >Live</label
  >`;
}
