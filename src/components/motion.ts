import type { Hass } from "../ha/types";
import { stateColor } from "../ha/types";
import type { Node } from "../schema/check";
import type { AppearAnimation, ChangeAnimation, PartAnimation } from "../schema/components";
import { cssColor } from "./style";

// How any part moves: all the time (`animation`), when its entity changes (`change_animation`), and
// as it comes and goes (`appear_animation`). The browser's own animations, started here, so a part
// that does not move costs nothing. A theme sets how fast and how strongly; nothing moves for those
// who ask their system for less motion.

const STRENGTH = "var(--tangram-motion-strength, 1)";
const COLOR = "var(--tgs-motion-color, var(--primary-color))";
const by = (length: string): string => `calc(${length} * ${STRENGTH})`;

/** What moves: the part itself, or a sheet of colour laid over it. */
export interface Movement {
  frames: Keyframe[];
  ms: number;
  easing?: string;
  over?: "flash" | "flow";
}

/** `shaped`: with no card to shine around, the light follows the shape of what is drawn, as a text's. */
export function always(kind: PartAnimation | undefined, shaped = false): Movement | undefined {
  const glow = (size: string, strength: string) => {
    const light = `0 0 ${by(size)} color-mix(in srgb, ${COLOR} ${strength}, transparent)`;
    return shaped ? { filter: `drop-shadow(${light})` } : { boxShadow: light };
  };
  switch (kind) {
    case "spin":
      return { frames: [{ transform: "rotate(0)" }, { transform: "rotate(1turn)" }], ms: 1600 };
    case "pulse":
      return {
        frames: [{ opacity: 1 }, { opacity: 0.35 }, { opacity: 1 }],
        ms: 1400,
        easing: "ease-in-out",
      };
    case "blink":
      return { frames: [{ opacity: 1 }, { opacity: 0 }], ms: 1000, easing: "steps(2, jump-none)" };
    case "shake":
      return {
        frames: ["0px", "-3px", "3px", "-3px", "0px", "0px"].map((x, at) => ({
          transform: `translateX(${by(x)})`,
          offset: [0, 0.1, 0.25, 0.4, 0.5, 1][at]!,
        })),
        ms: 900,
        easing: "ease-in-out",
      };
    case "glow": {
      const small = glow(shaped ? "2px" : "6px", "45%");
      return {
        frames: [small, glow(shaped ? "8px" : "22px", "100%"), small],
        ms: 2400,
        easing: "ease-in-out",
      };
    }
    case "float":
      return {
        frames: ["0px", "-4px", "0px"].map((y) => ({ transform: `translateY(${by(y)})` })),
        ms: 3000,
        easing: "ease-in-out",
      };
    case "flow":
      return {
        frames: [{ backgroundPosition: "150% 0" }, { backgroundPosition: "-50% 0" }],
        ms: 2600,
        over: "flow",
      };
    default:
      return undefined;
  }
}

/** `drawing`: a shape lights up in its own outline, where others have colour laid over their box. */
export function onChange(kind: ChangeAnimation | undefined, drawing = false): Movement | undefined {
  switch (kind) {
    case "flash":
      if (drawing)
        return {
          frames: [
            { filter: `brightness(1.4) drop-shadow(0 0 ${by("10px")} ${COLOR})` },
            { filter: "brightness(1) drop-shadow(0 0 0 transparent)" },
          ],
          ms: 900,
          easing: "ease-out",
        };
      return {
        frames: [{ opacity: 1 }, { opacity: 0 }],
        ms: 900,
        easing: "ease-out",
        over: "flash",
      };
    case "bump":
      return {
        frames: [
          { transform: "scale(1)" },
          { transform: `scale(calc(1 + 0.06 * ${STRENGTH}))` },
          { transform: "scale(1)" },
        ],
        ms: 350,
        easing: "ease-out",
      };
    default:
      // A roll is its texts' own (see text.ts).
      return undefined;
  }
}

