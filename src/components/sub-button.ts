import { css, html, nothing } from "lit";
import { availability } from "../ha/types";
import { doesSomething, withDefaults } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import type { SubButtonConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import { canSlide, sliderFor, type PressEvent } from "./slider";
import { entityName } from "./text";

export class TangramSubButton extends Part<Omit<SubButtonConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: inline-flex;
        min-width: 0;
        position: relative;
        --tgs-radius: var(--tangram-sub-button-radius, 18px);
      }
      tgs-slider {
        position: absolute;
        inset: 0;
      }
      button.slides {
        flex: 1;
        min-width: 110px;
      }
      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        min-width: 36px;
        max-width: 100%;
        height: 36px;
        padding: 0 8px;
        border: 0;
        border-radius: var(--tangram-sub-button-radius, 18px);
        background: var(--tgs-surface);
        color: inherit;
        font: inherit;
        font-size: 13px;
        cursor: pointer;
        touch-action: manipulation;
        --tgs-icon-size: 18px;
      }
      button:disabled {
        cursor: default;
      }
      .off {
        opacity: 0.5;
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.config);

  override render() {
    if (!this.hass || !this.config) return nothing;
    const { config, hass } = this;
    const state = availability(hass, config.entity);
    const actions = withDefaults(config);
    const usable =
      state !== "missing" &&
      [actions.tap_action, actions.hold_action, actions.double_tap_action].some(doesSomething);
    const name = entityName(hass, config.entity, config.name);
    const slider = sliderFor(config);
    const sliding = slider !== undefined && canSlide(hass, slider);
    const showIcon = config.show_icon ?? true;
    return html`<button
        class="${state === "ok" || state === "none" ? "" : "off"} ${slider ? "slides" : ""}"
        ?disabled=${!usable}
        aria-label=${name || nothing}
        title=${name || nothing}
        @pointerdown=${this.gestures.down}
        @pointermove=${this.gestures.move}
        @pointerup=${this.gestures.up}
        @pointercancel=${this.gestures.cancel}
        @pointerleave=${this.gestures.cancel}
        @keydown=${this.gestures.key}
        @contextmenu=${(event: Event) => event.preventDefault()}
      >
        ${
          showIcon && (config.entity || config.icon)
            ? html`<tgs-icon .hass=${hass} .config=${config}></tgs-icon>`
            : nothing
        }
        ${
          config.content === undefined
            ? nothing
            : html`<tgs-line
                .hass=${hass}
                .config=${{ entity: config.entity, name: config.name, line: config.content }}
              ></tgs-line>`
        }
      </button>
      ${
        sliding
          ? html`<tgs-slider
              .hass=${hass}
              .config=${slider}
              @tgs-press=${(event: PressEvent) => this.gestures.press(event.detail)}
            ></tgs-slider>`
          : nothing
      }`;
  }
}
customElements.define("tgs-sub-button", TangramSubButton);
