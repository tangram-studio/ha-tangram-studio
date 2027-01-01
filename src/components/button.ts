import { said } from "../ha/said";
import { define } from "../define";
import { css, html, nothing, type PropertyValues } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import {
  asItWorks,
  availability,
  domainOf,
  isActive,
  isAtWork,
  isLocked,
  isOff,
  isTinted,
  stateColor,
  type HassEntity,
} from "../ha/types";
import { doesSomething, withDefaults, type ActionHost } from "../ha/actions";
import { actionWords, describeActions } from "../ha/action-words";
import { Gestures } from "../ha/gestures";
import type { ButtonConfig, HaCardConfig, SubItem } from "../schema/components";
import { mostCommands } from "../schema/commands";
import { withArea } from "./area";
import { Part, shared } from "./base";
import { placeSubDividers } from "./divider";
import "./icon";
import { mostShown } from "./most-shown";
import { Sizes } from "./sizes";
import { neverOffers } from "./offers";
import type { TangramMenu } from "./menu";
import "./menu";
import { CARD_COLOR, UNDER, legibleOn, readableOn } from "./near-colour";
import { hasMenu } from "./menu-model";
import "./stepper";
import { cssColor } from "./style";
import { canSlide, hasFill, sliderFor, type PressEvent, type SliderValue } from "./slider";
import { COMMAND_LOOKS, commandButtons, isCommand } from "./command-buttons";
import { BESIDE, heldCard, heldCardIn } from "./held-card";
import { splitFeatures, type FeatureConfig } from "./features-model";
import "./features";
import "./sub-button";
import { entityName, spokenDisabled } from "./text";

