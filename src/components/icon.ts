import { define } from "../define";
import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { doesSomething, withDefaults } from "../ha/actions";
import { Gestures } from "../ha/gestures";
import { isOff, isStateless, offIcon, stateColor } from "../ha/types";
import type { Action, IconConfig } from "../schema/components";
import { actionWords } from "../ha/action-words";
import { Part, shared } from "./base";
import { cssColor } from "./style";
import { entityName, stateWords } from "./text";

/**
 * An icon, an entity's own icon, or its picture. Inside another part it is decorative: the text
 * names the entity, and the part takes the presses. On its own (`standalone`) it takes them itself,
 * with the same defaults as every other part.
 */
export class TangramIcon extends Part<Omit<IconConfig, "type">> {
  static override properties = { ...Part.properties, standalone: { type: Boolean } };
  declare standalone: boolean;
  private readonly gestures = new Gestures(this, () => this.now);
  static override styles = [
    shared,
    css`
      :host {
        position: relative;
        display: inline-flex;
        --mdc-icon-size: var(--tgs-icon-size, 24px);
        width: var(--tgs-icon-size, 24px);
        height: var(--tgs-icon-size, 24px);
        align-items: center;
        justify-content: center;
        line-height: 0;
      }
      /* On its own, and not in the size of what it is in. */
      :host([standalone]) {
        --tgs-icon-size: var(--tangram-icon-size, 24px);
      }
      /* As blocks, so that no line box puts them on a baseline below the middle. */
      ha-icon,
      ha-state-icon {
        display: flex;
        /* On and off, as Bubble Card's icon: its colour in 0.3 s. */
        transition: color 0.3s ease-in-out;
      }
      .press {
        display: inline-flex;
        width: 100%;
        height: 100%;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
        cursor: pointer;
        -webkit-tap-highlight-color: transparent;
      }
      .press:focus-visible {
        outline: 2px solid var(--tangram-focus-color, var(--primary-color));
        outline-offset: 2px;
      }
      .spin {
        animation: tgs-spin calc(1.6s / var(--tangram-motion-speed, 1)) linear infinite;
      }
      .pulse {
        animation: tgs-pulse calc(1.4s / var(--tangram-motion-speed, 1)) ease-in-out infinite;
      }
      .blink {
        animation: tgs-blink calc(1s / var(--tangram-motion-speed, 1)) steps(1) infinite;
      }
      .shake {
        animation: tgs-shake calc(0.9s / var(--tangram-motion-speed, 1)) ease-in-out infinite;
      }
      .glow {
        animation: tgs-glow calc(2.4s / var(--tangram-motion-speed, 1)) ease-in-out infinite;
      }
      .float {
        animation: tgs-float calc(3s / var(--tangram-motion-speed, 1)) ease-in-out infinite;
      }
      @keyframes tgs-spin {
        to {
          transform: rotate(1turn);
        }
      }
      @keyframes tgs-pulse {
        50% {
          opacity: 0.35;
        }
      }
      @keyframes tgs-blink {
        50% {
          opacity: 0;
        }
      }
      /* In the icon's own colour. */
      @keyframes tgs-glow {
        50% {
          filter: drop-shadow(0 0 calc(8px * var(--tangram-motion-strength, 1)) currentcolor);
        }
      }
      @keyframes tgs-float {
        50% {
          transform: translateY(calc(-3px * var(--tangram-motion-strength, 1)));
        }
      }
      @keyframes tgs-shake {
        0%,
        60%,
        100% {
          transform: rotate(0);
        }
        15%,
        45% {
          transform: rotate(calc(-12deg * var(--tangram-motion-strength, 1)));
        }
        30% {
          transform: rotate(calc(12deg * var(--tangram-motion-strength, 1)));
        }
      }
      @media (prefers-reduced-motion: reduce) {
        ha-icon,
        ha-state-icon {
          transition: none;
        }
        .spin,
        .pulse,
        .blink,
        .shake,
        .glow,
        .float {
          animation: none;
        }
      }
      .badge {
        position: absolute;
        top: var(--tgs-badge-at, -6px);
        inset-inline-end: var(--tgs-badge-at, -6px);
        display: inline-flex;
        align-items: center;
        gap: 1px;
        box-sizing: border-box;
        min-width: var(--tangram-icon-badge-size, 16px);
        height: var(--tangram-icon-badge-size, 16px);
        padding: 0 3px;
        border-radius: calc(var(--tangram-icon-badge-size, 16px) / 2);
        justify-content: center;
        color: var(--text-primary-color, #fff);
        font-size: 10px;
        font-weight: 600;
        line-height: 1;
        box-shadow: 0 0 0 1px var(--card-background-color, #fff);
        --mdc-icon-size: 12px;
      }
      .badge ha-icon {
        display: flex;
      }
      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        border-radius: var(--tangram-icon-radius, 50%);
      }
    `,
  ];