/** From not there to there; going away is the same the other way round. */
export function onAppear(kind: AppearAnimation | undefined): Movement | undefined {
  const there = { opacity: 1, transform: "none" };
  const easing = "ease-out";
  switch (kind) {
    case "fade":
      return { frames: [{ opacity: 0 }, { opacity: 1 }], ms: 250, easing };
    case "slide":
      return {
        frames: [{ opacity: 0, transform: `translateY(${by("16px")})` }, there],
        ms: 250,
        easing,
      };
    case "grow":
      return { frames: [{ opacity: 0, transform: "scale(0.6)" }, there], ms: 250, easing };
    default:
      return undefined;
  }
}

/** What the user writes before the decimals: Home Assistant's own setting, or their language's. */
function decimalMark(locale: Hass["locale"]): string {
  switch (locale?.number_format) {
    case "decimal_comma":
    case "space_comma":
      return ",";
    case "comma_decimal":
    case "quote_decimal":
    case "none":
      return ".";
    default: {
      const language = locale?.number_format === "system" ? undefined : locale?.language;
      const parts = new Intl.NumberFormat(language).formatToParts(1.5);
      return parts.find((part) => part.type === "decimal")?.value ?? ".";
    }
  }
}

/** The numbers in a text, in its order: "1,234 W" is 1234, or 1.234 with a decimal comma. */
function numbersIn(text: string, mark: string): number[] {
  return [...text.matchAll(/[-\u2212]?\d(?:[\d.,'\u2019\u00a0\u202f]*\d)?/g)].map(([number]) =>
    parseFloat(
      [...number.replace("\u2212", "-")]
        .filter((sign) => sign === mark || /[-\d]/.test(sign))
        .join("")
        .replace(mark, "."),
    ),
  );
}

/** A new text rolls in: from below where a number went up, from above where it went down. */
export function rolling(before: string, after: string, locale?: Hass["locale"]): Movement {
  const mark = decimalMark(locale);
  const [was, is] = [numbersIn(before, mark), numbersIn(after, mark)];
  // The first that differs: a number in a name is the same in both.
  const at = is.findIndex((number, i) => number !== was[i]);
  const from = is[at]! < was[at]! ? "-80%" : "80%";
  return {
    frames: [
      { opacity: 0, transform: `translateY(${from})` },
      { opacity: 1, transform: "none" },
    ],
    ms: 350,
    easing: "ease-out",
  };
}

/** What moves all the time now, to stop at once when less motion is asked for. */
const looping = new Set<() => void>();
let wish: MediaQueryList | undefined;

function less(): boolean {
  if (!wish && typeof matchMedia === "function") {
    wish = matchMedia("(prefers-reduced-motion: reduce)");
    wish.addEventListener?.(
      "change",
      () => wish?.matches && [...looping].forEach((stop) => stop()),
    );
  }
  return wish?.matches === true;
}

/**
 * Starts it on an element, as fast as the theme says; nothing for those who ask for less motion. The
 * speed is read from the part, as what it draws has no styles until its card has a place for it.
 */
export function move(
  element: HTMLElement,
  { frames, ms, easing }: Movement,
  options: KeyframeAnimationOptions = {},
  part = element,
): Animation | undefined {
  if (less() || typeof element.animate !== "function") return undefined;
  const motion = element.animate(frames, { duration: ms, easing: easing ?? "linear", ...options });
  motion.playbackRate = speedOf(part);
  return motion;
}

function speedOf(part: HTMLElement): number {
  const speed = parseFloat(getComputedStyle(part).getPropertyValue("--tangram-motion-speed"));
  return speed > 0 ? speed : 1;
}

/** How many parts roll their texts: with none, a text that changes asks nothing of the page. */
let rollers = 0;

/** Whether the texts of a part, or of one around it, roll. */
export const rolls = (element: HTMLElement): boolean =>
  rollers > 0 && getComputedStyle(element).getPropertyValue("--tgs-roll").trim() === "1";

const UNKNOWN = new Set([undefined, "unavailable", "unknown"]);

/** What a part's entity said and says, or the entities it names where it has none of its own. */
export function changed(before: Hass | undefined, now: Hass, ids: readonly string[]): boolean {
  return ids.some((id) => {
    const [was, is] = [before?.states[id]?.state, now.states[id]?.state];
    return was !== is && !UNKNOWN.has(was) && !UNKNOWN.has(is);
  });
}

/** Coming at once with the view, or as its first states do, is no coming: a view opens still. */
const SETTLED_MS = 1500;

/** Letters and drawings, on no card: they shine in their own shape. */
const SHAPED = new Set(["text", "heading", "shape"]);

/** What the movement of one part goes by. */
interface Moving {
  type: string;
  animation?: PartAnimation;
  change_animation?: ChangeAnimation;
  appear_animation?: AppearAnimation;
  color?: unknown;
  entity?: unknown;
}

export class Motion {
  private readonly host: HTMLElement;
  private readonly face: () => HTMLElement;
  private since = 0;
  private running:
    { kind: string; on: HTMLElement; motion: Animation; sheet?: HTMLElement } | undefined;
  private leaving: Animation | undefined;
  private rolls: "0" | "1" | undefined;

  constructor(host: HTMLElement, face: () => HTMLElement) {
    this.host = host;
    this.face = face;
  }

  connected(): void {
    this.since = performance.now();
  }

  disconnected(): void {
    this.stop();
    this.leaving?.cancel();
    this.leaving = undefined;
    this.roll(undefined);
  }

  /** After the part is drawn: what goes on all the time, and what a change starts. */
  drawn(config: Node, hass: Hass, hasChanged: boolean): void {
    const now = config as unknown as Moving;
    this.roll(now.change_animation);
    // An icon moves its own drawing (icon.ts), not the badge on its corner.
    const icon = now.type === "icon" || this.host.localName === "tgs-icon";
    const face = this.face();
    // The dashes of a shape run along it (shape.ts), with no light over its box.
    const drawing = now.type === "shape";
    const loop =
      icon || (drawing && now.animation === "flow")
        ? undefined
        : always(now.animation, SHAPED.has(now.type) && face === this.host);
    const change = hasChanged ? onChange(now.change_animation, drawing) : undefined;
    if (loop || change) this.paint(now, hass);
    this.keep(loop && now.animation, loop, face);
    if (change) {
      const sheet = change.over ? this.sheet(change.over) : undefined;
      const motion = move(
        sheet ?? this.host,
        change,
        // On top of what goes on all the time, which may move it too.
        sheet ? {} : { composite: "add" },
        this.host,
      );
      const end = () => sheet?.remove();
      if (motion) motion.onfinish = motion.oncancel = end;
      else end();
    }
  }

  /** It comes: plays unless it only just got on the page. */
  come(kind: AppearAnimation | undefined): void {
    this.stay();
    const appear = onAppear(kind);
    if (appear && this.settled) move(this.host, appear);
  }

  /** It goes: true if `gone` is called later, once it has faded. */
  go(kind: AppearAnimation | undefined, gone: () => void): boolean {
    if (this.leaving) return true;
    const appear = onAppear(kind);
    if (!appear || !this.settled) return false;
    const motion = move(this.host, appear, { direction: "reverse", fill: "forwards" });
    if (!motion) return false;
    this.leaving = motion;
    motion.onfinish = () => {
      gone();
      this.stay();
    };
    return true;
  }

  /** It was on its way out, and is wanted again. */
  stay(): void {
    const { leaving } = this;
    this.leaving = undefined;
    leaving?.cancel();
  }

  private get settled(): boolean {
    return this.host.isConnected && performance.now() - this.since > SETTLED_MS;
  }

  private keep(kind: string | undefined, loop: Movement | undefined, face: HTMLElement): void {
    const shines = loop?.frames.some((frame) => "boxShadow" in frame);
    const on = shines ? face : this.host;
    const { running } = this;
    if (
      running &&
      running.kind === kind &&
      running.on === on &&
      running.sheet?.isConnected !== false
    ) {
      if (kind) running.motion.playbackRate = speedOf(this.host);
      return;
    }
    this.stop();
    if (!loop || !kind) return;
    const sheet = loop.over ? this.sheet(loop.over) : undefined;
    // A part within a card would be cut off at the card's edge: it shines inwards, in the card's
    // corners. A frame that draws no card, as a group's, is in none: it shines around what it holds.
    if (shines && on === this.host) {
      const inset = this.host.localName === "tgs-frame" ? "" : "inset ";
      for (const frame of loop.frames)
        Object.assign(frame, {
          boxShadow: `${inset}${String(frame.boxShadow)}`,
          borderRadius: "var(--tgs-radius)",
        });
    }
    const motion = move(
      sheet ?? on,
      loop,
      {
        iterations: Infinity,
        // Over the shadow the theme gives it, not in its place.
        ...(shines && { composite: "add" }),
        // The light runs the way the text is read.
        ...(loop.over === "flow" &&
          getComputedStyle(this.host).direction === "rtl" && { direction: "reverse" }),
      },
      this.host,
    );
    if (motion) {
      this.running = { kind, on, motion, ...(sheet && { sheet }) };
      looping.add(this.halt);
    } else sheet?.remove();
  }

  /** Asked for less motion while it moves: it stops, and starts again when it is next drawn. */
  private readonly halt = (): void => this.stop();

  private stop(): void {
    looping.delete(this.halt);
    this.running?.motion.cancel();
    this.running?.sheet?.remove();
    this.running = undefined;
  }

  /** The colour it shines in: its own, or that of its entity's state. */
  private paint({ color, entity }: Moving, hass: Hass): void {
    const own =
      typeof color === "string"
        ? cssColor(color)
        : typeof entity === "string"
          ? stateColor(hass.states[entity])
          : undefined;
    if (own) this.host.style.setProperty("--tgs-motion-color", own);
    else this.host.style.removeProperty("--tgs-motion-color");
  }

  /** Colour laid over the part, in its shape, which takes no press. */
  private sheet(kind: "flash" | "flow"): HTMLElement {
    const face = this.face();
    const sheet = document.createElement("span");
    sheet.className = "tgs-sheet";
    sheet.setAttribute("aria-hidden", "true");
    const strong = (percent: number) =>
      `color-mix(in srgb, ${COLOR} calc(${percent}% * ${STRENGTH}), transparent)`;
    sheet.style.cssText =
      "position:absolute;inset:0;z-index:2;pointer-events:none;" +
      // A part has no corners of its own: it stands in its card's.
      `border-radius:${face === this.host ? "var(--tgs-radius)" : "inherit"};` +
      (kind === "flash"
        ? `background:${strong(45)}`
        : `background:linear-gradient(100deg, transparent 30%, ${strong(35)} 50%, transparent 70%) 0 0 / 200% 100% no-repeat`);
    // A part whose own box holds nothing in place yet does so for its sheet.
    if (getComputedStyle(face).position === "static") face.style.position = "relative";
    (face === this.host ? (face.shadowRoot ?? face) : face).append(sheet);
    return sheet;
  }

  /** Its texts roll, and those of the parts in it that do not say otherwise. */
  private roll(kind: ChangeAnimation | undefined): void {
    const rolls = kind === undefined ? undefined : kind === "roll" ? "1" : "0";
    if (rolls === this.rolls) return;
    rollers += Number(rolls ?? 0) - Number(this.rolls ?? 0);
    this.rolls = rolls;
    if (rolls) this.host.style.setProperty("--tgs-roll", rolls);
    else this.host.style.removeProperty("--tgs-roll");
  }
}