export class TangramButton extends Part<ButtonConfig> {
  static override styles = [
    shared,
    heldCard,
    css`
      :host {
        display: block;
        height: 100%;
      }
      :host {
        ${UNDER}
        /* Worked out over its own tint, not over that of a button it stands in. */
        --tgs-title-over: initial;
        --tgs-subtitle-over: initial;
        /* For its sub-buttons, which have a colour of their own behind them: what that is over, and
           the text's colour before the tint changed it. */
        --tgs-filled: initial;
        --tgs-plain-text: var(--primary-text-color);
        --tgs-subtitle-color: var(
          --tangram-subtitle-color,
          color-mix(in srgb, var(--tgs-text-color) 92%, transparent)
        );
        container-type: inline-size;
      }
      .card {
        --tgs-plain-icon: var(--tangram-plain-icon-color);
        position: relative;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: var(--tangram-gap, 8px);
        box-sizing: border-box;
        height: 100%;
        min-height: var(--tangram-min-height, 56px);
        padding: var(--tangram-padding, 8px);
        border-radius: var(--tgs-radius);
        overflow: hidden;
      }
      /* Unavailable: the icon and the controls fade; what it is, and that it is away, stays
         readable. */
      .off .icon,
      .off tgs-stepper,
      .disabled .text {
        opacity: var(--tgs-off-opacity);
      }
      .subtitle.pulse {
        animation: tgs-text-pulse calc(1.4s / var(--tangram-motion-speed, 1)) ease-in-out infinite;
      }
      .subtitle.blink {
        animation: tgs-text-blink calc(1s / var(--tangram-motion-speed, 1)) steps(1) infinite;
      }
      @keyframes tgs-text-pulse {
        50% {
          opacity: 0.35;
        }
      }
      @keyframes tgs-text-blink {
        50% {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .subtitle.pulse,
        .subtitle.blink {
          animation: none;
        }
      }
      /* Disabled: everything in it greys, its own colours too, and nothing takes input. */
      .disabled tgs-sub-button,
      .disabled tgs-frame.held,
      .disabled tgs-stepper,
      .disabled .arrow {
        opacity: var(--tgs-off-opacity);
      }
      .disabled .icon,
      .disabled tgs-sub-button,
      .disabled tgs-frame.held,
      .disabled .tint {
        filter: grayscale(1);
      }
      .surface,
      .tint,
      .card > tgs-slider {
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      /* Colours to pick from, with the card's text over them: fainter, yet never washed out, and a
         few of them still told apart. */
      .card > tgs-slider {
        --tgs-gradient-opacity: max(35%, var(--tangram-slider-opacity, 35%));
        --tgs-blocks-opacity: max(60%, var(--tangram-slider-opacity, 60%));
      }
      .card {
        --tgs-tint-opacity: var(--tangram-tint-opacity, 0%);
      }
      /* A light in its own colour, as Bubble Card's: its own strength (70% in Bubble Card). */
      .card.light-tint {
        --tgs-tint-opacity: var(--tangram-light-tint-opacity, var(--tangram-tint-opacity, 0%));
      }
      /* Under a slider, whose fill already shows the state; Bubble Card draws none there. */
      .card.sliding {
        --tgs-tint-opacity: var(--tangram-slider-tint-opacity, var(--tangram-tint-opacity, 0%));
      }
      /* Over a colour, Home Assistant's grey second line is too faint: the text colour, a little lighter. */
      .card.tinted,
      .card.filled {
        --tgs-over-color: color-mix(
          in srgb,
          var(--tangram-title-color, var(--primary-text-color)) 92%,
          transparent
        );
      }
      .tint {
        opacity: var(--tgs-tint-opacity);
        /* On and off, as Bubble Card's: fades in its own colour over 1.5 s. */
        transition: opacity 1.5s ease;
      }
      .card:not(.tinted) > .tint {
        opacity: 0;
      }
      @media (prefers-reduced-motion: reduce) {
        .tint {
          transition: none;
        }
      }
      /* Bubble Card's cover background: blurred by 50px at 50%, clipped to the card's corners. */
      .artworks {
        position: absolute;
        inset: 0;
        border-radius: inherit;
        overflow: hidden;
        pointer-events: none;
      }
      .artwork {
        position: absolute;
        inset: 0;
        background-size: cover;
        background-position: center;
        filter: blur(var(--tangram-artwork-blur, 50px));
        opacity: 0;
        transition: opacity 2s ease;
      }
      .artwork.now {
        opacity: var(--tangram-artwork-opacity, 50%);
        animation: tgs-artwork-in 2s ease;
      }
      @keyframes tgs-artwork-in {
        from {
          opacity: 0;
        }
      }
      .tinted .icon,
      .tinted .icon.on {
        /* Left unset, the icon keeps its own colour (an unset variable falls back). */
        --tgs-tinted-icon: var(--tangram-tinted-icon-color, var(--tangram-icon-on-color));
      }
      .surface {
        touch-action: manipulation;
        -webkit-touch-callout: none;
      }
      .surface[role="button"] {
        cursor: pointer;
      }
      /* Clear of the border, however wide: a theme can give both the same colour. */
      :focus-visible {
        outline-offset: -5px;
      }
      .row {
        display: flex;
        align-items: center;
        gap: var(--tangram-content-gap, 10px);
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
      /* Much taller than it needs: its icon and controls at the top, what it is at the bottom. */
      .tall {
        justify-content: space-between;
        padding-block: calc(var(--tangram-padding, 8px) + 4px);
        padding-inline: calc(var(--tangram-padding, 8px) + 4px);
      }
      .tall.spread .row {
        flex: 1;
        flex-wrap: wrap;
        align-content: space-between;
      }
      .tall.spread .row > .icon {
        margin-inline-end: auto;
      }
      .tall.spread .row > .text {
        flex-basis: 100%;
        order: 1;
      }
      .icon {
        display: inline-flex;
        flex: none;
        align-items: center;
        justify-content: center;
        --tgs-icon-size: var(--tangram-icon-size, 24px);
        /* 42px around a 24px icon, as Bubble Card's. */
        width: calc(var(--tgs-icon-size) + 18px);
        height: calc(var(--tgs-icon-size) + 18px);
        /* It reaches 1px into the padding above and below, so the card stays 56px high. */
        margin-block: -1px;
        border-radius: var(--tangram-icon-radius, 50%);
        background: var(--tangram-icon-background, var(--tgs-surface));
        /* A badge sits on the circle's corner rather than the glyph's. */
        --tgs-badge-at: calc((var(--tgs-icon-size) + 18px) / 7 - 18px);
      }
      /* A theme may put the icon's own colour in its circle, as Home Assistant's tile. A gradient
         cannot be mixed, so it gets the colour as a layer over it: of the two lines, a colour is
         no image and a gradient no colour, and what a line cannot take leaves it empty. */
      .icon.colored {
        background-color: color-mix(
          in srgb,
          var(--tgs-icon-tint) var(--tangram-icon-tint-opacity, 20%),
          var(--tangram-icon-background, var(--tgs-surface))
        );
        --tgs-over: color-mix(
          in srgb,
          var(--tgs-icon-tint) var(--tangram-icon-tint-opacity, 20%),
          transparent
        );
        background-image:
          linear-gradient(var(--tgs-over), var(--tgs-over)),
          var(--tangram-icon-background, var(--tgs-surface));
      }
      /* While it is on, a theme may fill the circle and draw the icon in a colour that stands out. */
      .icon.on {
        --tgs-tinted-icon: var(--tangram-icon-on-color);
        background-color: color-mix(
          in srgb,
          var(--tgs-icon-tint)
            var(--tangram-icon-on-tint-opacity, var(--tangram-icon-tint-opacity, 20%)),
          var(--tangram-icon-background, var(--tgs-surface))
        );
        --tgs-over: color-mix(
          in srgb,
          var(--tgs-icon-tint)
            var(--tangram-icon-on-tint-opacity, var(--tangram-icon-tint-opacity, 20%)),
          transparent
        );
        background-image:
          linear-gradient(var(--tgs-over), var(--tgs-over)),
          var(--tangram-icon-background, var(--tgs-surface));
      }
      /* An entity's picture fills the circle rather than sitting in it at icon size. */
      .icon.picture {
        --tgs-badge-at: calc((var(--tgs-icon-size) + 18px) / 7 - 9px);
      }
      .icon.picture tgs-icon {
        width: 100%;
        height: 100%;
      }
      .icon.own {
        padding: 0;
        border: 0;
        color: inherit;
        cursor: pointer;
        pointer-events: auto;
        touch-action: manipulation;
      }
      .value {
        flex: none;
        font-size: var(--tangram-value-size, 13px);
        font-weight: 600;
        font-variant-numeric: tabular-nums;
      }
      .value.quiet {
        visibility: hidden;
      }
      /* Over a colour, as the title that is over it too. */
      .card.tinted .value,
      .card.filled .value {
        color: var(--tgs-title-over, var(--tangram-title-color, inherit));
      }
      /* Bubble Card's menu arrow on the card: 24px, in a 36px circle like the icon's. */
      .arrow {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border-radius: var(--tangram-icon-radius, 20px);
        background: var(
          --tangram-arrow-background,
          var(--tangram-icon-background, var(--tgs-surface))
        );
        --mdc-icon-size: var(--tangram-arrow-size, 24px);
      }
      /* After sub-buttons, as far from them as they are from each other, as on Bubble Card. */
      .subs + .arrow {
        margin-inline-start: calc(var(--tangram-sub-gap, 8px) - var(--tangram-content-gap, 10px));
      }
      .row > tgs-stepper,
      .center > tgs-stepper {
        flex: none;
        pointer-events: auto;
      }
      .center {
        position: relative;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: var(--tangram-sub-gap, 8px);
        pointer-events: none;
      }
      /* A stepper with nothing to set takes no place. */
      .center:not(:has(> :not([hidden]))) {
        display: none;
      }
      .problems {
        position: relative;
        font-size: 12px;
        color: var(--tgs-error-text);
        overflow-wrap: anywhere;
      }
      /* Measured by fitSubs: the least room the text keeps beside the sub-buttons. Its own box, so
         that any length works and a change to it is seen. */
      .least {
        position: absolute;
        width: var(--tangram-text-min-width, 72px);
        height: 0;
        visibility: hidden;
        pointer-events: none;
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
      .text.wrap {
        --tgs-wrap: normal;
        overflow-wrap: anywhere;
      }

      /* Only the icon, in the middle; the text is still there for screen readers. */
      .icon-only .row {
        justify-content: center;
      }
      .value.centre {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: grid;
        place-items: center;
        font-size: 16px;
        pointer-events: none;
      }
      .icon-only .text,
      .icon-only .value {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
      }
      .stack {
        display: grid;
      }
      .stack > * {
        grid-area: 1 / 1;
        min-width: 0;
      }
      .stack > .hidden {
        visibility: hidden;
      }
      .stack > .value {
        align-self: center;
        /* No taller than the line it covers. */
        line-height: 1;
      }
      /* Lines 18px high, as Bubble Card's, and more for large text. */
      .title,
      .subtitle {
        line-height: max(18px, 1.2em);
      }
      .title {
        font-size: var(--tangram-title-size, 14px);
        font-weight: var(--tangram-title-weight, 500);
        font-style: var(--tangram-title-style, normal);
        color: var(--tgs-title-over, var(--tangram-title-color, inherit));
      }
      .title[role="heading"] {
        font-size: var(--tangram-heading-title-size, var(--tangram-title-size, 14px));
        font-weight: var(--tangram-heading-title-weight, var(--tangram-title-weight, 500));
      }
      .subtitle {
        font-size: var(--tangram-subtitle-size, 12px);
        font-weight: var(--tangram-subtitle-weight, normal);
        font-style: var(--tangram-subtitle-style, normal);
        color: var(
          --tgs-subtitle-over,
          var(--tangram-subtitle-color, var(--tgs-over-color, var(--secondary-text-color)))
        );
      }
      /* Round, as Bubble Card's play and pause, with its 20px icon. */
      tgs-sub-button.main {
        --tangram-sub-radius: 50%;
        --tangram-sub-icon-size: 20px;
        /* 42 px in the 36 px row, as Bubble Card's, without making the card taller. */
        margin-block: -3px;
      }
      tgs-sub-button.plain {
        --tangram-sub-icon-size: 20px;
      }
      /* Bubble Card's volume panel, over the card's row: mute, the slider (42px, radius 28) and
         close, each 42px. */
      .panel {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        gap: var(--tangram-sub-gap, 8px);
        padding: 0 var(--tgs-padding-right, var(--tangram-padding, 8px)) 0
          var(--tgs-padding-left, var(--tangram-padding, 8px));
        background: var(
          --tangram-background,
          var(--ha-card-background, var(--card-background-color))
        );
        border-radius: inherit;
      }
      .panel tgs-sub-button {
        --tangram-sub-radius: 50%;
      }
      .panel .track {
        position: relative;
        flex: 1;
        height: 42px;
        border-radius: var(--tangram-volume-radius, 28px);
        overflow: hidden;
        background: var(--tangram-volume-background, var(--card-background-color));
      }
      .panel .track tgs-slider {
        position: absolute;
        inset: 0;
        /* Its level at the end, as Bubble Card's volume panel writes it: 12px, faded a little. */
        --tgs-value-background: none;
        --tgs-value-weight: 400;
        --tgs-value-opacity: 0.8;
        --tgs-value-end: 14px;
        --tgs-value-padding: 0 6px;
        /* Invalid while --tangram-volume-color is unset, so the slider keeps its own colour. */
        --tgs-fill-color: var(--tangram-volume-color);
      }
      .panel .close {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex: none;
        width: 42px;
        height: 42px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: inherit;
        cursor: pointer;
        --mdc-icon-size: 20px;
      }
      .subs {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: flex-end;
        /* 8px, as Bubble Card's: 44px from one sub-button to the next. */
        gap: var(--tangram-sub-gap, 8px);
        min-width: 0;
      }
      .row .subs {
        flex: 0 1 auto;
        max-width: 60%;
      }
      /* Buttons only: on one line, and the text gives way first, as on Bubble Card. Past
         --tangram-text-min-width of text left, the whole group moves to the row below (fitSubs).
         Sliders share 60% of it. */
      .row .subs.fixed {
        flex: none;
        flex-wrap: nowrap;
        max-width: none;
      }
      .subs.rows {
        display: grid;
        grid-template-rows: repeat(var(--tgs-sub-rows), auto);
        grid-auto-flow: column;
        align-items: center;
      }
      .subs.rows > tgs-divider {
        grid-row: 1 / -1;
        align-self: stretch;
        height: auto;
      }
      .subs > :not(tgs-divider) {
        pointer-events: auto;
      }
      .vertical .bottom {
        justify-content: center;
      }
      /* With every sub-button in it hidden, the row takes no place either. */
      .subs.bottom:not(:has(> :not([hidden]))) {
        display: none;
      }
      .bottom > .wide {
        flex: 1 1 110px;
      }
      .bottom {
        justify-content: flex-start;
        pointer-events: none;
      }
      .bottom.shared {
        justify-content: center;
      }
      tgs-features {
        position: relative;
      }
      tgs-features.inline {
        flex: 1 1 0;
        max-width: 50%;
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.now);
  private readonly iconGestures = new Gestures(this, () => this.iconHost());

  static override properties = {
    ...Part.properties,
    sliderValue: { state: true },
    panel: { state: true },
    crowded: { state: true },
    stepperDown: { state: true },
    tall: { state: true },
  };
  /** What the slider says it is at, while that is to be shown. */
  declare sliderValue: SliderValue;
  /** The command panel open over the card, if any: a media player's volume. */
  declare panel: string | undefined;
  /** The sub-buttons beside the text would leave it too little room, so they are in the row below. */
  declare crowded: boolean;
  /** The card has no room for the stepper beside the text. */
  declare stepperDown: boolean;
  /** It is given much more height than it needs: see `fitHeight`. */
  declare tall: "" | "wide" | "upright";
  /** The artwork shown, and the one fading out under it. */
  private artworkNow: string | undefined;
  private artworkBefore: string | undefined;

  constructor() {
    super();
    this.sliderValue = { label: "", quiet: false };
    this.panel = undefined;
    this.crowded = false;
    this.stepperDown = true;
    this.tall = "";
    this.addEventListener("tgs-panel", (event) => {
      event.stopPropagation();
      this.panel = (event as CustomEvent<string>).detail;
      void this.updateComplete.then(() => {
        void this.animatePanel(true);
        this.renderRoot.querySelector<HTMLElement>(".panel tgs-slider")?.focus();
      });
    });
    this.addEventListener("tgs-menu", () => {
      this.renderRoot
        .querySelector<TangramMenu>("tgs-menu")
        ?.open(this.renderRoot.querySelector<HTMLElement>(".card")!);
    });
  }

  private iconHost(): ActionHost {
    const { entity, ask_code, icon_tap_action, icon_hold_action, icon_double_tap_action } =
      this.now;
    return {
      entity,
      ask_code,
      tap_action: icon_tap_action,
      hold_action: icon_hold_action,
      double_tap_action: icon_double_tap_action,
    };
  }

  /** The tint's colour while on; while off, the last one, so it fades out in its own colour. */
  private lastTint: string | undefined;
  private tintOf(config: ButtonConfig, stateObj: HassEntity | undefined): string {
    const on = !config.entity || isAtWork(stateObj);
    if (on || this.lastTint === undefined) {
      // A light is shaded as a slider's fill, as Bubble Card shades its background.
      const tint = `var(--tangram-tint-color, ${config.color ? cssColor(config.color) : stateColor(asItWorks(stateObj), "fill")})`;
      if (!on) return tint;
      this.lastTint = tint;
    }
    return this.lastTint;
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now: config, hass } = this;
    const state = availability(hass, config.entity);
    const slider = sliderFor(config, "button");
    const disabled = config.disabled === true;
    const sliding = slider !== undefined && !disabled && canSlide(hass, slider);
    const stateObj = config.entity ? hass.states[config.entity] : undefined;
    const tints = config.tint ?? isTinted(config.entity);
    const tinted = tints && (!config.entity || isAtWork(stateObj));
    // At its least, as a light that is off, a slider puts no colour behind the text.
    const filled = sliding && hasFill(hass, slider);
    const lightTint =
      tints && !config.color && !!config.entity && domainOf(config.entity) === "light";
    const menu = hasMenu(config.menu) ? config.menu : undefined;
    const vertical = config.layout === "vertical";
    const centred = config.slider?.value_position === "center";
    const commands = commandButtons(config, stateObj, hass);
    const commandsBelow = config.commands?.position === "bottom";
    const steps = config.stepper && config.stepper.enabled !== false && config.entity;
    // Left to itself (no position), it is beside the text only where the card is wide enough.
    const place = config.stepper?.position;
    const fits = !!steps && place === undefined && !vertical;
    const stepperBelow =
      !!steps && (place === "bottom" || (place === undefined && (vertical || this.stepperDown)));
    const beside = [...(commandsBelow ? [] : commands), ...(config.sub_buttons ?? [])];
    // As many as there can be beside the text in any one state, so that where they go does not
    // change with the state. Two that never show together need room once.
    this.mostBeside =
      mostShown(
        (config.sub_buttons ?? []).filter(
          (one) => one.type === "divider" || (one.type === "sub_button" && !neverOffers(hass, one)),
        ),
      ) +
      (commandsBelow || !stateObj || !config.commands || config.commands.enabled === false
        ? 0
        : mostCommands(stateObj, config.commands.buttons));
    // A card is as wide as it says, shown or not.
    const cards = (config.sub_buttons ?? []).filter(
      (one) => one.type === "ha_card" && one.hidden !== true,
    ) as HaCardConfig[];
    this.cardsBeside = cards
      .map(({ width }) => width ?? BESIDE)
      .sort((a, b) => b - a)
      .slice(0, mostShown(cards));
    // Left to itself (no sub_position), a group that would crowd the text out goes below whole.
    const movable = this.movable(config, beside);
    const moved = this.crowded && movable;
    const below = config.sub_position === "bottom" || moved;
    const features =
      config.entity || config.area
        ? splitFeatures((config.features ?? []) as FeatureConfig[], config.features_position)
        : { inline: [], below: [], columns: 1 };
    const featureColor = config.color ? cssColor(config.color) : stateColor(stateObj);
    const featureRow = (list: FeatureConfig[], position: "bottom" | "inline", columns = 1) =>
      list.length
        ? html`<tgs-features
            class=${position}
            .hass=${hass}
            .entity=${config.entity}
            .area=${config.area}
            .features=${list}
            .position=${position}
            .columns=${columns}
            .color=${config.color}
            .tint=${featureColor}
          ></tgs-features>`
        : nothing;
    const value =
      sliding && this.sliderValue.label && !vertical && !centred
        ? html`<span class="value ${this.sliderValue.quiet ? "quiet" : ""}"
            ><bdi>${this.sliderValue.label}</bdi></span
          >`
        : nothing;
    // Stacked, the value takes the place of the last line of text, so the card keeps its height.
    const over =
      sliding && vertical && !centred && !this.sliderValue.quiet ? this.sliderValue.label : "";
    // A number's state is the value its slider or stepper always shows: not said twice.
    const shown =
      (sliding && !vertical && slider.show_value === "always" && slider.entity === config.entity) ||
      (config.stepper && config.stepper.enabled !== false && config.stepper.show_value !== "never");
    const twice = shown && state === "ok" && isNumber(config.entity);
    const subtitle = config.subtitle ?? (config.entity && !twice ? "state" : false);
    const title = config.title ?? "name";
    // A heading only while it is not a button.
    const heading = doesSomething(withDefaults(config).tap_action)
      ? undefined
      : config.heading_level;
    const line = (value: typeof config.title) => ({
      entity: config.entity,
      name: config.name,
      line: value!,
      scroll: config.overflow === "scroll",
    });

    const bottom = this.subs(
      [
        ...(commandsBelow || below ? commands : []),
        ...(below ? (config.sub_buttons ?? []) : []),
        ...(config.bottom ?? []),
      ],
      "bottom",
      1,
      moved ? beside.length : 0,
      // Moved below, they share the stepper's line rather than make a third.
      stepperBelow && moved ? this.stepper() : nothing,
    );
    // With nothing under the text, the text itself goes to the bottom of a tall card.
    const spread = bottom === nothing && !stepperBelow && !features.below.length;
    const tall = this.tall ? `tall ${spread ? "spread" : ""}` : "";
    const upward = this.tall === "upright" && slider && !slider.direction;

    return html`<div
        class="card ${tall} ${config.layout === "icon" ? "icon-only" : (config.layout ?? "horizontal")} ${(state === "ok" || state === "none") && !disabled ? "" : "off"} ${disabled ? "disabled" : ""} ${tinted ? "tinted" : ""} ${sliding ? "sliding" : ""} ${filled ? "filled" : ""} ${lightTint ? "light-tint" : ""}"
        style=${styleMap(tinted && config.contrast !== "never" ? contrasting(this.tintOf(config, stateObj), config.contrast === "always") : {})}
        ?inert=${disabled}
      >
        ${this.artwork(stateObj)}
        ${
          tints
            ? html`<div
                class="tint"
                style=${styleMap({ background: this.tintOf(config, stateObj) })}
              ></div>`
            : nothing
        }
        ${this.surface(state !== "missing")}
        ${
          sliding || (disabled && slider && canSlide(hass, slider))
            ? html`<tgs-slider
                .hass=${hass}
                .config=${upward || disabled ? { ...slider, ...(upward ? { direction: "up" } : {}), ...(disabled ? { disabled } : {}) } : slider}
                .reports=${true}
                @tgs-value=${(event: CustomEvent<SliderValue>) => (this.sliderValue = event.detail)}
                @tgs-press=${(event: PressEvent) => this.gestures.press(event.detail)}
              ></tgs-slider>`
            : nothing
        }
        ${
          sliding && centred && this.sliderValue.label && !this.sliderValue.quiet
            ? html`<span class="value centre"><bdi>${this.sliderValue.label}</bdi></span>`
            : nothing
        }
        <div class="row">
          ${(config.show_icon ?? true) && (config.entity || config.icon || typeof config.picture === "string") ? this.icon(state !== "missing") : nothing}
          ${config.slider?.value_position === "start" ? value : nothing}
          <div class="text ${config.overflow === "wrap" ? "wrap" : ""}">
            ${
              title === false
                ? nothing
                : this.lastLine(
                    html`<tgs-line
                      id="title"
                      class="title"
                      role=${heading ? "heading" : nothing}
                      aria-level=${heading ?? nothing}
                      .hass=${hass}
                      .config=${line(title)}
                    ></tgs-line>`,
                    subtitle === false ? over : "",
                  )
            }
            ${
              subtitle === false
                ? nothing
                : this.lastLine(
                    html`<tgs-line
                      id="subtitle"
                      class="subtitle ${config.subtitle_animation ?? ""}"
                      .hass=${hass}
                      .config=${line(subtitle)}
                    ></tgs-line>`,
                    over,
                  )
            }
          </div>
          ${movable || fits ? html`<span class="least" aria-hidden="true"></span>` : nothing}
          ${config.slider?.value_position === "start" ? nothing : value}
          ${stepperBelow || place === "end" ? nothing : this.stepper()}
          ${featureRow(features.inline, "inline")}
          ${below ? nothing : this.subs(beside, "", config.sub_rows)}
          ${place === "end" ? this.stepper() : nothing}
          ${
            menu && (menu.show_arrow ?? true)
              ? html`<ha-icon class="arrow" aria-hidden="true" icon="mdi:chevron-down"></ha-icon>`
              : nothing
          }
        </div>
        ${stepperBelow && !moved ? html`<div class="center">${this.stepper()}</div>` : nothing}
        ${featureRow(features.below, "bottom", features.columns)} ${bottom}
        ${
          menu
            ? html`<tgs-menu
                .hass=${hass}
                .config=${{ entity: config.entity, name: config.name, menu }}
              ></tgs-menu>`
            : nothing
        }
        ${this.problems.length ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>` : nothing}
        ${this.panel === "volume" ? this.volumePanel() : nothing}
      </div>
      ${disabled ? spokenDisabled(hass, config.entity, config.name) : nothing}`;
  }

  /**
   * `artwork`: the entity's picture, blurred behind the card, as Bubble Card's media
   * player draws its cover. A new picture fades in over the old one.
   */
  private artwork(stateObj: HassEntity | undefined) {
    if (!this.now?.artwork) return nothing;
    const source = stateObj?.attributes.entity_picture;
    const url = typeof source === "string" && source ? source : undefined;
    if (url !== this.artworkNow) {
      this.artworkBefore = this.artworkNow;
      this.artworkNow = url;
    }
    const layer = (address: string | undefined, now: boolean) =>
      address
        ? html`<div
            class="artwork ${now ? "now" : ""}"
            style=${styleMap({ backgroundImage: `url(${JSON.stringify(address)})` })}
          ></div>`
        : nothing;
    return html`<div class="artworks">
      ${repeat(
        [this.artworkBefore, this.artworkNow].filter(Boolean) as string[],
        (address) => address,
        (address) => layer(address, address === this.artworkNow),
      )}
    </div>`;
  }

  /** The volume slider, while the player has a volume to set. */
  private volumeSlider() {
    const entity = this.now?.entity;
    const stateObj = entity ? this.hass?.states[entity] : undefined;
    if (!stateObj || stateObj.state === "off" || stateObj.state === "unavailable") return undefined;
    // The button's own volume slider's limits, as Bubble Card's min_volume and max_volume limit
    // both its slider and its panel.
    const own = this.now?.slider;
    const limits =
      own && !own.entity && (own.control ?? "volume") === "volume"
        ? { min: own.min, max: own.max, step: own.step, stops: own.stops, free: own.free }
        : {};
    const slider = sliderFor({ entity, slider: { ...limits, activation: "tap" } }, "button");
    return slider && canSlide(this.hass, slider) ? slider : undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has("config")) this.startOver();
    if (this.hass && this.now) this.now = withArea(this.hass, this.now);
    // Told where they go, they are not moved: known before it is drawn, not found out after.
    if (this.now?.sub_position !== undefined) this.crowded = false;
    // The player went off or away: the panel closes, as on Bubble Card.
    if (this.panel === "volume" && !this.volumeSlider()) this.panel = undefined;
  }

