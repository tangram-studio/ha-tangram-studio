import { css, html, nothing } from "lit";
import { availability } from "../ha/types";
import { doesSomething, withDefaults } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import type { ButtonConfig, SubButtonConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import { canSlide, type SliderPartConfig } from "./slider";
import "./sub-button";
import { entityName } from "./text";

export class TangramButton extends Part<ButtonConfig> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
        height: 100%;
      }
      .card {
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
        box-sizing: border-box;
        height: 100%;
        min-height: 56px;
        padding: var(--tangram-padding, 8px);
        border-radius: var(--tgs-radius);
        overflow: hidden;
      }
      .off .icon,
      .off .text {
        opacity: 0.5;
      }
      .surface,
      tgs-slider {
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      .surface {
        touch-action: manipulation;
        -webkit-touch-callout: none;
      }
      .surface[role="button"] {
        cursor: pointer;
      }
      :focus-visible {
        outline-offset: -2px;
      }
      .row {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        pointer-events: none;
      }
      .vertical .row {
        flex-direction: column;
        text-align: center;
      }
      .row,
      .bottom {
        position: relative;
      }
      .icon {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        --tgs-icon-size: var(--tangram-icon-size, 24px);
        width: calc(var(--tgs-icon-size) + 16px);
        height: calc(var(--tgs-icon-size) + 16px);
        border-radius: var(--tangram-icon-radius, 50%);
        background: var(--tgs-surface);
      }
      .text {
        flex: 1 1 0;
        min-width: 0;
        max-width: 100%;
        line-height: 1.3;
      }
      .vertical .text {
        flex: none;
      }
      .title {
        font-size: var(--tangram-title-size, 14px);
        font-weight: 500;
      }
      .subtitle {
        font-size: var(--tangram-subtitle-size, 12px);
        color: var(--secondary-text-color);
      }
      .subs {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 6px;
        min-width: 0;
      }
      .row .subs {
        flex: 0 1 auto;
        max-width: 60%;
      }
      .subs > * {
        pointer-events: auto;
      }
      .vertical .bottom {
        justify-content: center;
      }
      .bottom {
        justify-content: flex-start;
        pointer-events: none;
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.config);

  override render() {
    if (!this.hass || !this.config) return nothing;
    const { config, hass } = this;
    const state = availability(hass, config.entity);
    const slider = this.sliderConfig();
    const sliding = slider !== undefined && canSlide(hass, slider);
    const subtitle = config.subtitle ?? (config.entity ? "state" : false);
    const line = (value: typeof config.title) => ({
      entity: config.entity,
      name: config.name,
      line: value!,
    });

    return html`<div
      class="card ${config.layout ?? "horizontal"} ${state === "ok" || state === "none" ? "" : "off"}"
    >
      ${this.surface(state !== "missing")}
      ${
        sliding
          ? html`<tgs-slider
              .hass=${hass}
              .config=${slider}
              @tgs-press=${() => this.gestures.press()}
            ></tgs-slider>`
          : nothing
      }
      <div class="row">
        ${
          (config.show_icon ?? true) && (config.entity || config.icon)
            ? html`<span class="icon"><tgs-icon .hass=${hass} .config=${config}></tgs-icon></span>`
            : nothing
        }
        <div class="text">
          <tgs-line class="title" .hass=${hass} .config=${line(config.title ?? "name")}></tgs-line>
          ${
            subtitle === false
              ? nothing
              : html`<tgs-line class="subtitle" .hass=${hass} .config=${line(subtitle)}></tgs-line>`
          }
        </div>
        ${this.subs(config.sub_buttons, "")}
      </div>
      ${this.subs(config.bottom_sub_buttons, "bottom")}
    </div>`;
  }

  private sliderConfig(): SliderPartConfig | undefined {
    const { entity, slider, name, color } = this.config;
    if (!entity || !slider || slider.enabled === false) return undefined;
    const { activation = "hold", min, max, step, read_only } = slider;
    return { activation, min, max, step, read_only, entity, name, color };
  }

  /** The tappable area. The slider lies over it and hands short presses back. */
  private surface(exists: boolean) {
    const actions = withDefaults(this.config);
    const usable =
      exists &&
      [actions.tap_action, actions.hold_action, actions.double_tap_action].some(doesSomething);
    if (!usable) return nothing;
    return html`<div
      class="surface"
      role="button"
      tabindex="0"
      aria-label=${entityName(this.hass, this.config.entity, this.config.name) || "Button"}
      @pointerdown=${this.gestures.down}
      @pointermove=${this.gestures.move}
      @pointerup=${this.gestures.up}
      @pointercancel=${this.gestures.cancel}
      @pointerleave=${this.gestures.cancel}
      @keydown=${this.gestures.key}
      @contextmenu=${(event: Event) => event.preventDefault()}
    ></div>`;
  }

  private subs(list: SubButtonConfig[] | undefined, extra: string) {
    if (!list?.length) return nothing;
    return html`<div class="subs ${extra}">
      ${list.map(
        (item) => html`<tgs-sub-button .hass=${this.hass} .config=${item}></tgs-sub-button>`,
      )}
    </div>`;
  }
}
customElements.define("tgs-button", TangramButton);
