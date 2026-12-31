// A picture card (parity list, 2026-12-04): an entity's picture drawn by Home Assistant's own
// picture-entity card (a camera's still image or live stream, a media player's artwork), or an
// address, with parts of ours over it: positioned elements, as Home Assistant's picture-elements
// card, a button along the bottom, as its picture-glance card, and a media player's progress.
import { said } from "../ha/said";
import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { Gestures } from "../ha/gestures";
import type { Hass } from "../ha/types";
import type { PictureConfig } from "../schema/components";
import { Part, shared } from "./base";
import "./ha-card";
import { placeOf, standing } from "./place";
import { clock, mediaProgress } from "./progress-model";
import "./icon";
import { renderComponent } from "./render";
import { surface, surfaceStyles } from "./surface";
import { entityName } from "./text";

/** Home Assistant's `aspect_ratio` (`16:9`, `16x9`, `1.78`, `50%`) as a CSS `aspect-ratio`. */
export function aspectOf(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const pair = /^\s*(\d+(?:\.\d+)?)\s*[:x]\s*(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (pair) return `${pair[1]} / ${pair[2]}`;
  const percent = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(text);
  if (percent && Number(percent[1]) > 0) return `100 / ${percent[1]}`;
  const ratio = Number(text);
  return ratio > 0 ? String(ratio) : undefined;
}

/**
 * The shape to draw a picture in when its card is taller than `aspect` makes it, as beside a taller
 * card; none when it already fits.
 */
export function stretchedShape(
  aspect: string | undefined,
  width: number,
  height: number,
): string | undefined {
  if (!aspect || !(width > 0)) return undefined;
  const [across = 1, down = 1] = aspect.split("/").map(Number);
  // A pixel of rounding is not a stretch.
  return height > (width * down) / across + 1 ? `${width}:${height}` : undefined;
}

/** What Home Assistant's own card is given to draw the picture, and nothing more. */
export function pictureCard(config: PictureConfig): Record<string, unknown> | undefined {
  if (!config.entity) return undefined;
  return {
    type: "picture-entity",
    entity: config.entity,
    // Without an address, the entity's own picture as it changes, such as a media player's
    // artwork (its card's `show_entity_picture`; a camera's image is drawn either way).
    ...(config.image
      ? { image: config.image }
      : !config.entity.startsWith("camera.") && { show_entity_picture: true }),
    ...(config.camera_view && { camera_view: config.camera_view }),
    ...(config.aspect_ratio && { aspect_ratio: config.aspect_ratio }),
    ...(config.fit_mode && { fit_mode: config.fit_mode }),
    // By another entity's state, the filter is ours (`pictureFilter`); Home Assistant's card
    // filters by its own entity only.
    ...(config.state_filter && !config.filter_entity && { state_filter: config.state_filter }),
    show_name: false,
    show_state: false,
    // Presses are ours, on the layer above.
    tap_action: { action: "none" },
    hold_action: { action: "none" },
    double_tap_action: { action: "none" },
  };
}

/** An entity's own picture, as its `entity_picture` gives it, if it has one. */
export function entityPicture(hass: Hass, entity: string | undefined): string | undefined {
  const picture = entity ? hass.states[entity]?.attributes.entity_picture : undefined;
  return typeof picture === "string" && picture ? picture : undefined;
}

/**
 * Whether its entity has no picture to show now, such as a player that is off. Home Assistant's card
 * would wait for one without end; a camera's comes from the camera.
 */
export const hasNoPicture = ({ entity, image }: PictureConfig, hass: Hass): boolean =>
  entity !== undefined &&
  !image &&
  !entity.startsWith("camera.") &&
  hass.states[entity] !== undefined &&
  !entityPicture(hass, entity);

/** The CSS filter for `state_filter` by `filter_entity`'s state, if any. */
export function pictureFilter(config: PictureConfig, hass: Hass): string | undefined {
  const { state_filter, filter_entity } = config;
  if (!state_filter || !filter_entity) return undefined;
  const state = hass.states[filter_entity]?.state;
  return state === undefined ? undefined : state_filter[state];
}

/** A media player's progress, moving on each second while it plays. */
class TangramProgress extends LitElement {
  static override properties = { hass: { attribute: false }, entity: { attribute: false } };
  declare hass: Hass;
  declare entity: string;
  private timer: ReturnType<typeof setInterval> | undefined;

  static override styles = css`
    :host {
      display: block;
      height: var(--tangram-progress-height, 4px);
      background: var(--tangram-progress-background, rgb(255 255 255 / 30%));
    }
    div {
      height: 100%;
      background: var(--tangram-progress-color, var(--primary-color));
    }
  `;

  protected override updated(changed: PropertyValues): void {
    if (!changed.has("hass")) return;
    const playing = this.hass?.states[this.entity]?.state === "playing";
    if (playing && !this.timer) this.timer = setInterval(() => this.requestUpdate(), 1000);
    if (!playing && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearInterval(this.timer);
    this.timer = undefined;
  }

  override render() {
    const progress = mediaProgress(this.hass?.states[this.entity], Date.now());
    if (!progress) return nothing;
    const { position, duration } = progress;
    return html`<div
      role="progressbar"
      aria-label=${said(this.hass, "Progress")}
      aria-valuemin="0"
      aria-valuemax=${Math.round(duration)}
      aria-valuenow=${Math.round(position)}
      aria-valuetext="${clock(position)} of ${clock(duration)}"
      style="width: ${((position / duration) * 100).toFixed(2)}%"
    ></div>`;
  }
}
define("tgs-progress", TangramProgress);

export class TangramPicture extends Part<Omit<PictureConfig, "type">> {
  static override properties = { ...Part.properties, stretched: { state: true } };
  /** The shape its space gives it, when that is taller than its own. */
  declare stretched: string | undefined;
  private readonly sizes = new ResizeObserver(() => this.measure());
  private watched: Element | undefined;
  private readonly gestures = new Gestures(this, () => this.now);

  static override styles = [
    shared,
    surfaceStyles,
    css`
      :host {
        display: flex;
        flex-direction: column;
        height: 100%;
      }
      /* As tall as its shape, or as its card where that is taller. */
      .picture {
        flex: 1 0 auto;
        display: grid;
        grid-template: minmax(0, 1fr) / minmax(0, 1fr);
        position: relative;
        /* Not "hidden", with which what is along the bottom could not make it taller. */
        overflow: clip;
        /* Home Assistant's card draws the picture only; the frame around it is ours. */
        --ha-card-border-radius: 0;
        --ha-card-border-width: 0;
        --ha-card-box-shadow: none;
      }
      tgs-ha-card > * {
        display: block;
        height: 100%;
      }
      img {
        display: block;
        width: 100%;
        height: 100%;
      }
      /* In one place with what is along the bottom, which would else push it a row down. */
      .picture > :is(tgs-ha-card, img, .bare) {
        grid-area: 1 / 1;
      }
      /* Shaped by its card alone: the picture fills it, as tall as what is over it may make it. */
      .shaped > :is(tgs-ha-card, img) {
        position: absolute;
        inset: 0;
      }
      /* The icon, over the band across the bottom, where there is room for both. */
      .picture.empty {
        grid-template-rows: minmax(0, 1fr) auto;
        background: var(--tangram-picture-background, var(--secondary-background-color));
      }
      @container (max-height: 47px) {
        .bare tgs-icon {
          display: none;
        }
      }
      .bare {
        container-type: size;
        display: grid;
        place-items: center;
        --tgs-icon-size: 48px;
        --mdc-icon-size: 48px;
      }
      .over {
        position: absolute;
        inset: 0;
        display: grid;
        grid-template: minmax(0, 1fr) / minmax(0, 1fr);
        pointer-events: none;
      }
      .over > * {
        grid-area: 1 / 1;
        position: relative;
        box-sizing: border-box;
        max-width: 100%;
        pointer-events: auto;
      }
      .over > .shape {
        pointer-events: var(--tgs-shape-press, none);
      }
      .over > .shape:has(> [wide]) {
        width: 100%;
      }
      .bottom {
        position: relative;
        grid-area: 1 / 1;
        align-self: end;
        min-width: 0;
        background: var(
          --tangram-picture-overlay,
          /* White text reads on it over a white picture too. */
          linear-gradient(to bottom, transparent, rgb(0 0 0 / 56%) 14%, rgb(0 0 0 / 70%))
        );
        --primary-text-color: var(--tangram-picture-text-color, #fff);
        --secondary-text-color: var(--tangram-picture-text-color, rgb(255 255 255 / 80%));
        --tangram-subtitle-color: var(--tangram-picture-text-color, rgb(255 255 255 / 80%));
        --tangram-title-color: var(--tangram-picture-text-color, #fff);
        color: var(--tangram-picture-text-color, #fff);
      }
      .empty > .bottom {
        grid-area: 2 / 1;
      }
      .problems {
        padding: 4px 8px;
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    // Moved to another place, it is measured again there.
    if (this.hasUpdated) this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.sizes.disconnect();
    this.watched = undefined;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    const box = this.renderRoot.querySelector(".picture") ?? undefined;
    if (box !== this.watched) {
      this.sizes.disconnect();
      if (box) this.sizes.observe(box);
      this.watched = box;
    } else if (changed.has("config")) this.measure();
  }

  /** Home Assistant's card draws a shape, not a height, so it is told the shape of its space. */
  private measure(): void {
    if (!this.watched) return;
    const { offsetWidth, offsetHeight } = this.watched as HTMLElement;
    this.stretched = stretchedShape(aspectOf(this.now?.aspect_ratio), offsetWidth, offsetHeight);
  }

  /**
   * A text is only its lines, with nobody to hide, colour or move them: it has a place as in a stack.
   * So has a shape, which lets a press through.
   */
  private over(element: NonNullable<PictureConfig["elements"]>[number]) {
    return element.type === "text" || element.type === "shape"
      ? html`<tgs-stack-part
          placed
          ?tall=${placeOf(element.place).height !== undefined}
          .hass=${this.hass}
          .config=${element}
        ></tgs-stack-part>`
      : renderComponent(this.hass, element);
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const bare = hasNoPicture(now as PictureConfig, hass);
    const card = bare ? undefined : pictureCard(now as PictureConfig);
    const aspect = aspectOf(now.aspect_ratio);
    const filter = pictureFilter(now as PictureConfig, hass);
    // Without its entity, Home Assistant's card is a line that says so, and takes no more room:
    // nothing goes over it.
    const missing = now.entity !== undefined && !hass.states[now.entity];
    const elements = missing ? [] : (now.elements ?? []);
    const bottom = elements.filter((element) => element.place === "band");
    // Each has its part on it, for the Studio: a text is drawn as lines, which do not say whose.
    const placed = elements.filter((element) => element.place !== "band");
    // The address, or else the entity's own picture: what Home Assistant's card shows, drawn here
    // where its cards cannot be made.
    const address = now.image ?? entityPicture(hass, now.entity);
    const image = address
      ? html`<img
          src=${address}
          alt=""
          style=${styleMap({ aspectRatio: aspect ?? "16 / 9", objectFit: now.fit_mode ?? "cover", filter })}
        />`
      : nothing;
    const picture = card
      ? html`<tgs-ha-card
          style=${styleMap({ filter })}
          .hass=${hass}
          .config=${{ card }}
          .over=${this.stretched ? { aspect_ratio: this.stretched } : undefined}
          .fallback=${image}
        ></tgs-ha-card>`
      : bare
        ? html`<div class="bare">
            <tgs-icon .hass=${hass} .config=${{ entity: now.entity }}></tgs-icon>
          </div>`
        : image;
    return html`<div
        class="picture ${aspect && !missing ? "shaped" : ""} ${bare ? "empty" : ""}"
        style=${styleMap({ aspectRatio: missing ? undefined : (aspect ?? (bare ? "16 / 9" : undefined)) })}
      >
        ${picture}
        ${surface(hass, now, this.gestures, entityName(hass, now.entity, undefined) || "Picture")}
        <div class="over">
          ${placed.map(
            (element) =>
              html`<div
                class=${element.type === "shape" ? "shape" : nothing}
                .config=${element}
                style=${styleMap(standing(element, false))}
              >
                ${this.over(element)}
              </div>`,
          )}
        </div>
        ${
          bottom.length || (now.progress && !missing)
            ? html`<div class="bottom">
                ${bottom.map((element) => html`<div .config=${element}>${this.over(element)}</div>`)}
                ${
                  now.progress && now.entity
                    ? html`<tgs-progress .hass=${hass} .entity=${now.entity}></tgs-progress>`
                    : nothing
                }
              </div>`
            : nothing
        }
      </div>
      ${
        this.problems.length
          ? html`<div class="problems" role="alert">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
define("tgs-picture", TangramPicture);
