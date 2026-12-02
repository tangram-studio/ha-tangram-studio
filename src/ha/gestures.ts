import { showActions } from "../components/action-list";
import { doesSomething, runAction, withDefaults, type ActionHost } from "./actions";

const HOLD_MS = 500;
const DOUBLE_MS = 250;
const MOVE_PX = 10;

/** Pointer and keyboard gestures for one element; `host` is read afresh on every gesture. */
export class Gestures {
  private start?: { x: number; y: number };
  private holdTimer = 0;
  private tapTimer = 0;
  private held = false;
  /** The key being held down, Enter or Space. */
  private pressedKey: string | undefined;

  constructor(
    private readonly element: HTMLElement,
    private readonly host: () => ActionHost,
  ) {}

  readonly down = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.cancel();
    this.held = false;
    this.start = { x: event.clientX, y: event.clientY };
    this.holdTimer = window.setTimeout(() => {
      this.held = true;
      this.run("hold");
    }, HOLD_MS);
  };

  readonly move = (event: PointerEvent): void => {
    if (!this.start) return;
    if (Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > MOVE_PX) {
      this.cancel();
    }
  };

  readonly up = (): void => {
    const tapped = this.start !== undefined && !this.held;
    this.cancel();
    if (tapped) this.tap();
  };

  /**
   * The keyboard, as a finger: Enter or Space taps, held for half a second holds, pressed twice
   * quickly double-taps. Shift+F10 or the Menu key lists every action, for whoever cannot hold.
   */
  readonly key = (event: KeyboardEvent): void => {
    if (event.target !== event.currentTarget) return;
    const control = event.currentTarget as HTMLElement;
    if ((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu") {
      event.preventDefault();
      showActions(control, this.element, this.host());
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (event.repeat || this.pressedKey) return;
    if (!doesSomething(withDefaults(this.host()).hold_action)) return this.tap();
    this.pressedKey = event.key;
    this.held = false;
    this.holdTimer = window.setTimeout(() => {
      this.held = true;
      this.run("hold");
    }, HOLD_MS);
    const release = (up: Event) => {
      if (up instanceof KeyboardEvent && up.key !== this.pressedKey) return;
      control.removeEventListener("keyup", release);
      control.removeEventListener("blur", release);
      const tapped = up.type === "keyup" && !this.held;
      window.clearTimeout(this.holdTimer);
      this.pressedKey = undefined;
      if (tapped) this.tap();
    };
    control.addEventListener("keyup", release);
    control.addEventListener("blur", release);
  };

  /** A tap reported by something lying over the element, such as a slider. */
  press(gesture: "tap" | "hold" = "tap"): void {
    if (gesture === "tap") this.tap();
    else this.run("hold");
  }

  readonly cancel = (): void => {
    window.clearTimeout(this.holdTimer);
    this.start = undefined;
  };

  private tap(): void {
    if (!doesSomething(withDefaults(this.host()).double_tap_action)) return this.run("tap");
    if (this.tapTimer) {
      window.clearTimeout(this.tapTimer);
      this.tapTimer = 0;
      return this.run("double_tap");
    }
    this.tapTimer = window.setTimeout(() => {
      this.tapTimer = 0;
      this.run("tap");
    }, DOUBLE_MS);
  }

  private run(gesture: "tap" | "hold" | "double_tap"): void {
    const host = withDefaults(this.host());
    if (doesSomething(host[`${gesture}_action`])) runAction(this.element, host, gesture);
  }
}