  override render() {
    if (!this.hass || !this.now) return nothing;
    const drawn = html`${this.glyph()}${this.badge()}`;
    const actions = this.standalone ? withDefaults(this.now) : undefined;
    const usable =
      !!actions &&
      [actions.tap_action, actions.hold_action, actions.double_tap_action].some(doesSomething);
    if (!usable) return drawn;
    const { entity, icon } = this.now;
    // Without an entity, by what it does, not by its picture's id.
    const does = Object.values(actions).find(
      (action) => typeof action === "object" && doesSomething(action),
    ) as Action | undefined;
    const name = entity
      ? [entityName(this.hass, entity), stateWords(this.hass, entity)].filter(Boolean).join(", ")
      : does
        ? actionWords(does, this.hass)
        : (icon ?? "");
    return html`<span
      class="press"
      role="button"
      tabindex="0"
      aria-label=${name}
      title=${name}
      @pointerdown=${this.gestures.down}
      @pointermove=${this.gestures.move}
      @pointerup=${this.gestures.up}
      @pointercancel=${this.gestures.cancel}
      @pointerleave=${this.gestures.cancel}
      @keydown=${this.gestures.key}
      @click=${this.gestures.click}
      @contextmenu=${(event: Event) => event.preventDefault()}
      >${drawn}</span
    >`;
  }

  private badge() {
    const badge = this.now.badge;
    if (!badge || (!badge.icon && !badge.text)) return nothing;
    return html`<span
      class="badge"
      aria-hidden="true"
      style=${styleMap({ background: badge.color ? cssColor(badge.color) : "var(--primary-color)" })}
      >${badge.icon ? html`<ha-icon .icon=${badge.icon}></ha-icon>` : nothing}${badge.text ?? ""}</span
    >`;
  }

  private glyph() {
    const { entity, icon, color, picture, animation, state_color } = this.now;
    const moving = animation && animation !== "none" ? animation : "";
    const stateObj = entity ? this.hass.states[entity] : undefined;
    const source =
      typeof picture === "string" ? picture : picture && stateObj?.attributes.entity_picture;
    if (typeof source === "string") return html`<img class=${moving} src=${source} alt="" />`;
    // Off, unavailable or missing, as Bubble Card draws it: in the text colour, or the colour
    // given, faded; a locked lock stays green (offIcon). Without state colours (list rows), Home Assistant's icon colour, as its rows.
    const off = !!entity && state_color !== false && isOff(stateObj);
    const style = styleMap({
      // On a tinted card, --tgs-tinted-icon (from --tangram-tinted-icon-color) wins when set.
      color: `var(--tgs-tinted-icon, ${
        color
          ? cssColor(color)
          : !entity
            ? "inherit"
            : state_color === false
              ? // A button may give these one colour (--tangram-plain-icon-color); a row may not.
                "var(--tgs-plain-icon, var(--state-icon-color))"
              : off
                ? `var(--tangram-icon-off-color, ${offIcon(stateObj).color})`
                : // A sub-button may give its icons one colour (--tangram-sub-icon-color), and a
                  // theme those of entities without on and off (--tangram-icon-color).
                  `var(--tgs-own-icon, ${
                    isStateless(stateObj)
                      ? `var(--tangram-icon-color, ${stateColor(stateObj)})`
                      : stateColor(stateObj)
                  })`
      })`,
      opacity: off ? `var(--tangram-icon-off-opacity, ${offIcon(stateObj).opacity})` : undefined,
    });
    // ha-icon and ha-state-icon are Home Assistant's own elements: they resolve every icon set.
    return stateObj && !icon
      ? html`<ha-state-icon
          class=${moving}
          style=${style}
          aria-hidden="true"
          .hass=${this.hass}
          .stateObj=${stateObj}
        ></ha-state-icon>`
      : html`<ha-icon
          class=${moving}
          style=${style}
          aria-hidden="true"
          .icon=${icon ?? "mdi:help-circle-outline"}
        ></ha-icon>`;
  }
}
define("tgs-icon", TangramIcon);