  /**
   * Bubble Card's volume panel over the card's row: mute, a slider for the volume, and close.
   * Escape closes it too, and so does the player going off.
   */
  private volumePanel() {
    const { hass, now: config } = this;
    const stateObj = config.entity ? hass.states[config.entity] : undefined;
    const slider = this.volumeSlider();
    if (!stateObj || !slider) return nothing;
    const mute = commandButtons(
      { entity: config.entity, commands: { buttons: ["mute"] } },
      stateObj,
    ).map((made) => ({ ...made, width: 42, height: 42 }));
    const close = () => {
      void this.animatePanel(false).then(() => {
        this.panel = undefined;
        return this.updateComplete.then(() =>
          this.renderRoot.querySelector<HTMLElement>(".row tgs-sub-button")?.focus(),
        );
      });
    };
    return html`<div
      class="panel"
      role="group"
      aria-label=${said(this.hass, "Volume", "ui.card.media_player.volume")}
      @keydown=${(event: KeyboardEvent) => {
        if (event.key === "Escape") close();
      }}
    >
      ${mute.map(
        (item) =>
          html`<tgs-sub-button class="plain" .hass=${hass} .config=${item}></tgs-sub-button>`,
      )}
      <div class="track">
        <tgs-slider .hass=${hass} .config=${{ ...slider, show_value: "always" }}></tgs-slider>
      </div>
      <button
        class="close"
        aria-label=${said(this.hass, "Close", "ui.common.close")}
        @click=${close}
      >
        <ha-icon icon="mdi:close"></ha-icon>
      </button>
    </div>`;
  }

