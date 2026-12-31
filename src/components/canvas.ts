import { define } from "../define";
import { css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { CanvasConfig, StackPartConfig } from "../schema/components";
import { Gestures } from "../ha/gestures";
import { Part, shared } from "./base";
import { aspectOf } from "./picture";
import { placeOf, standing } from "./place";
import { surface, surfaceStyles } from "./surface";
import { entityName } from "./text";
import "./stack";

/**
 * Parts one over another in one card, each pinned to a corner, an edge or the middle, the later ones
 * on top. All stand in the one cell of a grid, so the canvas is as tall as the tallest of them.
 */
export class TangramCanvas extends Part<Omit<CanvasConfig, "type">> {
  static override styles = [
    shared,
    surfaceStyles,
    css`
      :host {
        display: block;
        height: 100%;
      }
      .canvas {
        position: relative;
        box-sizing: border-box;
        display: grid;
        grid-template: minmax(0, 1fr) / minmax(0, 1fr);
        height: 100%;
      }
      /* As tall as its shape makes it; in a taller place, as tall as that. */
      .shaped {
        height: auto;
        min-height: 100%;
      }
      .canvas > :not(.surface) {
        grid-area: 1 / 1;
        position: relative;
        box-sizing: border-box;
        max-width: 100%;
      }
      .problems {
        padding: 0 8px 4px;
        font-size: 12px;
        color: var(--tgs-error-text);
      }
    `,
  ];

  private readonly gestures = new Gestures(this, () => this.now);

  private parts(): HTMLElement[] {
    return [
      ...(this.renderRoot?.querySelectorAll?.(".canvas > tgs-stack-part") ?? []),
    ] as HTMLElement[];
  }

  /** Nothing to show while every part is hidden: then it takes no place. */
  protected override offers(): boolean {
    const parts = this.parts();
    return !parts.length || parts.some((part) => !part.hidden);
  }

  private readonly partHidden = (event: Event): void => {
    if (event.target !== this) this.requestUpdate();
  };

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now, hass } = this;
    const aspectRatio = aspectOf(now.aspect_ratio);
    return html`<div
        class="canvas ${aspectRatio ? "shaped" : ""}"
        style=${styleMap({
          aspectRatio,
          minHeight: now.min_height === undefined ? undefined : `${now.min_height}px`,
        })}
        @tgs-hidden=${this.partHidden}
      >
        ${surface(hass, now, this.gestures, entityName(hass, now.entity, now.name) || "Card")}
        ${now.elements.map((part) => {
          const { place } = part;
          return html`<tgs-stack-part
            placed
            ?tall=${placeOf(place).height !== undefined}
            style=${styleMap(standing(part))}
            .hass=${hass}
            .config=${part as StackPartConfig}
          ></tgs-stack-part>`;
        })}
      </div>
      ${
        this.problems.length
          ? html`<div role="alert" class="problems">${this.problems.join("; ")}</div>`
          : nothing
      }`;
  }
}
define("tgs-canvas", TangramCanvas);
