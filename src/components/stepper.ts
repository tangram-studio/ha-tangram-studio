import { said } from "../ha/said";
import { define } from "../define";
import { haptic } from "../ha/adapters/actions";
import { css, html, nothing, unsafeCSS, type PropertyValues } from "lit";
import type { StepperConfig } from "../schema/components";
import { Part, shared } from "./base";
import { SUB_BACKGROUND, overFill } from "./near-colour";
import { formatValue, sliderModel, snap, type SliderModel } from "./slider-model";
import { entityName } from "./text";

const SETTLE_MS = 3000;

const OVER_FILL = unsafeCSS(
  Object.entries(overFill(SUB_BACKGROUND))
    .map(([name, value]) => `${name}: ${value};`)
    .join(" "),
);

export type StepperPartConfig = Omit<StepperConfig, "type">;

/** Minus, the value, plus. Quick presses add up and are sent once. */
export class TangramStepper extends Part<StepperPartConfig> {
  static override properties = { ...Part.properties, pending: { state: true } };
  declare pending: number | undefined;
  private timer = 0;
  /** Presses are still being collected. */
  private sending = false;

  static override styles = [
    shared,
    css`
      :host {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        border-radius: var(--tangram-sub-radius, 18px);
        background: var(--tangram-sub-background, var(--tgs-surface));
        ${OVER_FILL}
        color: var(--tangram-sub-color, var(--tgs-sub-text, inherit));
        box-shadow: inset 0 0 0 var(--tangram-sub-border-width, 0px)
          var(--tangram-border-color, var(--divider-color));
      }
      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: var(--tangram-sub-height, 36px);
        height: var(--tangram-sub-height, 36px);
        padding: 0;
        border: 0;
        border-radius: var(--tangram-sub-radius, 18px);
        background: none;
        color: inherit;
        cursor: pointer;
        touch-action: manipulation;
        --mdc-icon-size: var(--tangram-sub-icon-size, 20px);
      }
      button[aria-disabled="true"] {
        opacity: 0.4;
        cursor: default;
      }
      output {
        min-width: 44px;
        font-size: var(--tangram-sub-text-size, 12px);
        font-weight: 500;
        text-align: center;
        white-space: nowrap;
        font-variant-numeric: tabular-nums;
      }
      /* Its fill is taken away: an outline stands for it. */
      @media (forced-colors: active) {
        :host {
          outline: 1px solid ButtonBorder;
          outline-offset: -1px;
        }
      }
    `,
  ];

  private model(): SliderModel | undefined {
    const entity = this.hass.states[this.now.entity];
    const temperatureUnit = this.hass.config?.unit_system?.temperature;
    return entity && sliderModel(entity, { ...this.now, temperatureUnit });
  }

  /**
   * It has no target now, but does at other times: unavailable, or a thermostat that is off. It
   * stays, faded, so that the card keeps its height.
   */
  private get waits(): boolean {
    const entity = this.hass.states[this.now.entity];
    if (!entity) return false;
    if (entity.state === "unavailable" || entity.state === "unknown") return true;
    const domain = entity.entity_id.split(".")[0];
    const features = Number(entity.attributes.supported_features) || 0;
    // Home Assistant's target temperature, and its range.
    if (domain === "climate") return (features & 3) !== 0;
    return domain === "water_heater" && (features & 1) !== 0;
  }

  protected override offers(): boolean {
    return !this.hass || !this.now || this.model() !== undefined || this.waits;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // A value that was already shown as set must not be lost by leaving the page.
    if (this.sending && this.pending !== undefined) this.send(this.pending);
    this.sending = false;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.pending = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.hass || !this.now || this.pending === undefined || this.sending) return;
    const model = this.model();
    if (model && !model.unset && Math.abs(model.value - this.pending) < model.step / 2) {
      window.clearTimeout(this.timer);
      this.timer = 0;
      this.pending = undefined;
    }
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now } = this;
    const found = this.model();
    if (!found && !this.waits) return nothing;
    const model: SliderModel = found ?? {
      value: 0,
      min: 0,
      max: 0,
      step: 1,
      unit: "",
      unset: true,
    };
    const value = this.pending ?? model.value;
    const unset = model.unset === true && this.pending === undefined;
    const label = unset ? "–" : formatValue(model, value, this.hass.locale?.language);
    const name = entityName(this.hass, now.entity, now.name);
    const can = model.write !== undefined && now.disabled !== true;
    return html`<button
        aria-label=${said(this.hass, "Decrease {name}").replace("{name}", name)}
        ?disabled=${!can}
        aria-disabled=${!can || value <= model.min ? "true" : "false"}
        @click=${() => this.change(-1)}
      >
        <ha-icon .icon=${now.icon_minus ?? "mdi:minus"}></ha-icon>
      </button>
      ${
        now.show_value === "never"
          ? nothing
          : html`<output
              aria-label=${name}
              aria-live=${this.pending === undefined ? "off" : "polite"}
              ><bdi>${label}</bdi></output
            >`
      }
      <button
        aria-label=${said(this.hass, "Increase {name}").replace("{name}", name)}
        ?disabled=${!can}
        aria-disabled=${!can || value >= model.max ? "true" : "false"}
        @click=${() => this.change(1)}
      >
        <ha-icon .icon=${now.icon_plus ?? "mdi:plus"}></ha-icon>
      </button>`;
  }

  private change(direction: 1 | -1): void {
    const model = this.model();
    if (!model?.write) return;
    const value = this.pending ?? model.value;
    // From a value between two steps, the first press goes to the next step, not past it.
    const steps = (value - model.min) / model.step;
    const next = direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
    const to = snap(model, Math.min(model.max, Math.max(model.min, model.min + next * model.step)));
    // At its limit a button keeps the focus, and does nothing.
    if (to === value) return;
    this.pending = to;
    if (this.now.haptic !== false) {
      haptic(this, "selection");
    }
    window.clearTimeout(this.timer);
    this.sending = true;
    this.timer = window.setTimeout(
      () => {
        this.sending = false;
        if (this.pending === undefined) return;
        this.send(this.pending);
        // If the entity doesn't follow, fall back to what it reports.
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          this.pending = undefined;
        }, SETTLE_MS);
      },
      (this.now.delay ?? 0.6) * 1000,
    );
  }

  private send(value: number): void {
    const call = this.model()?.write?.(value);
    if (!call) return;
    this.hass.callService(call.domain, call.service, call.data).catch(() => {
      this.pending = undefined;
    });
  }
}
define("tgs-stepper", TangramStepper);
