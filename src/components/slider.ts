import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { stateColor, type Hass } from "../ha/types";
import type { SliderConfig } from "../schema/components";
import { Part, shared } from "./base";
import { fraction, sliderModel, snap, valueAt, type SliderModel } from "./slider-model";
import { cssColor } from "./style";
import { entityName } from "./text";

const HOLD_MS = 200;
const MOVE_PX = 8;
const SETTLE_MS = 2000;

export type SliderPartConfig = Omit<SliderConfig, "type"> & {
  name?: string | undefined;
  color?: string | undefined;
};

export function canSlide(hass: Hass, config: SliderPartConfig): boolean {
  const entity = hass.states[config.entity];
  return entity !== undefined && sliderModel(entity, config) !== undefined;
}

/**
 * A slider filling its box. With `activation: hold` a short press is not used and is reported as
 * `tgs-press`, so the card underneath can treat it as a tap. Vertical movement always scrolls.
 */
export class TangramSlider extends Part<SliderPartConfig> {
  static override properties = {
    ...Part.properties,
    dragging: { state: true },
    pending: { state: true },
  };
  declare dragging: boolean;
  declare pending: number | undefined;

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        position: relative;
        overflow: hidden;
        border-radius: var(--tgs-radius);
        touch-action: pan-y;
      }
      .track {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
      }
      .track[aria-disabled="true"] {
        cursor: default;
      }
      :focus-visible {
        outline-offset: -2px;
      }
      .fill {
        position: absolute;
        inset: 0;
        transform-origin: left;
        opacity: 0.35;
        transition: transform 180ms ease-out;
      }
      .dragging .fill {
        transition: none;
        opacity: 0.5;
      }
      .value {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        font-size: 13px;
        font-weight: 600;
        pointer-events: none;
      }
      @media (prefers-reduced-motion: reduce) {
        .fill {
          transition: none;
        }
      }
    `,
  ];

  private start: { x: number; y: number; id: number } | undefined;
  private holdTimer = 0;
  private settleTimer = 0;

  constructor() {
    super();
    this.dragging = false;
  }

  private model(): SliderModel | undefined {
    const entity = this.hass.states[this.config.entity];
    return entity && sliderModel(entity, this.config);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.reset();
    window.clearTimeout(this.settleTimer);
    this.pending = undefined;
  }

  override render() {
    if (!this.hass || !this.config) return nothing;
    const model = this.model();
    if (!model) return nothing;
    const value = this.pending ?? model.value;
    const fill = styleMap({
      transform: `scaleX(${fraction({ ...model, value })})`,
      background: this.config.color
        ? cssColor(this.config.color)
        : stateColor(this.hass.states[this.config.entity]),
    });
    const label = `${value}${model.unit}`;
    return html`<div
      class="track ${this.dragging ? "dragging" : ""}"
      role="slider"
      tabindex="0"
      aria-label=${entityName(this.hass, this.config.entity, this.config.name)}
      aria-valuemin=${model.min}
      aria-valuemax=${model.max}
      aria-valuenow=${value}
      aria-valuetext=${label}
      aria-readonly=${model.write ? "false" : "true"}
      aria-disabled=${model.write ? "false" : "true"}
      @pointerdown=${this.down}
      @pointermove=${this.move}
      @pointerup=${this.up}
      @pointercancel=${this.reset}
      @keydown=${this.key}
      @contextmenu=${(event: Event) => event.preventDefault()}
    >
      <div class="fill" style=${fill}></div>
      ${this.dragging ? html`<div class="value">${label}</div>` : nothing}
    </div>`;
  }

  override updated(): void {
    // A slider that can't be set lets every press through to what it lies over.
    this.style.pointerEvents = this.hass && this.config && this.model()?.write ? "" : "none";
  }

  private position(event: PointerEvent): number {
    const box = this.getBoundingClientRect();
    return (event.clientX - box.left) / box.width;
  }

  private begin(event: PointerEvent, track: HTMLElement): void {
    const model = this.model();
    if (!model?.write || !this.start) return;
    track.setPointerCapture(event.pointerId);
    this.dragging = true;
    this.pending = valueAt(model, this.position(event));
  }

  private readonly down = (event: PointerEvent): void => {
    if (event.button !== 0 || this.start) return;
    const track = event.currentTarget as HTMLElement;
    this.start = { x: event.clientX, y: event.clientY, id: event.pointerId };
    if (!this.model()?.write) return;
    window.clearTimeout(this.settleTimer);
    if ((this.config.activation ?? "tap") === "tap") this.begin(event, track);
    else this.holdTimer = window.setTimeout(() => this.begin(event, track), HOLD_MS);
  };

  private readonly move = (event: PointerEvent): void => {
    if (!this.start || event.pointerId !== this.start.id) return;
    if (this.dragging) {
      const model = this.model();
      if (model) this.pending = valueAt(model, this.position(event));
    } else if (Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y) > MOVE_PX) {
      this.reset();
    }
  };

  private readonly up = (event: PointerEvent): void => {
    if (!this.start || event.pointerId !== this.start.id) return;
    const { dragging, pending } = this;
    this.reset();
    if (dragging && pending !== undefined) this.commit(pending);
    else this.dispatchEvent(new CustomEvent("tgs-press", { bubbles: true }));
  };

  private readonly reset = (): void => {
    window.clearTimeout(this.holdTimer);
    this.start = undefined;
    if (this.dragging) this.pending = undefined;
    this.dragging = false;
  };

  private readonly key = (event: KeyboardEvent): void => {
    const model = this.model();
    if (!model?.write) return;
    const value = this.pending ?? model.value;
    const page = Math.max(model.step, (model.max - model.min) / 10);
    const next: Record<string, number> = {
      ArrowRight: value + model.step,
      ArrowUp: value + model.step,
      ArrowLeft: value - model.step,
      ArrowDown: value - model.step,
      PageUp: value + page,
      PageDown: value - page,
      Home: model.min,
      End: model.max,
    };
    const target = next[event.key];
    if (target === undefined) return;
    event.preventDefault();
    this.commit(snap(model, Math.min(model.max, Math.max(model.min, target))));
  };

  /** Show the new value at once; if the entity doesn't follow, fall back to what it reports. */
  private commit(value: number): void {
    const call = this.model()?.write?.(value);
    if (!call) return;
    this.pending = value;
    window.clearTimeout(this.settleTimer);
    const settle = (): void => void (this.pending = undefined);
    this.settleTimer = window.setTimeout(settle, SETTLE_MS);
    this.hass.callService(call.domain, call.service, call.data).catch(settle);
  }
}
customElements.define("tgs-slider", TangramSlider);
