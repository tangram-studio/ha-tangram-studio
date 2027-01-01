import { define } from "../define";
import { haptic } from "../ha/adapters/actions";
import { css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { doesSomething } from "../ha/actions";
import { afterHold } from "../ha/gestures";
import { isMoving, stateColor, type Hass } from "../ha/types";
import {
  defaultActivation,
  type Action,
  type SliderConfig,
  type SliderOptions,
} from "../schema/components";
import { Part, shared } from "./base";
import {
  formatValue,
  fraction,
  sliderModel,
  snap,
  valueAt,
  type SliderModel,
} from "./slider-model";
import { stoppedModel } from "./slider-stops";
import { cssColor } from "./style";
import { entityName } from "./text";

const HOLD_MS = 200;
const PRESS_HOLD_MS = 500;
/** An upright slider under a finger, ready to drag: how much longer until it is a hold. */
const READY_MS = 600;
const MOVE_PX = 8;
const LIVE_MS = 200;
const SETTLE_MS = 3000;
/** Between the two taps that free a slider from its stops, and how near each other they are. */
const DOUBLE_MS = 250;
const DOUBLE_PX = 24;
/** How long it stays free once it is let go. */
const FREE_MS = 5000;

export type SliderPartConfig = Omit<SliderConfig, "type">;
export type PressEvent = CustomEvent<"tap" | "hold">;

interface Host {
  entity?: string | undefined;
  name?: string | undefined;
  color?: string | undefined;
  slider?: SliderOptions | undefined;
  double_tap_action?: Action | undefined;
}

/** The slider of a button or a sub-button, started as that kind of part's is by default. */
export function sliderFor(
  { entity: own, name, color, slider, double_tap_action }: Host,
  host: "button" | "sub_button",
): SliderPartConfig | undefined {
  const entity = slider?.entity ?? own;
  if (!entity || !slider || slider.enabled === false) return undefined;
  const activation = slider.activation ?? defaultActivation(host);
  // A double tap that does something of its own does not free the slider too.
  const free = doesSomething(double_tap_action) ? false : slider.free;
  // Another entity's value goes by that entity's name.
  return {
    ...slider,
    activation,
    free,
    entity,
    name: entity === own ? name : undefined,
    color,
    // A button has the room to write it.
    show_value: slider.show_value ?? (host === "button" ? "always" : "dragging"),
  };
}

/** `freed`: its whole range, whatever its stops. */
function modelOf(hass: Hass, config: SliderPartConfig, freed = false): SliderModel | undefined {
  const entity = hass.states[config.entity];
  const temperatureUnit = hass.config?.unit_system?.temperature;
  return (
    entity &&
    (config.stops && !freed ? stoppedModel : sliderModel)(entity, {
      ...config,
      temperatureUnit,
      read_only: config.read_only || config.disabled,
    })
  );
}

export const canSlide = (hass: Hass, config: SliderPartConfig): boolean =>
  modelOf(hass, config) !== undefined;

/** Whether any colour shows in a slider at rest: a fill, or the colours it is picked from. */
export function hasFill(hass: Hass, config: SliderPartConfig): boolean {
  const model = modelOf(hass, config);
  if (!model) return false;
  if (model.gradient) return !model.unset || hass.states[config.entity]?.state === "on";
  const part = fraction({ ...model, value: model.exact ?? model.value });
  return (config.invert ? 1 - part : part) > 0;
}

/** What a slider reports: its value in words, and whether only its place is kept. */
export interface SliderValue {
  label: string;
  quiet: boolean;
}

const VECTORS = {
  right: { origin: "left", gradient: "to right" },
  left: { origin: "right", gradient: "to left" },
  up: { origin: "bottom", gradient: "to top" },
  down: { origin: "top", gradient: "to bottom" },
} as const;

/** Per direction: the arrow key that raises the value and the one that lowers it. */
const ARROWS = {
  right: ["ArrowRight", "ArrowLeft"],
  left: ["ArrowLeft", "ArrowRight"],
  up: ["ArrowUp", "ArrowDown"],
  down: ["ArrowDown", "ArrowUp"],
} as const;

interface Press {
  x: number;
  y: number;
  id: number;
  /** When it began, as its event says. */
  at: number;
  /** Where the value was when the drag began, for relative dragging and for cancelling. */
  from: number;
  position: number;
  /** The press already did something, so releasing it is not a tap. */
  used: boolean;
  /** It went further than a tap does. */
  moved: boolean;
  /** The second tap, which freed the slider: only a drag sets anything. */
  frees: boolean;
  /** A drag along the slider may be the page's: it is the slider's only once held for a moment. */
  waits: boolean;
}

/**
 * A slider filling its box. A press it does not use itself is reported as `tgs-press`, so the
 * button underneath can act on it. Scrolling the page is never blocked until a drag has begun: an
 * upright one, which slides the way a page scrolls, takes a finger's drag only after a short hold.
 */
export class TangramSlider extends Part<SliderPartConfig> {
  static override properties = {
    ...Part.properties,
    reports: { type: Boolean },
    dragging: { state: true },
    pending: { state: true },
    freed: { state: true },
    ready: { state: true },
  };
  /** Report the value in `tgs-value` events, for the owner to show, instead of showing it. */
  declare reports: boolean;
  declare dragging: boolean;
  /** The value shown until the entity reports it. */
  declare pending: number | undefined;
  /** Not held to its stops for now. */
  declare freed: boolean;
  /** Held for long enough that a drag sets it, rather than scrolls the page. */
  declare ready: boolean;

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        position: relative;
        overflow: hidden;
        border-radius: var(--tgs-radius);
      }
      .track {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        cursor: pointer;
        touch-action: pan-y;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      .track.vertical {
        --tgs-edge-axis: to right;
        touch-action: pan-x;
      }
      /* The page scrolls the way it slides, until a short hold. */
      .track.vertical.waits {
        touch-action: pan-x pan-y;
      }
      .track[aria-disabled="true"] {
        cursor: default;
      }
      /* Over the fill, and clear of the border: a theme can give both the same colour. */
      .track:focus-visible {
        outline: none;
      }
      .track:focus-visible::after {
        content: "";
        position: absolute;
        inset: 3px;
        z-index: 1;
        border: 2px solid var(--tangram-focus-color, var(--primary-color));
        border-radius: calc(var(--tgs-radius) - 3px);
        pointer-events: none;
      }
      .gradient {
        position: absolute;
        inset: 0;
        /* Its colours are what is picked from: a card's text over them has its own (button.ts). */
        opacity: var(
          --tgs-gradient-opacity,
          var(--tangram-slider-colors-opacity, var(--tgs-slider-colors-opacity, 100%))
        );
      }
      .gradient.blocks {
        opacity: var(
          --tgs-blocks-opacity,
          var(--tangram-slider-colors-opacity, var(--tgs-slider-colors-opacity, 100%))
        );
      }
      .fill {
        position: absolute;
        inset: 0;
        opacity: var(--tangram-slider-opacity, 20%);
      }
      /* Bubble Card fills a light more lightly than the rest (0.7 to 1). */
      .fill.light {
        opacity: var(--tangram-light-slider-opacity, var(--tangram-slider-opacity, 20%));
      }
      /* As Bubble Card's fill: to a new value, and its colour on and off, in 0.5 s. */
      .fill {
        transition:
          clip-path 0.5s ease-in-out,
          background-color 0.5s ease-in-out;
      }
      /* What opens says where it is about every second: its fill goes on evenly, with no stop between. */
      .fill.moving {
        transition-duration: 1.1s, 0.5s;
        transition-timing-function: linear, ease-in-out;
      }
      /* A theme's line at the end of the fill: a full box moved with it, its far side drawn. Only
         its two ends show, clear of the text it would cross. */
      .edge {
        mask-image: linear-gradient(
          var(--tgs-edge-axis, to bottom),
          #000 min(8px, 25%),
          transparent 0 calc(100% - min(8px, 25%)),
          #000 0
        );
        position: absolute;
        inset: 0;
        box-sizing: border-box;
        border: 0 solid var(--tangram-slider-handle-color, var(--primary-text-color));
        transition: transform 0.5s ease-in-out;
        pointer-events: none;
      }
      .edge.moving {
        transition: transform 1.1s linear;
      }
      /* Where one stop ends and the next begins. */
      .mark {
        position: absolute;
        background: var(--tangram-slider-handle-color, var(--primary-text-color));
        opacity: 0.35;
        pointer-events: none;
      }
      .mark.gap {
        background: var(--card-background-color);
        opacity: 1;
      }
      .thumb {
        position: absolute;
        box-sizing: border-box;
        border-radius: 3px;
        background: var(--tangram-slider-handle-color, var(--primary-text-color));
        box-shadow: 0 0 0 1px var(--card-background-color);
        pointer-events: none;
      }
      .dragging .fill,
      .dragging .edge {
        transition: none;
      }
      .value {
        position: absolute;
        inset-inline-end: var(--tgs-value-end, 8px);
        top: 50%;
        transform: translateY(-50%);
        padding: var(--tgs-value-padding, 2px 6px);
        border-radius: 8px;
        background: var(
          --tgs-value-background,
          var(--tangram-value-background, var(--card-background-color))
        );
        opacity: var(--tgs-value-opacity, 1);
        font-size: 12px;
        font-weight: var(--tgs-value-weight, 600);
        pointer-events: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .fill,
        .edge {
          transition: none;
        }
      }
      /* The system's own few colours: the fill in its highlight, faint under the text, with its end. */
      @media (forced-colors: active) {
        .gradient {
          forced-color-adjust: none;
        }
        .fill,
        .fill.light {
          forced-color-adjust: none;
          background: Highlight !important;
          opacity: 0.35;
        }
        .edge {
          --tangram-slider-edge-width: 3px;
        }
        .thumb,
        .mark {
          forced-color-adjust: none;
          background: CanvasText;
        }
      }
    `,
  ];

  private press: Press | undefined;
  private stopHold?: (() => void) | undefined;
  private settleTimer = 0;
  private liveTimer = 0;
  private lastSent: number | undefined;
  /** A tap that waits to see whether a second one comes. */
  private tapped: { timer: number; x: number; y: number; send?: () => void } | undefined;
  private freeTimer = 0;

  constructor() {
    super();
    this.dragging = false;
    this.freed = false;
    this.ready = false;
    // Once a drag has begun, the page must not scroll under it.
    this.addEventListener(
      "touchmove",
      (event) => {
        const taken = (this.dragging && this.activation !== "tap") || this.ready;
        if (taken && event.cancelable) event.preventDefault();
      },
      { passive: false },
    );
  }

  private get activation() {
    return this.now.activation ?? "tap";
  }

  /** From the page's `dir`, which needs no styles: reading them per slider held up a page. */
  private get direction() {
    return this.now.direction ?? (this.matches(":dir(rtl)") ? "left" : "right");
  }

  private get upright(): boolean {
    return this.direction === "up" || this.direction === "down";
  }

  private model(): SliderModel | undefined {
    return this.hass && this.now && modelOf(this.hass, this.now, this.freed);
  }

  /** Whether a double tap, or Enter, frees it from its stops. */
  private canFree(model = this.model()): boolean {
    return model?.stops !== undefined && model.write !== undefined && this.now.free !== false;
  }

  private setFreed(freed: boolean): void {
    window.clearTimeout(this.freeTimer);
    if (freed === this.freed) return;
    window.clearTimeout(this.settleTimer);
    // Places in the list and values of the entity do not mix.
    this.pending = undefined;
    this.lastSent = undefined;
    this.freed = freed;
  }

  /** Back to its stops once it has been left alone. */
  private stayFree(): void {
    window.clearTimeout(this.freeTimer);
    if (this.freed) this.freeTimer = window.setTimeout(() => this.setFreed(false), FREE_MS);
  }

  /** Runs what a tap does once no second tap can come, or at once when none is waited for. */
  private tap(event: PointerEvent, run: () => void, send?: () => void): void {
    if (!this.canFree()) return run();
    this.tapped = {
      x: event.clientX,
      y: event.clientY,
      ...(send && { send }),
      timer: window.setTimeout(() => {
        this.tapped = undefined;
        run();
      }, DOUBLE_MS),
    };
  }

  /** Whether this press is the second tap of two; the first then does nothing. */
  private second(event: PointerEvent): boolean {
    const { tapped } = this;
    if (!tapped) return false;
    const near = Math.hypot(event.clientX - tapped.x, event.clientY - tapped.y) <= DOUBLE_PX;
    window.clearTimeout(tapped.timer);
    this.tapped = undefined;
    return near;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.release();
    window.clearTimeout(this.settleTimer);
    // A value picked just before a pop-up closed is still sent.
    if (this.tapped) {
      window.clearTimeout(this.tapped.timer);
      this.tapped.send?.();
      this.tapped = undefined;
    }
    this.setFreed(false);
    this.pending = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    const model = this.model();
    if (this.dragging && !model?.write) {
      this.release();
      this.pending = undefined;
    } else if (!this.dragging && model && !model.unset && this.pending !== undefined) {
      if (Math.abs(model.value - this.pending) <= model.step / 2) this.settle();
    }
  }

  private reported = "";

  override updated(): void {
    if (this.reports) this.reportValue();
    // For the sub-button under it, whose icon its colours would half cover.
    this.toggleAttribute("colours", this.renderRoot.querySelector(".gradient") !== null);
    // A slider that can't be set lets every press through to what it lies over.
    this.style.pointerEvents = this.model()?.write ? "" : "none";
  }

  override render() {
    const model = this.model();
    if (!model) return nothing;
    const { now: config, hass } = this;
    const value = this.pending ?? model.value;
    const unset = model.unset === true && this.pending === undefined;
    const label = unset ? "–" : formatValue(model, value, hass.locale?.language);
    const vertical = this.upright;
    // At rest, the value as reported, unrounded, as Bubble Card fills it.
    const part = fraction({ ...model, value: this.pending ?? model.exact ?? model.value });
    const at = config.invert ? 1 - part : part;
    return html`<div
      class="track ${this.dragging ? "dragging" : ""} ${vertical ? "vertical" : ""} ${this.activation === "tap" ? "" : "waits"}"
      role="slider"
      tabindex="0"
      aria-label=${entityName(hass, config.entity, config.name)}
      aria-orientation=${vertical ? "vertical" : "horizontal"}
      aria-valuemin=${model.min}
      aria-valuemax=${model.max}
      aria-valuenow=${model.stops ? Math.min(model.max, Math.max(0, Math.round(value))) : value}
      aria-valuetext=${label}
      aria-readonly=${model.write ? "false" : "true"}
      aria-disabled=${model.write ? "false" : "true"}
      @pointerdown=${this.down}
      @pointermove=${this.move}
      @pointerup=${this.up}
      @pointercancel=${this.cancel}
      @click=${this.clicked}
      @keydown=${this.key}
      @contextmenu=${(event: Event) => event.preventDefault()}
    >
      ${
        model.gradient
          ? // While the light is off, the colours show only while dragging.
            unset && !this.choosing && hass.states[config.entity]?.state !== "on"
            ? nothing
            : this.gradient(model, at, vertical, unset)
          : this.fill(at)
      }
      ${model.stops && (model.gradient || config.show_ticks) ? this.marks(model.stops.length, vertical, model.gradient !== undefined) : nothing}
      ${!this.reports && this.shows && !this.quiet ? html`<div class="value"><bdi>${label}</bdi></div>` : nothing}
    </div>`;
  }

  /** Its value is to be read: while it is dragged, freed, or just set to a stop. */
  private get shows(): boolean {
    const show = this.now?.show_value ?? "dragging";
    return show === "always" || (show === "dragging" && this.busy);
  }

  private get busy(): boolean {
    return (
      this.dragging ||
      this.ready ||
      this.freed ||
      (this.now?.stops !== undefined && this.pending !== undefined)
    );
  }

  /** A light or a fan that is off: "0%" beside "Off" says nothing. Its place stays, so nothing moves. */
  private get quiet(): boolean {
    const { entity } = this.now;
    return !this.busy && /^(light|fan)\./.test(entity) && this.hass.states[entity]?.state === "off";
  }

  /** Colours to pick from show though the light is off: while dragging, and where any tap picks. */
  private get choosing(): boolean {
    return this.dragging || this.freed || (!!this.now.stops && this.activation === "tap");
  }

  private reportValue(): void {
    const model = this.model();
    let label = "";
    if (model && this.shows) {
      const unset = model.unset === true && this.pending === undefined;
      label = unset
        ? "–"
        : formatValue(model, this.pending ?? model.value, this.hass.locale?.language);
    }
    const quiet = label !== "" && this.quiet;
    const said = `${quiet} ${label}`;
    if (said === this.reported) return;
    this.reported = said;
    this.dispatchEvent(new CustomEvent<SliderValue>("tgs-value", { detail: { label, quiet } }));
  }

  private fill(at: number) {
    const { color, entity, disabled } = this.now;
    const own = color ? cssColor(color) : stateColor(this.hass.states[entity], "fill");
    const moving = isMoving(this.hass.states[entity]) ? "moving" : "";
    // Clipped rather than scaled, so a gradient stays where it is and is uncovered as it fills.
    const rest = `${((1 - at) * 100).toFixed(2)}%`;
    const side = { left: "right", right: "left", top: "bottom", bottom: "top" }[
      VECTORS[this.direction].origin as "left" | "right" | "top" | "bottom"
    ];
    const inset = ["top", "right", "bottom", "left"].map((edge) => (edge === side ? rest : "0"));
    return html`<div
        class="fill ${entity?.startsWith("light.") ? "light" : ""} ${moving}"
        style=${styleMap({
          clipPath: `inset(${inset.join(" ")})`,
          background: disabled
            ? "var(--disabled-color, #bdbdbd)"
            : `var(--tgs-fill-color, var(--tangram-slider-color, ${own}))`,
        })}
      ></div>
      <div
        class="edge ${moving}"
        style=${styleMap({
          [`border-${side}-width`]: "var(--tangram-slider-edge-width, 0px)",
          transform: `translate${side === "left" || side === "right" ? "X" : "Y"}(${side === "right" || side === "bottom" ? "-" : ""}${rest})`,
        })}
      ></div>`;
  }

  private gradient(
    { gradient: colors = [], stops: held }: SliderModel,
    at: number,
    vertical: boolean,
    unset: boolean,
  ) {
    const { origin, gradient } = VECTORS[this.direction];
    const order = this.now.invert ? [...colors].reverse() : colors;
    // A colour slider's stops are blocks of their colour; without stops one colour runs into the next.
    const end = (index: number) => `${((index / order.length) * 100).toFixed(2)}%`;
    const stops = held ? order.map((one, i) => `${one} ${end(i)} ${end(i + 1)}`) : order;
    const thumb = vertical
      ? { left: "0", right: "0", height: "6px", [origin]: `calc(${at} * (100% - 6px))` }
      : { top: "0", bottom: "0", width: "6px", [origin]: `calc(${at} * (100% - 6px))` };
    return html`<div
        class="gradient ${held ? "blocks" : ""}"
        style=${styleMap({ background: `linear-gradient(${gradient}, ${stops.join(", ")})` })}
      ></div>
      ${unset ? nothing : html`<div class="thumb" style=${styleMap(thumb)}></div>`}`;
  }

  private marks(count: number, vertical: boolean, whole: boolean) {
    const { origin } = VECTORS[this.direction];
    const [width, height] = [whole ? "100%" : "8px", "2px"];
    return Array.from({ length: count - 1 }, (_, i) => {
      const at = { [origin]: `calc(${(((i + 1) / count) * 100).toFixed(2)}% - 1px)` };
      const place = vertical
        ? { ...at, width, height, right: "0" }
        : { ...at, width: height, height: width, bottom: "0" };
      return html`<div class="mark ${whole ? "gap" : ""}" style=${styleMap(place)}></div>`;
    });
  }

  /** Where the pointer is along the slider: 0 at its minimum, 1 at its maximum. */
  private position(event: PointerEvent): number {
    const box = this.getBoundingClientRect();
    const along = {
      right: (event.clientX - box.left) / box.width,
      left: (box.right - event.clientX) / box.width,
      down: (event.clientY - box.top) / box.height,
      up: (box.bottom - event.clientY) / box.height,
    }[this.direction];
    return this.now.invert ? 1 - along : along;
  }

  private target(event: PointerEvent, model: SliderModel, press: Press): number {
    const position = this.position(event);
    if (!this.now.relative) return valueAt(model, position);
    const from = model.stops
      ? (press.from + 0.5) / model.stops.length
      : fraction({ ...model, value: press.from });
    return valueAt(model, from + position - press.position);
  }

  private begin(event: PointerEvent): void {
    const model = this.model();
    const track = this.renderRoot.querySelector(".track");
    if (!model?.write || !this.press || !track) return;
    track.setPointerCapture(event.pointerId);
    this.press.used = true;
    this.press.from = this.pending ?? model.value;
    this.lastSent = undefined;
    window.clearTimeout(this.settleTimer);
    this.dragging = true;
    this.pending = this.target(event, model, this.press);
    if (!this.ready) this.haptic("light");
  }

  /** A press that moved without sliding: still a tap where the browser sends a click for it. */
  private slipped = false;
  private readonly clicked = (): void => {
    if (!this.slipped) return;
    this.slipped = false;
    this.report("tap");
  };

  private readonly down = (event: PointerEvent): void => {
    if (event.button !== 0 || this.press) return;
    this.slipped = false;
    this.press = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      at: event.timeStamp,
      from: 0,
      position: this.position(event),
      used: false,
      moved: false,
      frees: false,
      waits: event.pointerType === "touch" && this.activation === "swipe" && this.upright,
    };
    window.clearTimeout(this.freeTimer);
    const second = this.second(event);
    if (!this.model()?.write) return;
    if (second) {
      this.press.frees = true;
      this.press.waits = false;
      this.ready = this.upright;
      this.setFreed(true);
      this.haptic("light");
    } else if (this.activation === "tap") this.begin(event);
    else if (this.activation === "hold") {
      this.stopHold = afterHold(
        this.now.hold_time !== undefined ? this.now.hold_time * 1000 : HOLD_MS,
        () => this.begin(event),
      );
    } else {
      const held = () => {
        if (this.press) this.press.used = true;
        this.ready = false;
        this.report("hold");
      };
      this.stopHold = !this.press.waits
        ? afterHold(PRESS_HOLD_MS, held)
        : afterHold(HOLD_MS, () => {
            this.ready = true;
            this.haptic("light");
            this.stopHold = afterHold(READY_MS, held);
          });
    }
  };

  private readonly move = (event: PointerEvent): void => {
    const { press } = this;
    if (!press || event.pointerId !== press.id) return;
    const model = this.model();
    const dx = Math.abs(event.clientX - press.x);
    const dy = Math.abs(event.clientY - press.y);
    press.moved ||= Math.hypot(dx, dy) > MOVE_PX;
    if (this.dragging) {
      if (!model) return;
      this.pending = this.target(event, model, press);
      // With stops, not before it is clear that this is no tap.
      if (this.now.live && (press.moved || !model.stops)) this.sendLive();
      return;
    }
    if (!press.moved) return;
    // By when the finger moved, not by the timer: a busy page runs that late, or hears of the finger
    // late, and would take a scroll for a hold.
    if (press.waits) this.ready = event.timeStamp - press.at >= HOLD_MS;
    const vertical = this.upright;
    const along = vertical ? dy > dx : dx > dy;
    this.stopHold?.();
    const drags = (this.activation === "swipe" && (!press.waits || this.ready)) || press.frees;
    if (drags && along && !press.used) this.begin(event);
    else {
      this.slipped = !press.used && !press.frees && this.activation !== "tap";
      this.release();
    }
  };

  private readonly up = (event: PointerEvent): void => {
    const { press, dragging, pending } = this;
    if (!press || event.pointerId !== press.id) return;
    this.release();
    if (dragging && pending !== undefined) {
      if (press.moved) this.commit(pending);
      else
        this.tap(
          event,
          () => this.commit(pending),
          () => this.send(pending),
        );
    } else if (!press.used && !press.frees) this.tap(event, () => this.report("tap"));
  };

  /** Give up the drag. Values already sent while dragging are taken back. */
  private readonly cancel = (): void => {
    const { press, dragging, lastSent } = this;
    this.release();
    if (!dragging || !press) return;
    this.pending = undefined;
    if (lastSent !== undefined && lastSent !== press.from) this.commit(press.from);
  };

  private release(): void {
    this.stopHold?.();
    window.clearTimeout(this.liveTimer);
    this.liveTimer = 0;
    this.press = undefined;
    this.ready = false;
    this.dragging = false;
    this.stayFree();
  }

  private readonly key = (event: KeyboardEvent): void => {
    const model = this.model();
    if (!model?.write) return;
    if (event.key === "Escape" && this.dragging) return this.cancel();
    if (event.key === "Escape" && this.freed) return this.setFreed(false);
    if (event.key === "Enter" && !event.repeat && (this.freed || this.canFree(model))) {
      event.preventDefault();
      this.setFreed(!this.freed);
      return this.stayFree();
    }
    const value = this.pending ?? model.value;
    // Between two stops, a step goes to the next one, either way.
    const up = model.stops ? Math.floor(value) + 1 : value + model.step;
    const down = model.stops ? Math.ceil(value) - 1 : value - model.step;
    const page = Math.max(model.step, (model.max - model.min) / 10);
    // The arrow towards where the fill grows raises the value, whichever way that is.
    const [more, less] = ARROWS[this.direction];
    const next: Record<string, number> = {
      [more]: up,
      [less]: down,
      // The other axis: up raises, as on any slider.
      ...(more === "ArrowUp" || more === "ArrowDown"
        ? { ArrowRight: up, ArrowLeft: down }
        : { ArrowUp: up, ArrowDown: down }),
      PageUp: value + page,
      PageDown: value - page,
      Home: model.min,
      End: model.max,
    };
    const target = next[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.stayFree();
    this.lastSent = undefined;
    this.commit(snap(model, Math.min(model.max, Math.max(model.min, target))));
  };

  private sendLive(): void {
    if (this.liveTimer) return;
    this.liveTimer = window.setTimeout(() => {
      this.liveTimer = 0;
      if (this.dragging && this.pending !== undefined) this.send(this.pending);
    }, LIVE_MS);
  }

  /** Show the value at once; if the entity doesn't follow, fall back to what it reports. */
  private commit(value: number): void {
    const model = this.model();
    if (!model?.write) return;
    this.pending = value;
    window.clearTimeout(this.settleTimer);
    const wait = SETTLE_MS + (this.now.transition ?? 0) * 1000;
    this.settleTimer = window.setTimeout(this.settle, wait);
    if (value === (this.lastSent ?? (model.unset ? undefined : model.value))) return;
    this.send(value);
    this.haptic("selection");
  }

  private send(value: number): void {
    const call = this.model()?.write?.(value);
    if (!call || value === this.lastSent) return;
    this.lastSent = value;
    this.hass.callService(call.domain, call.service, call.data).catch(() => {
      if (!this.dragging) this.settle();
    });
  }

  private readonly settle = (): void => {
    window.clearTimeout(this.settleTimer);
    this.pending = undefined;
  };

  private report(press: "tap" | "hold"): void {
    this.dispatchEvent(new CustomEvent("tgs-press", { detail: press }));
  }

  /** The companion apps listen for this event. */
  private haptic(type: "light" | "selection"): void {
    if (this.now.haptic === false) return;
    haptic(this, type);
  }
}
define("tgs-slider", TangramSlider);
