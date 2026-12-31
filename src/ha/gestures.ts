import type { Hass } from "./types";
import { showActions } from "../components/action-list";
import { doesSomething, runAction, withDefaults, type ActionHost } from "./actions";

const HOLD_MS = 500;
const DOUBLE_MS = 250;
/** A press that moves further is no longer a hold; whether it is still a tap, the browser says. */
const MOVE_PX = 10;
/** How long after a press or a key the browser may still send its click. */
const CLICK_MS = 700;

/** A timer this late means that the page stood still; it then has this long to hear of the finger. */
const LATE_MS = 50;
const CATCH_UP_MS = 150;

/**
 * Runs `held` once a press has lasted `ms`, unless what it returns is called first. A page that stood
 * still meanwhile runs the timer before it hears that the finger has moved or gone, and the next frame
 * may come before that too: it waits a little longer then.
 */
export function afterHold(ms: number, held: () => void): () => void {
  let frame = 0;
  const due = performance.now() + ms;
  let timer = window.setTimeout(() => {
    const next = () => (frame = requestAnimationFrame(held));
    if (performance.now() - due > LATE_MS) timer = window.setTimeout(next, CATCH_UP_MS);
    else next();
  }, ms);
  return () => {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
}

let endGuard: (() => void) | undefined;

/**
 * A tap acts once the finger is lifted, and the browser sends its click only after that: to whatever is
 * there by then, such as a pop-up that the tap opened, or the page under one that it closed. That click
 * belongs to this press, so nothing but the element pressed gets it.
 */
function keepClickFrom(element: HTMLElement): void {
  endGuard?.();
  let last = performance.now();
  const guard = new AbortController();
  const { signal } = guard;
  const on = (name: string, run: (event: Event) => void): void =>
    window.addEventListener(name, run, { capture: true, signal });
  endGuard = () => guard.abort();
  on("pointerup", (event) => (last = event.timeStamp));
  for (const name of ["pointerdown", "keydown"]) on(name, () => guard.abort());
  on("click", (event) => {
    // One without a pointer is a screen reader's, or a key's.
    if (!event.isTrusted || !(event as MouseEvent).detail) return;
    guard.abort();
    if (event.timeStamp - last > CLICK_MS || event.composedPath().includes(element)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  });
}

/** Pointer and keyboard gestures for one element; `host` is read afresh on every gesture. */
export class Gestures {
  private start?: { x: number; y: number };
  private stopHold?: (() => void) | undefined;
  private tapTimer = 0;
  private held = false;
  private moved = false;
  /** The key being held down, Enter or Space. */
  private pressedKey: string | undefined;
  /** When a pointer or a key last did something here: the click that follows it says nothing new. */
  private handled = -Infinity;

  constructor(
    private readonly element: HTMLElement & { hass?: Hass },
    private readonly host: () => ActionHost,
  ) {}

  /**
   * A click with no press before it, as a screen reader or voice control sends to what it found by
   * its name: a tap. So is the one after a press that moved: a finger slips a little, and the
   * browser knows how far is still a tap on this screen. Its click after any other press or key says
   * nothing new.
   */
  readonly click = (event: Event): void => {
    if (event.timeStamp - this.handled < CLICK_MS) return;
    this.tap();
  };

  readonly down = (event: PointerEvent): void => {
    this.handled = event.timeStamp;
    if (event.button !== 0) return;
    this.cancel();
    this.held = false;
    this.moved = false;
    this.start = { x: event.clientX, y: event.clientY };
    this.stopHold = afterHold(HOLD_MS, () => {
      this.held = true;
      this.run("hold");
    });
  };

  readonly move = (event: PointerEvent): void => {
    if (!this.start) return;
    if (Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > MOVE_PX) {
      this.cancel();
      this.moved = true;
    }
  };

  readonly up = (event: PointerEvent): void => {
    this.handled = event.timeStamp;
    const tapped = this.start !== undefined && !this.held;
    if (this.moved && !this.held) this.handled = -Infinity;
    this.cancel();
    if (tapped) this.tap();
  };

  /**
   * The keyboard, as a finger: Enter or Space taps, held for half a second holds, pressed twice
   * quickly double-taps. Shift+F10 or the Menu key lists every action, for whoever cannot hold.
   */
  readonly key = (event: KeyboardEvent): void => {
    if (event.target !== event.currentTarget) return;
    this.handled = event.timeStamp;
    const control = event.currentTarget as HTMLElement;
    if ((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu") {
      event.preventDefault();
      showActions(control, this.element, this.host(), this.element.hass);
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    // Space clicks a button once it is let go.
    const letGo = (up: Event) => (this.handled = up.timeStamp);
    control.addEventListener("keyup", letGo, { once: true });
    if (event.repeat || this.pressedKey) return;
    if (!doesSomething(withDefaults(this.host()).hold_action)) return this.tap();
    this.pressedKey = event.key;
    this.held = false;
    this.stopHold = afterHold(HOLD_MS, () => {
      this.held = true;
      this.run("hold");
    });
    const release = (up: Event) => {
      if (up instanceof KeyboardEvent && up.key !== this.pressedKey) return;
      control.removeEventListener("keyup", release);
      control.removeEventListener("blur", release);
      const tapped = up.type === "keyup" && !this.held;
      this.stopHold?.();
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
    this.stopHold?.();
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
    if (!doesSomething(host[`${gesture}_action`])) return;
    keepClickFrom(this.element);
    runAction(this.element, host, gesture);
  }
}
