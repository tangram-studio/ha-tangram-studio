import { define } from "../define";
import { css, html, nothing, svg, type TemplateResult } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { ShapeConfig } from "../schema/components";
import { Part, shared } from "./base";
import {
  strokeOf,
  blob,
  dashes,
  drawable,
  isWide,
  kindOf,
  lineBox,
  SIZE,
  DASH,
  THICKNESS,
  type Box,
} from "./shape-model";
import { cssColor } from "./style";
import { stateColor } from "../ha/types";

/** The box a path is drawn in, as the browser finds it: its curves go past its points. */
const boxes = new Map<string, Box>();
function boxOf(path: string): Box {
  const known = boxes.get(path);
  if (known) return known;
  const drawing = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const drawn = document.createElementNS("http://www.w3.org/2000/svg", "path");
  drawing.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
  drawn.setAttribute("d", path);
  drawing.append(drawn);
  document.body.append(drawing);
  let box: Box = { x: 0, y: 0, width: 0, height: 0 };
  try {
    box = drawn.getBBox();
  } catch {
    // A page that is not drawn itself, as in a hidden frame, measures nothing.
  }
  drawing.remove();
  // One that measured nothing may yet, once its page is shown.
  if (box.width || box.height) boxes.set(path, drawable(box));
  return drawable(box);
}

/**
 * A circle, a ring, a line, a blob or a path of one's own. It is decoration: it says nothing to a
 * screen reader, and a press goes to what it is on. On a canvas its place may give it another width or
 * height (see `standing`), which it then fills.
 */
export class TangramShape extends Part<Omit<ShapeConfig, "type">> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
        flex: none;
        box-sizing: border-box;
        max-width: 100%;
        width: var(--tgs-shape-width, var(--tgs-shape-free, var(--width)));
        height: var(--tgs-shape-height, var(--height));
        aspect-ratio: var(--ratio);
      }
      /* It has no proportions to keep: as high as asked, it is as wide as it was. */
      :host([line]) {
        width: var(--tgs-shape-width, var(--width));
      }
      svg {
        display: block;
        width: 100%;
        height: 100%;
        overflow: visible;
        transition:
          color 0.3s ease-in-out,
          opacity 0.3s ease-in-out;
      }
      /* Inside its round ends; a line has no height of its own, and without any it is not drawn. */
      :host([line]) svg {
        width: max(0.1px, calc(100% - var(--thickness)));
        height: max(0.1px, calc(100% - var(--thickness)));
        margin: calc(var(--thickness) / 2);
      }
      /* On a canvas the sides change over right to left, and so do a line's ends. */
      :host([line]:dir(rtl)) svg {
        transform: scaleX(var(--tgs-shape-turns, 1));
      }
      .fill {
        fill: currentColor;
      }
      .stroke {
        fill: none;
        stroke: currentColor;
        stroke-width: var(--thickness);
        /* As thick as asked, however its place stretches it. */
        vector-effect: non-scaling-stroke;
      }
      .ring {
        rx: var(--radius);
        ry: var(--radius);
      }
      .flow {
        animation: tgs-dashes calc(var(--turn) / var(--tangram-motion-speed, 1)) linear infinite;
      }
      @keyframes tgs-dashes {
        to {
          stroke-dashoffset: var(--back);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        svg {
          transition: none;
        }
        .flow {
          animation: none;
        }
      }
    `,
  ];

  /** How large it is, unless its place says so. */
  private fit(width: string, height: string, ratio = "auto"): void {
    for (const [name, value] of Object.entries({ width, height, ratio }))
      this.style.setProperty(`--${name}`, value);
  }

  /** Its own, else that of its entity's state, as an icon's. */
  private color(): string {
    const { color, entity } = this.now ?? {};
    return color || !entity ? cssColor(color ?? "primary") : stateColor(this.hass?.states[entity]);
  }

  override render() {
    if (!this.hass || !this.now) return nothing;
    const { now } = this;
    const kind = kindOf(now);
    const size = now.size ?? SIZE;
    // A ring thicker than half its size would have no hole and stand out of its box.
    const most = kind === "line" ? Infinity : size / 2;
    const thickness = Math.min(now.thickness ?? THICKNESS, most);
    this.toggleAttribute("line", kind === "line");
    this.toggleAttribute("wide", isWide(now));

    /** The line it is drawn with, in dashes that run along it where it flows. */
    const stroke = (round?: number) => {
      // What flows does so in dashes.
      const dash = dashes(now.dash ?? (now.animation === "flow" ? DASH : undefined), round);
      return {
        class: dash && now.animation === "flow" ? "stroke flow" : "stroke",
        style: styleMap({
          ...strokeOf(dash, thickness),
          "--back": dash ? String(-2 * dash) : undefined,
          "--turn": dash ? `${(2 * dash) / 20}s` : undefined,
        }),
      };
    };
    const drawing = (inside: TemplateResult, box?: Box) =>
      html`<svg
        aria-hidden="true"
        viewBox=${box ? `${box.x} ${box.y} ${box.width} ${box.height}` : nothing}
        preserveAspectRatio=${box ? "none" : nothing}
        style=${styleMap({
          color: this.color(),
          opacity: now.opacity === undefined ? undefined : String(now.opacity / 100),
          transform: box && now.rotate ? `rotate(${now.rotate}deg)` : undefined,
          "--thickness": `${thickness}px`,
        })}
      >
        ${inside}
      </svg>`;

    if (kind === "line") {
      const { width, height, line } = lineBox(size, thickness, now.rotate);
      this.fit(isWide(now) ? "100%" : `${width}px`, `${height}px`);
      const { class: named, style } = stroke();
      return drawing(
        svg`<line x1=${line.x1} y1=${line.y1} x2=${line.x2} y2=${line.y2} class=${named} style=${style}></line>`,
      );
    }
    if (kind === "circle" || kind === "ring") {
      this.fit(`${size}px`, "auto", "1");
      if (kind === "circle")
        return drawing(svg`<ellipse cx="50%" cy="50%" rx="50%" ry="50%" class="fill"></ellipse>`);
      const radius = `max(0.1px, calc(50% - ${thickness / 2}px))`;
      const { class: named, style } = stroke(Math.PI * (size - thickness));
      return drawing(
        svg`<g style=${styleMap({ "--radius": radius })}><ellipse cx="50%" cy="50%" pathLength=${Math.PI * (size - thickness)} class="ring ${named}" style=${style}></ellipse></g>`,
      );
    }
    const path = kind === "blob" ? blob(now.variation) : (now.path ?? "");
    const box = kind === "blob" ? { x: 0, y: 0, width: 100, height: 100 } : boxOf(path);
    this.fit(`${size}px`, "auto", `${box.width} / ${box.height}`);
    // With a thickness it is drawn as an outline.
    if (now.thickness === undefined) return drawing(svg`<path d=${path} class="fill"></path>`, box);
    const { class: named, style } = stroke();
    return drawing(svg`<path d=${path} class=${named} style=${style}></path>`, box);
  }
}
define("tgs-shape", TangramShape);