  /**
   * The volume panel coming in or going, as Bubble Card's: the media commands fade in 300 ms, and
   * the panel fades and its parts slide 14px in 200 ms, both eased. Nothing moves with reduced
   * motion.
   */
  private animatePanel(opening: boolean): Promise<void> {
    const panel = this.renderRoot.querySelector<HTMLElement>(".panel");
    if (!panel?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return Promise.resolve();
    }
    const shift = getComputedStyle(this).direction === "rtl" ? "-14px" : "14px";
    const order = <T>(frames: T[]): T[] => (opening ? frames : [...frames].reverse());
    const commands = this.renderRoot.querySelectorAll<HTMLElement>(
      ".row tgs-sub-button.main, .row tgs-sub-button.plain",
    );
    for (const command of commands) {
      command.animate(order([{ opacity: 1 }, { opacity: 0 }]), { duration: 300, easing: "ease" });
    }
    const timing = { duration: 200, easing: "ease", fill: "forwards" } as const;
    const moves = [
      panel.animate(order([{ opacity: 0 }, { opacity: 1 }]), timing),
      ...[...panel.children].map((part) =>
        part.animate(
          order([{ transform: `translateX(${shift})` }, { transform: "translateX(0)" }]),
          timing,
        ),
      ),
    ];
    return Promise.all(moves.map((move) => move.finished)).then(() => {
      // Left filled, they would hold the panel where they ended.
      if (opening) for (const move of moves) move.cancel();
    });
  }

