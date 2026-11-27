import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { stateColor } from "../ha/types";
import type { IconConfig } from "../schema/components";
import { Part, shared } from "./base";
import { cssColor } from "./style";

/** An icon, an entity's own icon, or its picture. Decorative: the text names the entity. */
export class TangramIcon extends Part<Omit<IconConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: inline-flex;
        --mdc-icon-size: var(--tgs-icon-size, 24px);
        width: var(--tgs-icon-size, 24px);
        height: var(--tgs-icon-size, 24px);
        align-items: center;
        justify-content: center;
        line-height: 0;
      }
      /* As blocks, so that no line box puts them on a baseline below the middle. */
      ha-icon,
      ha-state-icon {
        display: flex;
      }
      .spin {
        animation: tgs-spin 1.6s linear infinite;
      }
      .pulse {
        animation: tgs-pulse 1.4s ease-in-out infinite;
      }
      .blink {
        animation: tgs-blink 1s steps(1) infinite;
      }
      .shake {
        animation: tgs-shake 0.9s ease-in-out infinite;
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
      @keyframes tgs-shake {
        0%,
        60%,
        100% {
          transform: rotate(0);
        }
        15%,
        45% {
          transform: rotate(-12deg);
        }
        30% {
          transform: rotate(12deg);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .spin,
        .pulse,
        .blink,
        .shake {
          animation: none;
        }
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
    const { entity, icon, color, picture, animation } = this.now;
    const moving = animation && animation !== "none" ? animation : "";
    const stateObj = entity ? this.hass.states[entity] : undefined;
    const source = picture ? stateObj?.attributes.entity_picture : undefined;
    if (typeof source === "string") return html`<img src=${source} alt="" />`;
    const style = styleMap({
      color: color ? cssColor(color) : entity ? stateColor(stateObj) : "inherit",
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
customElements.define("tgs-icon", TangramIcon);
