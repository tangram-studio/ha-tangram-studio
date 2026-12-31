import { define } from "../define";
import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import { availability, isActive, stateColor } from "../ha/types";
import type { BadgeConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import type { TangramMenu } from "./menu";
import "./menu";
import { hasMenu } from "./menu-model";
import { cssColor } from "./style";
import { entityName, stateWords } from "./text";

/** A small pill for the top of a view. */
export class TangramBadge extends Part<Omit<BadgeConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: inline-flex;
        max-width: 100%;
      }
      button {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        max-width: 100%;
        height: var(--tangram-badge-height, var(--ha-badge-size, 36px));
        min-width: var(--tangram-badge-height, var(--ha-badge-size, 36px));
        padding: 0 12px;
        border: 1px solid var(--tangram-badge-border-color, var(--divider-color));
        border-radius: var(--tangram-badge-radius, var(--ha-badge-border-radius, 18px));
        background: var(
          --tangram-badge-background,
          var(--ha-card-background, var(--card-background-color))
        );
        color: inherit;
        font: inherit;
        cursor: pointer;
        touch-action: manipulation;
        filter: var(--tangram-filter, none);
        --tgs-icon-size: 18px;
      }
      button:disabled {
        cursor: default;
      }
      /* Unavailable: the icon fades, the words stay readable. */
      .off > tgs-icon,
      .disabled {
        opacity: var(--tgs-off-opacity);
      }
      .disabled > tgs-icon {
        opacity: 1;
      }
      .round {
        justify-content: center;
        padding: 0;
      }
      .text[hidden] {
        display: none;
      }
      .text {
        min-width: 0;
        text-align: start;
        line-height: 1.15;
      }
      .subtitle {
        font-size: 10px;
        color: var(--tangram-subtitle-color, var(--secondary-text-color));
      }
      .title {
        font-size: 12px;
        font-weight: 500;
      }
      /* The menu's arrow closes up to the end of the pill, as a sub-button's. */
      .arrow {
        display: inline-flex;
        --mdc-icon-size: 18px;
        margin-inline: -4px;
      }
      .problem {
        color: var(--error-color);
        --mdc-icon-size: 16px;
      }
    `,
  ];

  static override properties = { ...Part.properties, current: { attribute: false } };
  /** It goes where the page is now: "page", or "true" for a place on it. */
  declare current: "page" | "true" | undefined;

  private readonly gestures = new Gestures(this, () => this.now);

  constructor() {
    super();
    this.addEventListener("tgs-menu", () => {
      this.renderRoot.querySelector<TangramMenu>("tgs-menu")?.open(this);
    });
  }

  protected override get cssFace(): string {
    return "button";
  }

  protected override get face(): HTMLElement {
    return this.renderRoot.querySelector("button") ?? this;
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const state = availability(hass, now.entity);
    const usable =
      state !== "missing" &&
      now.disabled !== true &&
      Object.values(withDefaults(now)).some((a) => typeof a === "object" && doesSomething(a));
    const name = entityName(hass, now.entity, now.name);
    const stateObj = now.entity ? hass.states[now.entity] : undefined;
    const tinted = now.tint === true && (!now.entity || isActive(stateObj));
    const own = now.color ? cssColor(now.color) : stateColor(stateObj);
    const content = now.title ?? (now.entity ? "state" : "name");
    const menu = hasMenu(now.menu) ? now.menu : undefined;
    // Without a word to say, it is only its icon: round, as Home Assistant's.
    const wordless = !now.subtitle && (content === false || (content === "name" && !name));
    const line = (value: BadgeConfig["subtitle"]) => ({
      entity: now.entity,
      name: now.name,
      line: value,
    });
    return html`<button
        class="${(state === "ok" || state === "none") && !now.disabled ? "" : "off"} ${now.disabled ? "disabled" : ""} ${
          wordless && !menu ? "round" : ""
        }"
        style=${styleMap({
          background: tinted
            ? `color-mix(in srgb, var(--tangram-tint-color, ${own}) var(--tangram-badge-tint-opacity, 20%), var(--card-background-color))`
            : now.background
              ? cssColor(now.background)
              : undefined,
        })}
        ?disabled=${!usable}
        aria-labelledby=${wordless ? "name state" : now.subtitle === "name" || content === "name" ? "text" : "name text"}
        aria-current=${this.current ?? nothing}
        aria-describedby="actions"
        aria-haspopup=${menu ? "menu" : nothing}
        title=${this.problems.join("\n") || name || nothing}
        @pointerdown=${this.gestures.down}
        @pointermove=${this.gestures.move}
        @pointerup=${this.gestures.up}
        @pointercancel=${this.gestures.cancel}
        @pointerleave=${this.gestures.cancel}
        @keydown=${this.gestures.key}
        @click=${this.gestures.click}
        @contextmenu=${(event: Event) => event.preventDefault()}
      >
        ${
          this.problems.length
            ? html`<ha-icon class="problem" icon="mdi:alert-circle"></ha-icon>`
            : (now.show_icon ?? true) && (now.entity || now.icon)
              ? html`<tgs-icon
                  style=${tinted ? "--tgs-tinted-icon: var(--tangram-badge-tinted-icon-color)" : ""}
                  .hass=${hass}
                  .config=${{
                    entity: now.entity,
                    icon: now.icon,
                    color: now.color,
                    picture: now.picture,
                    state_color: now.state_color,
                    animation: now.icon_animation,
                  }}
                ></tgs-icon>`
              : nothing
        }
        <span class="text" id="text" ?hidden=${wordless}>
          ${
            !now.subtitle
              ? nothing
              : html`<tgs-line
                  class="subtitle"
                  .hass=${hass}
                  .config=${line(now.subtitle)}
                ></tgs-line>`
          }
          ${
            content === false
              ? nothing
              : html`<tgs-line class="title" .hass=${hass} .config=${line(content)}></tgs-line>`
          }
        </span>
        ${
          menu?.show_arrow
            ? html`<ha-icon class="arrow" aria-hidden="true" icon="mdi:chevron-down"></ha-icon>`
            : nothing
        }
      </button>
      <span id="name" hidden>${name || "Badge"}</span>
      <span id="state" hidden>${stateWords(hass, now.entity)}</span>
      <span id="actions" hidden>${describeActions(now, this.hass)}</span>
      ${
        menu
          ? html`<tgs-menu
              .hass=${hass}
              .config=${{ entity: now.entity, name: now.name, menu }}
            ></tgs-menu>`
          : nothing
      }`;
  }
}
define("tgs-badge", TangramBadge);