  /** A line of text, or the slider's value in its place. */
  private lastLine(content: unknown, value: string) {
    return html`<div class="stack">
      <div class=${value ? "hidden" : ""}>${content}</div>
      ${value ? html`<div class="value"><bdi>${value}</bdi></div>` : nothing}
    </div>`;
  }

  /** The tappable area. The slider lies over it and hands short presses back. */
  private surface(exists: boolean) {
    const actions = withDefaults(this.now);
    const usable =
      exists &&
      [actions.tap_action, actions.hold_action, actions.double_tap_action].some(doesSomething);
    if (!usable) return nothing;
    const { title = "name" } = this.now;
    const name = entityName(this.hass, this.now.entity, this.now.name);
    // A text of its own is what people see, and what they say to a voice control.
    const worded = title !== "name" && title !== false;
    const mark = this.now.icon_badge?.name;
    return html`<div
        class="surface"
        role="button"
        tabindex="0"
        aria-label=${worded ? nothing : name || "Button"}
        aria-labelledby=${worded ? (name ? "title name" : "title") : nothing}
        aria-describedby="subtitle mark actions"
        aria-haspopup=${hasMenu(this.now.menu) ? "menu" : nothing}
        @pointerdown=${this.gestures.down}
        @pointermove=${this.gestures.move}
        @pointerup=${this.gestures.up}
        @pointercancel=${this.gestures.cancel}
        @pointerleave=${this.gestures.cancel}
        @keydown=${this.gestures.key}
        @click=${this.gestures.click}
        @contextmenu=${(event: Event) => event.preventDefault()}
      ></div>
      ${worded && name ? html`<span id="name" hidden>${name}</span>` : nothing}
      ${mark ? html`<span id="mark" hidden>${mark}</span>` : nothing}
      <span id="actions" hidden>${describeActions(this.now, this.hass)}</span>`;
  }

