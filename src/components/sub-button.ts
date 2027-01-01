import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { PLAIN_FILL, availability, domainOf, isActive, stateColor } from "../ha/types";
import { doesSomething, withDefaults } from "../ha/actions";
import { describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import type { SubButtonConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./icon";
import type { TangramMenu } from "./menu";
import "./menu";
import { hasMenu } from "./menu-model";
import { offersNothing } from "./offers";
import {
  CARD_COLOR,
  OVER_FILL,
  UNDER,
  isLight,
  legibleOn,
  rgbOf,
  stepOf,
  stepped,
  tooClose,
} from "./near-colour";
import { cssColor } from "./style";
import { canSlide, sliderFor, type PressEvent } from "./slider";
import { entityName, stateWords } from "./text";

/** Sub-buttons waiting to compare their tint with the card's, all read in one frame. */
const waiting = new Set<{ compare(): void }>();

function readSoon(sub: { compare(): void }): void {
  if (!waiting.size) {
    requestAnimationFrame(() => {
      const all = [...waiting];
      waiting.clear();
      for (const one of all) one.compare();
    });
  }
  waiting.add(sub);
}

export class TangramSubButton extends Part<Omit<SubButtonConfig, "type">> {
  protected override offers(): boolean {
    return !offersNothing(this.hass, this.now);
  }

  static override styles = [
    shared,
    css`
      :host {
        ${UNDER}
        display: inline-flex;
        min-width: 0;
        position: relative;
        --tgs-radius: var(--tangram-sub-radius, 18px);
        --tgs-around-text: var(--primary-text-color);
        /* A theme's colour for the lights of sub-buttons; unset, the light's own (stateColor). */
        --tgs-light-color: var(--tangram-sub-light-color);
        /* And one for everything else that is on, for the button to take. */
        --tgs-sub-active: var(--tangram-sub-active-color, var(--tangram-active-color));
      }
      :host([fill]) {
        flex: 1 1 0;
      }
      :host([fill]) button {
        flex: 1;
      }
      tgs-slider {
        position: absolute;
        inset: 0;
      }
      /* Colours to pick from say what they are, and need no icon under them. Text put there is still
         to be read: the colours are fainter, as over a card's. */
      button:not(.says):has(~ tgs-slider[colours]) > tgs-icon {
        visibility: hidden;
      }
      button.says ~ tgs-slider {
        --tgs-gradient-opacity: max(35%, var(--tangram-slider-opacity, 35%));
        --tgs-blocks-opacity: max(60%, var(--tangram-slider-opacity, 60%));
      }
      /* Its border, over a slider's fill too; drawn inside, so that it moves nothing. */
      :host::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: var(--tangram-sub-radius, 18px);
        box-shadow: inset 0 0 0 var(--tangram-sub-border-width, 0px)
          var(--tangram-border-color, var(--divider-color));
        pointer-events: none;
      }
      button.slides {
        flex: 1;
        min-width: 110px;
      }
      button {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        --tgs-pill-gap: 6px;
        gap: var(--tgs-pill-gap);
        min-width: 36px;
        max-width: 100%;
        width: var(--tgs-sub-width, auto);
        height: var(--tangram-sub-height, 36px);
        padding: 0 8px;
        border: 0;
        border-radius: var(--tangram-sub-radius, 18px);
        background: var(--tangram-sub-background, var(--tgs-surface));
        /* On a filled card, whose own text was made to read over the fill, what reads over this. */
        --primary-text-color: var(--tgs-sub-text, var(--tgs-around-text));
        color: var(--tangram-sub-color, var(--tgs-sub-text, inherit));
        font: inherit;
        font-size: var(--tangram-sub-text-size, 12px);
        cursor: pointer;
        touch-action: manipulation;
        --tgs-icon-size: var(--tangram-sub-icon-size, 20px);
        /* Tinted on and off, as Bubble Card's sub-buttons, in 0.5 s. */
        transition: background-color 0.5s ease-in-out;
      }
      button:not(.tinted) {
        ${OVER_FILL}
      }
      @media (prefers-reduced-motion: reduce) {
        button {
          transition: none;
        }
      }
      /* Beside text, as Bubble Card: a smaller icon, closer to it. */
      button.texted {
        --tgs-pill-gap: 4px;
        --tgs-icon-size: var(--tangram-sub-text-icon-size, 16px);
      }
      button.right {
        flex-direction: row-reverse;
      }
      button.top,
      button.bottom {
        flex-direction: column;
        gap: 2px;
        height: calc(var(--tangram-sub-height, 36px) + 16px);
        padding: 4px 8px;
      }
      button.bottom {
        flex-direction: column-reverse;
      }
      button:disabled {
        cursor: default;
      }
      ha-icon {
        --mdc-icon-size: 16px;
        flex: none;
      }
      /* Bubble Card's menu arrow: 24px at the end of the pill, right after what is before it
         (HA-10, live 2026-12-08: a 60px pill of a 20px icon and the arrow). */
      ha-icon.arrow {
        display: inline-flex;
        --mdc-icon-size: var(--tangram-arrow-size, 24px);
        margin-inline-start: calc(-1 * var(--tgs-pill-gap, 6px));
      }
      button.top ha-icon.arrow,
      button.bottom ha-icon.arrow {
        margin-inline-start: 0;
      }
      .problem {
        color: var(--error-color);
      }
      .off:not(.says),
      .off > tgs-icon {
        opacity: var(--tgs-off-opacity);
      }
      /* Fills are taken away: an outline stands for them, and the highlight for what is on. */
      @media (forced-colors: active) {
        :host::after {
          border: 1px solid ButtonBorder;
        }
        button.tinted {
          forced-color-adjust: none;
          background: Highlight !important;
          color: HighlightText !important;
        }
        button.tinted tgs-icon {
          --tgs-tinted-icon: HighlightText !important;
        }
      }
    `,
  ];

  static override properties = { ...Part.properties, command: { attribute: false } };
  /** One of the card's commands: it is called by what it does, without the entity's state. */
  declare command: boolean | undefined;

  private readonly gestures = new Gestures(this, () => this.now);

  constructor() {
    super();
    this.addEventListener("tgs-menu", () => {
      this.renderRoot.querySelector<TangramMenu>("tgs-menu")?.open(this);
    });
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.now) return;
    const { width } = this.now;
    this.toggleAttribute("fill", width === "fill");
    this.style.setProperty("--tgs-sub-width", typeof width === "number" ? `${width}px` : null);
  }

  /** How far its tint is stepped from the card's fill when the two are too close (Bubble Card's). */
  private apart: number | undefined;

  protected override updated(changed: PropertyValues): void {
    super.updated?.(changed);
    if (!this.renderRoot.querySelector("button.tinted")) {
      if (this.apart !== undefined) {
        this.apart = undefined;
        this.requestUpdate();
      }
      return;
    }
    // Read with every other sub-button's in the next frame: computed styles read one sub-button
    // at a time, between the writes of the next card, were worked out again for each.
    readSoon(this);
  }

  /** Called with the other reads of its frame. */
  compare(): void {
    if (!this.isConnected) return;
    const apart = this.stepFromCard();
    if (apart !== this.apart) {
      this.apart = apart;
      this.requestUpdate();
    }
  }

  /**
   * The card's fill is its slider's, or else its tint; both are drawn in the button holding this
   * sub-button. Colours are compared as computed, so themes and the light shade count.
   */
  private stepFromCard(): number | undefined {
    const button = this.renderRoot.querySelector<HTMLElement>("button.tinted");
    if (!button) return undefined;
    const own = rgbOf(getComputedStyle(button).textDecorationColor);
    const card = this.getRootNode() as ShadowRoot | Document;
    const slider = card.querySelector?.("tgs-slider")?.shadowRoot?.querySelector(".fill");
    const fill = slider ?? card.querySelector?.(".tint");
    // An empty fill (an off light, a closed cover) paints nothing to step from.
    const empty = !!slider && /inset\([^)]*100(\.0+)?%/.test(getComputedStyle(slider).clipPath);
    const against = !empty && fill ? rgbOf(getComputedStyle(fill).backgroundColor) : undefined;
    if (!own || !against || !tooClose(own, against)) return undefined;
    // Away from its own text, which may be white in light mode too.
    const text = rgbOf(getComputedStyle(button).color);
    return stepOf(!!text && isLight(text));
  }

  protected override get cssFace(): string {
    return "button";
  }

  protected override get face(): HTMLElement {
    return this.renderRoot.querySelector("button") ?? this;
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
    const slider = sliderFor(config, "sub_button");
    const sliding = slider !== undefined && config.disabled !== true && canSlide(hass, slider);
    const menu = hasMenu(config.menu) ? config.menu : undefined;
    const domain = config.entity ? domainOf(config.entity) : "";
    // `title: false` leaves only the icon, where a select's menu would show its value.
    const content =
      config.title === false
        ? undefined
        : (config.title ??
          (menu && !menu.items && domain.endsWith("select") ? ("state" as const) : undefined));
    const stateObj = config.entity ? hass.states[config.entity] : undefined;
    const tinted = config.tint === true && (!config.entity || isActive(stateObj));
    const own = config.color ? cssColor(config.color) : stateColor(stateObj);
    const tint = `var(--tangram-tint-color, ${own})`;
    const strength = "var(--tangram-sub-tint-opacity, 100%)";
    const filled = `${this.apart === undefined ? tint : stepped(tint, this.apart)} ${strength}`;
    // Dark on a bright fill and white on the rest, in light and dark mode alike. By the tint before
    // any step, so that an entity's is the same on every card.
    const onFill = `var(--tangram-sub-tinted-color, ${legibleOn(
      `color-mix(in srgb, ${tint} ${strength}, var(--tgs-card-color))`,
      undefined,
      "var(--tangram-sub-brightness-factor, 0.55)",
    )})`;
    const background = tinted
      ? `color-mix(in srgb, ${filled}, transparent)`
      : config.background
        ? cssColor(config.background)
        : undefined;
    const showIcon = config.show_icon ?? true;
    return html`<button
        class="${(state === "ok" || state === "none") && !config.disabled ? "" : "off"} ${slider ? "slides" : ""} ${config.icon_position ?? ""} ${content !== undefined && showIcon ? "texted" : ""} ${content === undefined ? "" : "says"} ${tinted ? "tinted" : ""}"
        style=${styleMap({
          ...(domain !== "light" && { "--tangram-active-color": "var(--tgs-sub-active)" }),
          ...(tinted && { ...CARD_COLOR, "--tgs-plain-active-color": PLAIN_FILL }),
          ...(!tinted && background && { "--tgs-sub-own": background }),
          background,
          color: tinted ? onFill : undefined,
          // Unseen: the tint before any step, for comparing with the card's fill.
          textDecorationColor: tinted ? tint : undefined,
        })}
        ?disabled=${!usable}
        aria-pressed=${this.command && config.tint !== undefined ? String(tinted) : nothing}
        aria-labelledby=${this.command ? "name" : content === undefined ? "name state" : content === "name" ? "line state" : "name line"}
        aria-describedby="actions"
        title=${this.problems.join("\n") || name || nothing}
        aria-haspopup=${menu ? "menu" : nothing}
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
          showIcon && (config.entity || config.icon)
            ? html`<tgs-icon
                style=${
                  // Left unset, the icon keeps its own colour (an unset variable falls back).
                  // A menu's is in the text colour, as a command's: it says what a press does.
                  // Off, not faded: Bubble Card fades only the card's own icon.
                  `--tangram-icon-off-opacity: var(--tangram-sub-icon-off-opacity, 1);--tgs-own-icon: var(--tangram-sub-icon-color${menu ? ", var(--primary-text-color)" : ""});${
                    tinted
                      ? `--tgs-tinted-icon: var(--tangram-sub-tinted-icon-color, ${onFill})`
                      : ""
                  }`
                }
                .hass=${hass}
                .config=${{
                  entity: config.entity,
                  icon: config.icon,
                  color: config.color,
                  picture: config.picture,
                  state_color: config.state_color,
                  animation: config.icon_animation,
                }}
              ></tgs-icon>`
            : nothing
        }
        ${
          content === undefined
            ? nothing
            : html`<tgs-line
                id="line"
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
      <span id="name" hidden>${name || "Button"}</span>
      <span id="state" hidden>${stateWords(hass, config.entity)}</span>
      <span id="actions" hidden>${describeActions(config, this.hass)}</span>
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
define("tgs-sub-button", TangramSubButton);
