import { haptic } from "../ha/adapters/actions";
import { css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { stateColor, type Hass } from "../ha/types";
import { defaultActivation, type SliderConfig, type SliderOptions } from "../schema/components";
import { Part, shared } from "./base";
import {
  formatValue,
  fraction,
  sliderModel,
  snap,
  valueAt,
  type SliderModel,
} from "./slider-model";
import { cssColor } from "./style";
import { entityName } from "./text";

const HOLD_MS = 200;
const PRESS_HOLD_MS = 500;
const MOVE_PX = 8;
const LIVE_MS = 200;
const SETTLE_MS = 3000;

export type SliderPartConfig = Omit<SliderConfig, "type">;
export type PressEvent = CustomEvent<"tap" | "hold">;

interface Host {
  entity?: string | undefined;
  name?: string | undefined;
  color?: string | undefined;
  slider?: SliderOptions | undefined;
}

/** The slider of a button or a sub-button, started as that kind of part's is by default. */
export function sliderFor(
  { entity, name, color, slider }: Host,
  host: "button" | "sub_button",
): SliderPartConfig | undefined {
  if (!entity || !slider || slider.enabled === false) return undefined;
  const activation = slider.activation ?? defaultActivation(host);
  return { ...slider, activation, entity, name, color };
}

function modelOf(hass: Hass, config: SliderPartConfig): SliderModel | undefined {
  const entity = hass.states[config.entity];
  const temperatureUnit = hass.config?.unit_system?.temperature;
  return (
    entity &&
    sliderModel(entity, {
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
  /** Where the value was when the drag began, for relative dragging and for cancelling. */
  from: number;
  position: number;
  /** The press already did something, so releasing it is not a tap. */
  used: boolean;
}

/**
 * A slider filling its box. A press it does not use itself is reported as `tgs-press`, so the
 * button underneath can act on it. Scrolling across the slider's axis is never blocked until a
 * drag has begun.
 */
export class TangramSlider extends Part<SliderPartConfig> {
  static override properties = {
    ...Part.properties,
    reports: { type: Boolean },
    dragging: { state: true },
    pending: { state: true },
  };
  /** Report the value in `tgs-value` events, for the owner to show, instead of showing it. */
  declare reports: boolean;
  declare dragging: boolean;
  /** The value shown until the entity reports it. */
  declare pending: number | undefined;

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
        touch-action: pan-x;
      }
      .track[aria-disabled="true"] {
        cursor: default;
      }
      :focus-visible {
        outline-offset: -2px;
      }
      .gradient {
        position: absolute;
        inset: 0;
        /* Its colours are what is picked from, so a theme's faint fill does not wash them out. */
        opacity: max(35%, var(--tangram-slider-opacity, 35%));
      }
      .fill {
        position: absolute;
        inset: 0;
        opacity: var(--tangram-slider-opacity, var(--tgs-default-fill, 35%));
      }
      /* Bubble Card fills a light more lightly than the rest (0.7 to 1). */
      .fill.light {
        opacity: var(
          --tangram-light-slider-opacity,
          var(--tangram-slider-opacity, var(--tgs-default-fill, 35%))
        );
      }
      /* As Bubble Card's fill: to a new value, and its colour on and off, in 0.5 s. */
      .fill {
        transition:
          clip-path 0.5s ease-in-out,
          background-color 0.5s ease-in-out;
      }
      .thumb {
        position: absolute;
        box-sizing: border-box;
        border-radius: 3px;
        background: var(--tangram-slider-handle-color, var(--primary-text-color));
        box-shadow: 0 0 0 1px var(--card-background-color);
        pointer-events: none;
      }
      .dragging .fill {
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
        .fill {
          transition: none;
        }
      }
    `,
  ];

  private press: Press | undefined;
  private holdTimer = 0;
  private settleTimer = 0;
  private liveTimer = 0;
  private lastSent: number | undefined;

  constructor() {
    super();
    this.dragging = false;
    // Once a drag has begun, the page must not scroll under it.
    this.addEventListener(
      "touchmove",
      (event) => {
        if (this.dragging && this.activation !== "tap" && event.cancelable) event.preventDefault();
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

  private model(): SliderModel | undefined {
    return this.hass && this.now && modelOf(this.hass, this.now);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.release();
    window.clearTimeout(this.settleTimer);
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
    const vertical = this.direction === "up" || this.direction === "down";
    // At rest, the value as reported, unrounded, as Bubble Card fills it.
    const part = fraction({ ...model, value: this.pending ?? model.exact ?? model.value });
    const at = config.invert ? 1 - part : part;
    const show = config.show_value ?? "dragging";
    return html`<div
      class="track ${this.dragging ? "dragging" : ""} ${vertical ? "vertical" : ""}"
      role="slider"
      tabindex="0"
      aria-label=${entityName(hass, config.entity, config.name)}
      aria-orientation=${vertical ? "vertical" : "horizontal"}
      aria-valuemin=${model.min}
      aria-valuemax=${model.max}
      aria-valuenow=${value}
      aria-valuetext=${label}
      aria-readonly=${model.write ? "false" : "true"}
      aria-disabled=${model.write ? "false" : "true"}
      @pointerdown=${this.down}
      @pointermove=${this.move}
      @pointerup=${this.up}
      @pointercancel=${this.cancel}
      @keydown=${this.key}
      @contextmenu=${(event: Event) => event.preventDefault()}
    >
      ${
        model.gradient
          ? // While the light is off, the colours show only while dragging.
            unset && !this.dragging && hass.states[config.entity]?.state !== "on"
            ? nothing
            : this.gradient(model.gradient, at, vertical, unset)
          : this.fill(at)
      }
      ${
        !this.reports && (show === "always" || (show === "dragging" && this.dragging))
          ? html`<div class="value"><bdi>${label}</bdi></div>`
          : nothing
      }
    </div>`;
  }

  private reportValue(): void {
    const model = this.model();
    const show = this.now?.show_value ?? "dragging";
    let label = "";
    if (model && (show === "always" || (show === "dragging" && this.dragging))) {
      const unset = model.unset === true && this.pending === undefined;
      label = unset
        ? "–"
        : formatValue(model, this.pending ?? model.value, this.hass.locale?.language);
    }
    if (label === this.reported) return;
    this.reported = label;
    this.dispatchEvent(new CustomEvent("tgs-value", { detail: label }));
  }

  private fill(at: number) {
    const { color, entity, disabled } = this.now;
    const own = color ? cssColor(color) : stateColor(this.hass.states[entity], "fill");
    // Clipped rather than scaled, so a gradient stays where it is and is uncovered as it fills.
    const rest = `${((1 - at) * 100).toFixed(2)}%`;
    const side = { left: "right", right: "left", top: "bottom", bottom: "top" }[
      VECTORS[this.direction].origin as "left" | "right" | "top" | "bottom"
    ];
    const inset = ["top", "right", "bottom", "left"].map((edge) => (edge === side ? rest : "0"));
    return html`<div
      class="fill ${entity?.startsWith("light.") ? "light" : ""}"
      style=${styleMap({
        clipPath: `inset(${inset.join(" ")})`,
        background: disabled
          ? "var(--disabled-color, #bdbdbd)"
          : `var(--tgs-fill-color, var(--tangram-slider-color, ${own}))`,
      })}
    ></div>`;
  }

  private gradient(colors: string[], at: number, vertical: boolean, unset: boolean) {
    const { origin, gradient } = VECTORS[this.direction];
    const stops = this.now.invert ? [...colors].reverse() : colors;
    const thumb = vertical
      ? { left: "0", right: "0", height: "6px", [origin]: `calc(${at} * (100% - 6px))` }
      : { top: "0", bottom: "0", width: "6px", [origin]: `calc(${at} * (100% - 6px))` };
    return html`<div
        class="gradient"
        style=${styleMap({ background: `linear-gradient(${gradient}, ${stops.join(", ")})` })}
      ></div>
      ${unset ? nothing : html`<div class="thumb" style=${styleMap(thumb)}></div>`}`;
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
    const from = fraction({ ...model, value: press.from });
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
    this.haptic("light");
  }

  private readonly down = (event: PointerEvent): void => {
    if (event.button !== 0 || this.press) return;
    this.press = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
      from: 0,
      position: this.position(event),
      used: false,
    };
    if (!this.model()?.write) return;
    if (this.activation === "tap") this.begin(event);
    else if (this.activation === "hold") {
      this.holdTimer = window.setTimeout(() => this.begin(event), this.now.hold_time ?? HOLD_MS);
    } else {
      this.holdTimer = window.setTimeout(() => {
        if (this.press) this.press.used = true;
        this.report("hold");
      }, PRESS_HOLD_MS);
    }
  };

  private readonly move = (event: PointerEvent): void => {
    const { press } = this;
    if (!press || event.pointerId !== press.id) return;
    const model = this.model();
    if (this.dragging) {
      if (!model) return;
      this.pending = this.target(event, model, press);
      if (this.now.live) this.sendLive();
      return;
    }
    const dx = Math.abs(event.clientX - press.x);
    const dy = Math.abs(event.clientY - press.y);
    if (Math.hypot(dx, dy) <= MOVE_PX) return;
    const vertical = this.direction === "up" || this.direction === "down";
    const along = vertical ? dy > dx : dx > dy;
    window.clearTimeout(this.holdTimer);
    if (this.activation === "swipe" && along && !press.used) this.begin(event);
    else this.release();
  };

  private readonly up = (event: PointerEvent): void => {
    const { press, dragging, pending } = this;
    if (!press || event.pointerId !== press.id) return;
    this.release();
    if (dragging && pending !== undefined) this.commit(pending);
    else if (!press.used) this.report("tap");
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
    window.clearTimeout(this.holdTimer);
    window.clearTimeout(this.liveTimer);
    this.liveTimer = 0;
    this.press = undefined;
    this.dragging = false;
  }

  private readonly key = (event: KeyboardEvent): void => {
    const model = this.model();
    if (!model?.write) return;
    if (event.key === "Escape" && this.dragging) return this.cancel();
    const value = this.pending ?? model.value;
    const page = Math.max(model.step, (model.max - model.min) / 10);
    // The arrow towards where the fill grows raises the value, whichever way that is.
    const [more, less] = ARROWS[this.direction];
    const next: Record<string, number> = {
      [more]: value + model.step,
      [less]: value - model.step,
      // The other axis: up raises, as on any slider.
      ...(more === "ArrowUp" || more === "ArrowDown"
        ? { ArrowRight: value + model.step, ArrowLeft: value - model.step }
        : { ArrowUp: value + model.step, ArrowDown: value - model.step }),
      PageUp: value + page,
      PageDown: value - page,
      Home: model.min,
      End: model.max,
    };
    const target = next[event.key];
    if (target === undefined) return;
    event.preventDefault();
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
customElements.define("tgs-slider", TangramSlider);