  /** The icon; a button of its own when it has actions of its own. */
  /** The colour for the icon's circle: the icon's own, while it has one (not off, nor plain). */
  private iconTint(): string | undefined {
    const { entity, color, state_color } = this.now;
    const stateObj = entity ? this.hass.states[entity] : undefined;
    if (entity && state_color !== false && isOff(stateObj) && !isLocked(stateObj)) return undefined;
    if (color) return cssColor(color);
    return entity && state_color !== false ? stateColor(asItWorks(stateObj)) : undefined;
  }

  private icon(exists: boolean) {
    const { now: config, hass } = this;
    const inner = html`<tgs-icon .hass=${hass} .config=${iconOf(config)}></tgs-icon>`;
    const pictured =
      typeof config.picture === "string" ||
      (config.picture === true &&
        typeof (config.entity && hass.states[config.entity]?.attributes.entity_picture) ===
          "string");
    const tint = pictured ? undefined : this.iconTint();
    const on = tint && isActive(config.entity ? hass.states[config.entity] : undefined);
    const classes = `${pictured ? "picture" : ""} ${tint ? "colored" : ""} ${on ? "on" : ""}`;
    // A thermostat that does not say what it is doing: its icon has no colour of its own either.
    const stateObj = config.entity ? hass.states[config.entity] : undefined;
    const works = asItWorks(stateObj);
    const style = styleMap({
      "--tgs-icon-tint": tint,
      "--tgs-own-icon": works === stateObj ? undefined : stateColor(works),
    });
    const { tap_action, hold_action, double_tap_action } = this.iconHost();
    const actions = [tap_action, hold_action, double_tap_action];
    if (!actions.some((action) => action !== undefined)) {
      return html`<span class="icon ${classes}" style=${style}>${inner}</span>`;
    }
    const gestures = this.iconGestures;
    const host = withDefaults(this.iconHost());
    const does = doesSomething(host.tap_action)
      ? actionWords(host.tap_action!, this.hass)
      : "Actions";
    const label = `${entityName(hass, config.entity, config.name) || "Icon"}: ${does}`;
    return html`<span id="icon-actions" hidden>${describeActions(this.iconHost(), this.hass)}</span>
      <button
        class="icon own ${classes}"
        style=${style}
        aria-label=${label}
        aria-describedby="icon-actions"
        ?disabled=${!exists || !Object.values(withDefaults(this.iconHost())).some((a) => typeof a === "object" && doesSomething(a))}
        @pointerdown=${gestures.down}
        @pointermove=${gestures.move}
        @pointerup=${gestures.up}
        @pointercancel=${gestures.cancel}
        @pointerleave=${gestures.cancel}
        @keydown=${gestures.key}
        @click=${gestures.click}
        @contextmenu=${(event: Event) => event.preventDefault()}
      >
        ${inner}
      </button>`;
  }

  private stepper() {
    const { stepper, entity, name } = this.now;
    if (!stepper || stepper.enabled === false || !entity) return nothing;
    // A climate entity holding a range has no single target: show both ends, as Home Assistant does.
    const a = this.hass.states[entity]?.attributes;
    if (
      !stepper.control &&
      entity.startsWith("climate.") &&
      a &&
      typeof a.temperature !== "number" &&
      typeof a.target_temp_low === "number" &&
      typeof a.target_temp_high === "number"
    ) {
      const label = entityName(this.hass, entity, name);
      return (["target_temp_low", "target_temp_high"] as const).map(
        (control) =>
          html`<tgs-stepper
            .hass=${this.hass}
            .config=${{
              ...stepper,
              entity,
              control,
              name: `${label} ${control === "target_temp_low" ? "low" : "high"}`,
            }}
          ></tgs-stepper>`,
      );
    }
    return html`<tgs-stepper
      .hass=${this.hass}
      .config=${{ ...stepper, entity, name }}
    ></tgs-stepper>`;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    placeSubDividers(this.renderRoot);
    // Only a button whose sub-buttons or stepper may move is watched; it is measured when the observer
    // reports, after layout, so that measuring forces none.
    const card = this.renderRoot.querySelector(".card");
    if (!card) return this.sized.stop();
    const least = this.renderRoot.querySelector(".least");
    if (!least) {
      this.sized.watch([card]);
      if (this.crowded) this.crowded = false;
      return;
    }
    this.sized.watch([
      card,
      least,
      ...this.renderRoot.querySelectorAll(".row, .subs, tgs-stepper"),
    ]);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sized.stop();
  }

