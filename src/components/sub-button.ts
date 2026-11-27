import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { availability, domainOf, isActive, stateColor } from "../ha/types";
import { doesSomething, withDefaults } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import type { SubButtonConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import type { TangramMenu } from "./menu";
import "./menu";
import { hasMenu } from "./menu-model";
import { cssColor } from "./style";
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
      ha-icon {
        --mdc-icon-size: 16px;
        flex: none;
      }
      .problem {
        color: var(--error-color);
      }
      .off {
        opacity: 0.5;
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.now);

  constructor() {
    super();
    this.addEventListener("tgs-menu", () => {
      this.renderRoot.querySelector<TangramMenu>("tgs-menu")?.open(this);
    });
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now: config, hass } = this;
    const state = availability(hass, config.entity);
    const actions = withDefaults(config);
    const usable =
      state !== "missing" &&
      config.disabled !== true &&
      [actions.tap_action, actions.hold_action, actions.double_tap_action].some(doesSomething);
    const name = entityName(hass, config.entity, config.name);
    const slider = sliderFor(config);
    const sliding = slider !== undefined && config.disabled !== true && canSlide(hass, slider);
    const menu = hasMenu(config.menu) ? config.menu : undefined;
    const domain = config.entity ? domainOf(config.entity) : "";
    const content =
      config.content ??
      (menu && !menu.items && domain.endsWith("select") ? ("state" as const) : undefined);
    const stateObj = config.entity ? hass.states[config.entity] : undefined;
    const tinted = config.tint === true && (!config.entity || isActive(stateObj));
    const own = config.color ? cssColor(config.color) : stateColor(stateObj);
    const background = tinted
      ? `color-mix(in srgb, ${own} var(--tangram-tint-opacity, 30%), transparent)`
      : config.background
        ? cssColor(config.background)
        : config.show_background === false
          ? "none"
          : undefined;
    const showIcon = config.show_icon ?? true;
    return html`<button
        class="${(state === "ok" || state === "none") && !config.disabled ? "" : "off"} ${slider ? "slides" : ""}"
        style=${styleMap({ background })}
        ?disabled=${!usable}
        aria-label=${name || nothing}
        title=${this.problems.join("\n") || name || nothing}
        aria-haspopup=${menu ? "menu" : nothing}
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
            ? html`<tgs-icon
                .hass=${hass}
                .config=${{
                  entity: config.entity,
                  icon: config.icon,
                  color: config.color,
                  picture: config.picture,
                  animation: config.icon_animation,
                }}
              ></tgs-icon>`
            : nothing
        }
        ${
          content === undefined
            ? nothing
            : html`<tgs-line
                .hass=${hass}
                .config=${{ entity: config.entity, name: config.name, line: content }}
              ></tgs-line>`
        }
        ${
          this.problems.length
            ? html`<ha-icon class="problem" icon="mdi:alert-circle"></ha-icon>`
            : menu && (menu.show_arrow ?? content !== undefined)
              ? html`<ha-icon class="arrow" aria-hidden="true" icon="mdi:chevron-down"></ha-icon>`
              : nothing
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
      }
      ${
        menu
          ? html`<tgs-menu
              .hass=${hass}
              .config=${{ entity: config.entity, name: config.name, menu }}
            ></tgs-menu>`
          : nothing
      }`;
  }
}
customElements.define("tgs-sub-button", TangramSubButton);