  /** Measures again when the card's width, a sub-button's text or the least room changes. */
  private readonly sized = new Sizes(() => {
    this.fitHeight();
    // Over the text, they take none of its room.
    if (this.renderRoot.querySelector(".card.tall.spread")) return;
    // Moving the stepper changes the room there is: the sub-buttons are looked at after that.
    if (!this.fitStepper()) this.fitSubs();
  });

  /**
   * A card in a tall place (rows of a section, beside a taller card) uses it: what it is at the
   * bottom, its icon and controls at the top, and a slider that fills upwards. What it needs is added
   * up, so the answer is the same however it stands now.
   */
  private fitHeight(): void {
    const card = this.renderRoot.querySelector<HTMLElement>(".card");
    if (!card || !this.now) return;
    const { layout = "horizontal" } = this.now;
    const most = (items: Iterable<Element>) =>
      Math.max(0, ...[...items].map((item) => (item as HTMLElement).offsetHeight || 0));
    const lines = [...card.children].filter(
      (item) => getComputedStyle(item).position === "relative" && item instanceof HTMLElement,
    );
    const needed = lines.reduce(
      (sum, line) =>
        sum + (line.matches(".row") ? most(line.children) : (line as HTMLElement).offsetHeight),
      8 * lines.length,
    );
    const spare = layout === "horizontal" && card.clientHeight - needed >= SPARE;
    this.tall = !spare ? "" : card.clientHeight > card.clientWidth ? "upright" : "wide";
  }

  /**
   * With no `position`, the stepper is beside the text where the text still has all the room it
   * wants, or half as much again as its least, and below it elsewhere. What is there is added up
   * rather than looked at where it stands, so the answer is the same from either place. True if it
   * moves.
   */
  private fitStepper(): boolean {
    const { stepper, entity } = this.now ?? {};
    const row = this.renderRoot.querySelector<HTMLElement>(".row");
    const least = row?.querySelector<HTMLElement>(".least");
    const one = this.renderRoot.querySelector<HTMLElement>("tgs-stepper");
    if (
      !stepper ||
      stepper.position !== undefined ||
      !entity ||
      !row ||
      !least ||
      !one?.offsetWidth
    )
      return false;
    const style = getComputedStyle(row);
    const gap = parseFloat(style.columnGap) || 0;
    const others = [...row.children].filter(
      (item): item is HTMLElement =>
        item instanceof HTMLElement &&
        !item.matches(".text, .least, .subs, tgs-stepper") &&
        item.offsetWidth > 0,
    );
    const subs = this.subsWidth().most;
    // Both ends of a range count wherever the thermostat has one, so that another mode moves nothing.
    const { supported_features } = this.hass.states[entity]?.attributes ?? {};
    const range =
      entity.startsWith("climate.") && !stepper.control && (Number(supported_features) & 2) !== 0;
    const widths = [
      ...others.map((item) => item.offsetWidth),
      ...(range ? [one.offsetWidth, one.offsetWidth] : [one.offsetWidth]),
      ...(subs ? [subs] : []),
      // With the icon alone, no text is seen.
      ...(this.now!.layout === "icon"
        ? []
        : [
            Math.min(
              1.5 * least.offsetWidth,
              Math.max(least.offsetWidth, this.wantedByText(entity)),
            ),
          ]),
    ];
    const needed = widths.reduce((sum, width) => sum + width, 0) + gap * (widths.length - 1);
    const room = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const down = needed > room;
    if (down === this.stepperDown) return false;
    const at = `${row.clientWidth} ${least.offsetWidth}`;
    if (at !== this.steppedAt) [this.steppedAt, this.steps] = [at, 0];
    if (this.steps >= 2) return false;
    this.steps++;
    this.stepperDown = down;
    return true;
  }
  /**
   * How wide the name and the line under it are, uncut. The line counts as it is at its longest, with
   * any mode there is and any number, so that another state or temperature does not move the stepper.
   */
  private wantedByText(entity: string): number {
    const { hass } = this;
    const stateObj = hass.states[entity];
    const context = document.createElement("canvas").getContext("2d");
    if (!stateObj || !context) return Infinity;
    const now = hass.formatEntityState(stateObj);
    const { hvac_modes } = stateObj.attributes;
    const modes = Array.isArray(hvac_modes)
      ? hvac_modes.map((mode) => hass.formatEntityState(stateObj, String(mode)))
      : [];
    const lines = [...this.renderRoot.querySelectorAll<HTMLElement>(".row > .text tgs-line")];
    const widths = lines.flatMap((line) => {
      const style = getComputedStyle(line);
      context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const said = line.shadowRoot?.textContent?.trim() ?? "";
      return [now, ...modes].map((mode) =>
        Math.ceil(
          context.measureText(said.replace(now, mode).replace(/\d+([.,]\d+)?/g, "88.8")).width,
        ),
      );
    });
    // Before its texts are there, it cannot be told.
    return widths.length ? Math.max(...widths) : Infinity;
  }
  private steppedAt = "";
  private steps = 0;

  /** How wide the sub-buttons beside the text are, and are at most in any state. */
  private subsWidth(): { shown: number; most: number } {
    const subs = this.renderRoot.querySelector<HTMLElement>(
      this.crowded ? ".subs.bottom" : ".row > .subs",
    );
    if (!subs) return { shown: 0, most: 0 };
    const gap = parseFloat(getComputedStyle(subs).columnGap) || 0;
    const shown = [...subs.children]
      .filter((item) => item.localName !== "tgs-stepper")
      .slice(0, this.crowded ? this.movedCount : undefined)
      .filter((item) => (item as HTMLElement).offsetWidth > 0);
    // Those not there now count as wide as the shown ones on average: one that comes with a state
    // (a player's previous and next) then does not move the group, nor change the card's height.
    const wide = (items: Element[]) =>
      items.reduce((sum, item) => sum + (item as HTMLElement).offsetWidth, 0);
    const small = shown.filter((item) => !item.matches(".held"));
    const count = Math.max(small.length, this.mostBeside);
    const cards = this.cardsBeside;
    return {
      shown: wide(shown) + gap * Math.max(0, shown.length - 1),
      most:
        (small.length ? (wide(small) / small.length) * count : 0) +
        cards.reduce((sum, width) => sum + width, 0) +
        gap * Math.max(0, count + cards.length - 1),
    };
  }

  /**
   * Whether the sub-buttons beside the text may move below on their own: one line of plain ones
   * (no slider, no `sub_rows`), in a horizontal card, where nothing says that they stay.
   */
  private movable(config: ButtonConfig, beside: SubItem[]): boolean {
    return (
      config.sub_position === undefined &&
      config.commands?.position !== "side" &&
      (config.sub_rows ?? 1) === 1 &&
      (config.layout ?? "horizontal") === "horizontal" &&
      beside.some((item) => item.type !== "divider") &&
      !beside.some(slides)
    );
  }

  /**
   * The text keeps at least --tangram-text-min-width (72px, about seven letters) beside the
   * sub-buttons; with less, they all go to the row below, and come back once they fit again.
   */
  private fitSubs(): void {
    const text = this.renderRoot.querySelector<HTMLElement>(".row > .text");
    const least = this.renderRoot.querySelector<HTMLElement>(".row > .least");
    const subs = this.renderRoot.querySelector<HTMLElement>(
      this.crowded ? ".subs.bottom" : ".row > .subs",
    );
    if (!text || !subs || !least) {
      if (this.crowded && (!least || !this.renderRoot.querySelector(".subs.bottom")))
        this.crowded = false;
      return;
    }
    const { shown: shownWidth, most: width } = this.subsWidth();
    const rowGap = parseFloat(getComputedStyle(text.parentElement!).columnGap) || 0;
    const textRoom = text.clientWidth;
    // Beside the text, those not there now still take their room from it.
    const room = this.crowded ? textRoom - width - rowGap : textRoom - (width - shownWidth);
    const crowded = room < least.offsetWidth - 0.5;
    if (crowded === this.crowded) return;
    // At most two moves at one width and one least room, so that a measure that disagrees with
    // itself cannot move them back and forth for ever.
    const at = `${text.parentElement!.clientWidth} ${least.offsetWidth}`;
    // Once below at a width, they stay below at that width: a state that shows fewer (a player
    // that is off) does not bring them back, and the card keeps its height. A new width decides
    // again.
    if (!crowded && at === this.crowdedAt) return;
    if (at !== this.movedAt) [this.movedAt, this.moves] = [at, 0];
    if (this.moves >= 2) return;
    this.moves++;
    this.crowded = crowded;
    if (crowded) this.crowdedAt = at;
  }

  /**
   * Another entity or other buttons, as when the Studio opens the next tangram in the same card: what
   * had to go below is decided afresh. A new state is no such change, so it moves nothing.
   */
  private startOver(): void {
    const { entity, commands, stepper, sub_buttons } = this.config ?? {};
    const card = JSON.stringify([entity, commands, stepper, sub_buttons]);
    if (card === this.fitted) return;
    this.fitted = card;
    this.crowded = false;
    this.crowdedAt = this.movedAt = this.steppedAt = "";
  }

  private fitted = "";
  private crowdedAt = "";

  private movedAt = "";
  private mostBeside = 0;
  /** The widths of the cards that can be beside the text in one moment. */
  private cardsBeside: number[] = [];
  private moves = 0;

  /** How many of the bottom row's sub-buttons moved there from beside the text. */
  private movedCount = 0;

  private subs(list: SubItem[], extra: string, rows = 1, moved = 0, before: unknown = nothing) {
    if (extra === "bottom") this.movedCount = moved;
    const parent = availability(this.hass, this.now.entity);
    const offline = parent === "unavailable" || parent === "missing";
    const shown = list.filter(
      (item) => item.type !== "sub_button" || !(offline && item.with_parent),
    );
    // Dividers alone divide nothing.
    if (before === nothing && shown.every((item) => item.type === "divider")) return nothing;
    return html`<div
      class="subs ${extra} ${rows > 1 ? "rows" : ""} ${shown.some(slides) ? "" : "fixed"} ${before === nothing ? "" : "shared"}"
      @tgs-hidden=${() => placeSubDividers(this.renderRoot)}
      style=${styleMap({ "--tgs-sub-rows": rows > 1 ? String(rows) : undefined })}
    >
      ${before}
      ${shown.map((item) =>
        item.type === "divider"
          ? html`<tgs-divider divider .hass=${this.hass} .config=${item}></tgs-divider>`
          : item.type === "ha_card"
            ? heldCardIn(this.hass, item, extra === "bottom" && list.indexOf(item) >= moved)
            : html`<tgs-sub-button
                class="${slides(item) ? "wide" : ""} ${COMMAND_LOOKS.get(item) ?? ""}"
                .command=${isCommand(item)}
                .hass=${this.hass}
                .config=${item}
              ></tgs-sub-button>`,
      )}
    </div>`;
  }
}
/** A sub-button that is a slider too, which shares the room there is. */
const slides = (item: SubItem): boolean =>
  item.type === "sub_button" && sliderFor(item, "sub_button") !== undefined;

/** The height to spare from which a card is a tall one: three rows of a section for a plain button. */
const SPARE = 90;

/** Only what the icon itself is about. */
const iconOf = ({
  entity,
  icon,
  color,
  picture,
  state_color,
  icon_animation,
  icon_badge,
}: ButtonConfig) => ({
  entity,
  icon,
  color,
  picture,
  state_color,
  animation: icon_animation,
  badge: icon_badge,
});
define("tgs-button", TangramButton);

/** An entity that is one number to set, so its state and its value are the same. */
const isNumber = (entity: string | undefined): boolean =>
  !!entity && ["number", "input_number"].includes(domainOf(entity));

/**
 * The text's colours over a tint, mixed with the card at its strength: the theme's where they read,
 * or `always` whichever of dark and light reads better.
 */
function contrasting(tint: string, always: boolean): Record<string, string> {
  const under = `color-mix(in srgb, ${tint} var(--tgs-tint-opacity), var(--tgs-card-color))`;
  const behind = { ...CARD_COLOR, "--tgs-filled": " ", "--tgs-over-fill": under };
  if (!always) {
    // The Studio sets `--tgs-plain` to nothing while it measures what shapes a text, as the card's
    // colour does not: then the theme's own is valid, and it is not otherwise.
    const read = (name: string, own: string) => ({
      [`--tgs-plain-${name}`]: `var(--tgs-plain) var(${own})`,
      [`--tgs-${name}-over`]: `var(--tgs-plain-${name}, ${readableOn(under, `var(${own})`)})`,
    });
    return {
      ...behind,
      ...read("title", "--tgs-text-color"),
      ...read("subtitle", "--tgs-subtitle-color"),
      color: "var(--primary-text-color)",
      "--primary-text-color": "var(--tgs-title-over)",
    };
  }
  return {
    ...behind,
    // The title inherits its colour, which was worked out outside the card.
    color: "var(--primary-text-color)",
    "--primary-text-color": legibleOn(under),
    "--secondary-text-color": legibleOn(under, [0.6, 0.7]),
    // What a theme says of the two lines does not read better.
    "--tgs-title-over": "var(--primary-text-color)",
    "--tgs-subtitle-over": "var(--secondary-text-color)",
  };
}
