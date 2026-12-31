import { LitElement, css, type PropertyValues } from "lit";
import { lightVariables, type Hass } from "../ha/types";
import { logProblems } from "../ha/log";
import { registry } from "../tangram/registry-client";
import {
  applyGlobalTheme,
  setVariables,
  themeClass,
  themeList,
  themeSheet,
} from "../tangram/themes";
import { styleVariables } from "./style";
import { concerns, filtersIn, watchedBy } from "../ha/watch";
import { isNode, type Node } from "../schema/check";
import { same } from "../schema/same";
import type { AppearAnimation, StyleConfig } from "../schema/components";
import { cssProblems, piecesOf, sheetText } from "./custom-css";
import { Dynamics, PART } from "./dynamic";
import { changed as hasChanged, Motion } from "./motion";

/**
 * What a part's `theme`, `style` and `use_light_color` put on its element: the theme's class, and the
 * variables inline, so its own `style` beats its theme. Each reaches everything inside it.
 */
export class Look {
  /** The variables set inline, to take away when they change. */
  private inline: Record<string, string> = {};
  private className: string | undefined;

  /** Puts them on `element`; says why the theme cannot be used, if it cannot. */
  apply(element: HTMLElement, hass: Hass, config: Node): string | undefined {
    const { theme, use_light_color, style } = config as {
      theme?: unknown;
      use_light_color?: unknown;
      style?: StyleConfig;
    };
    const applied = themeClass(hass, registry.current, themeList(theme));
    if (applied.className !== this.className) {
      if (this.className) element.classList.remove(this.className);
      if (applied.className) element.classList.add(applied.className);
      this.className = applied.className;
    }
    this.inline = setVariables(element, this.inline, {
      ...lightVariables(use_light_color),
      ...(isStyle(style) ? styleVariables(style) : {}),
    });
    return applied.problem;
  }
}

const isStyle = (style: unknown): style is StyleConfig =>
  typeof style === "object" && style !== null && !Array.isArray(style);

/** Takes the themes' classes into a shadow root (see `themeClass`). */
export function adoptThemes(root: HTMLElement | DocumentFragment): void {
  if (themeSheet && root instanceof ShadowRoot) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, themeSheet];
  }
}

/** The type of those that a list holds, which may leave it out. */
const TYPES: Record<string, string | undefined> = {
  "tgs-row": "row",
  "tgs-badge": "badge",
  "tgs-sub-button": "sub_button",
};

/** The snapshot each configuration was last given under: its themes and words are drawn from it. */
const givenUnder = new WeakMap<object, unknown>();

/**
 * Whether a part's configuration says something else than the one before. What draws a part makes its
 * options anew each time, mostly with the same in them, and that is no reason to draw it again.
 */
export function saysElse(now: unknown, before: unknown): boolean {
  const { current } = registry;
  const under = isNode(before) ? givenUnder.get(before) : undefined;
  if (isNode(now)) givenUnder.set(now, current);
  return now !== before && !(under === current && same(now, before));
}

/** Base of every component element: it gets Home Assistant and its validated configuration. */
export abstract class Part<Config> extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { attribute: false, hasChanged: saysElse },
  };
  declare hass: Hass;
  declare config: Config;
  /** The configuration at this moment, with conditions and templates worked out. */
  protected now!: Config;
  protected problems: string[] = [];
  /** Shown even when hidden, while the dashboard is being edited. */
  protected get reveal(): boolean {
    return false;
  }
  /** What would hide the part, while it is shown only because it is being edited. */
  protected revealed: string | undefined;
  /** False to stay hidden: the part has nothing to offer right now (see sub-button). */
  protected offers(): boolean {
    return true;
  }
  private readonly dynamics = new Dynamics(this);
  private readonly look = new Look();
  private readonly motion = new Motion(this, () => this.face);
  /** What it was last drawn with, to tell what changed. */
  private last: Hass | undefined;
  /** What it shines around, or is laid over, when it moves: its card, where it draws one. */
  protected get face(): HTMLElement {
    return this;
  }
  /**
   * What `&` stands for in its `css`: itself, or what it draws as its card. Undefined where what it
   * draws inside itself takes the CSS instead.
   */
  protected get cssFace(): string | undefined {
    return ":host";
  }
  /** The part's own CSS as last put on. */
  private ownCss: { text: string; sheet: CSSStyleSheet } | undefined;

  /** Puts its `css` on its shadow root, after every sheet of its own; says what cannot be used. */
  private wear(): string[] {
    const { type = TYPES[this.localName] ?? "", css } = this.now as { type?: string; css?: string };
    const face = typeof css === "string" && css.trim() ? this.cssFace : undefined;
    const text = face ? sheetText(css!, type, face) : "";
    if (text !== (this.ownCss?.text ?? "") && this.renderRoot instanceof ShadowRoot) {
      const others = this.renderRoot.adoptedStyleSheets.filter((one) => one !== this.ownCss?.sheet);
      this.ownCss = text ? { text, sheet: new CSSStyleSheet() } : undefined;
      this.ownCss?.sheet.replaceSync(text);
      this.renderRoot.adoptedStyleSheets = [...others, ...(this.ownCss ? [this.ownCss.sheet] : [])];
    }
    return face ? cssProblems(css!, type) : [];
  }

  /** What moves it; what a part draws inside itself may be what moves instead (see stack.ts). */
  protected get moving(): Node {
    return (this.now ?? {}) as Node;
  }
  /** Marks a component element; see `cardOf` in `dynamic.ts`. */
  readonly [PART] = true;

  /** Every part's shadow root takes in the sheet of the themes' classes. */
  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    adoptThemes(root);
    return root;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.motion.connected();
    // What went on all the time stopped when it left the page, and its texts no longer roll.
    if (this.hasUpdated && (this.moving.animation || this.moving.change_animation))
      this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.motion.disconnected();
    // What changes while it is away is no news when it is back.
    this.last = undefined;
    if (!this.hidden && this.away) this.show(false);
  }

  /** After every update, also of a part with an `updated` of its own. */
  protected override update(changed: PropertyValues): void {
    super.update(changed);
    if (!this.hass || !this.now) return;
    const { moving } = this;
    const { entity } = moving;
    const watched = moving.change_animation ? watchedBy(this.config) : undefined;
    const ids =
      typeof entity === "string" ? [entity] : watched && watched !== "all" ? [...watched] : [];
    this.motion.drawn(moving, this.hass, !!watched && hasChanged(this.last, this.hass, ids));
    this.last = this.hass;
  }

  /** A new `hass` alone redraws only when something this part reads changed (`ha/watch.ts`). */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.size !== 1 || !changed.has("hass")) return true;
    const before = changed.get("hass") as Hass | undefined;
    if (!before || !this.hass) return true;
    // Light and dark, and Home Assistant's themes, change what a theme sets.
    if (before.themes !== this.hass.themes) return true;
    return concerns(before, this.hass, watchedBy(this.config), filtersIn(this.config));
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.hass || !this.config) return;
    const computed = this.dynamics.compute(this.hass, this.config as Node);
    const { config, problems } = computed;
    this.now = config as Config;
    applyGlobalTheme(registry.current, this.hass);
    const problem = this.look.apply(this, this.hass, config as Node);
    const wrong = this.wear();
    this.problems = [...problems, ...(problem ? [`theme: ${problem}`] : []), ...wrong];
    logProblems(this.problems);
    const away = computed.hidden || !this.offers();
    // Shown only because it is being edited: it says so, and why.
    this.revealed =
      away && this.reveal
        ? computed.hiddenBy === "visibility"
          ? "visibility"
          : computed.hiddenBy === "hidden"
            ? "hidden option"
            : "nothing to show"
        : undefined;
    const hidden = away && !this.reveal;
    this.away = hidden;
    const { appear_animation: appear } = this.now as { appear_animation?: AppearAnimation };
    if (!hidden) this.motion.stay();
    if (this.hidden === hidden) return;
    // It stays in its place until it has gone, unless it is wanted again before that.
    if (hidden && this.motion.go(appear, () => this.away && this.show(false))) return;
    this.show(!hidden);
    if (!hidden) this.motion.come(appear);
  }
  /** Whether it is to be hidden, though it may still be on its way out. */
  private away = false;

  private show(shown: boolean): void {
    this.hidden = !shown;
    this.dispatchEvent(new CustomEvent("tgs-hidden", { bubbles: true, composed: false }));
  }
}

/**
 * A part's configuration for what it draws inside itself as the same part (a card's frame, a
 * stack's place): its `style` and `theme` are already on the outer element and reach it from there,
 * and it is the outer one that moves. An icon alone turns its own drawing.
 */
export function inner<T>(config: T): T {
  const rest = { ...config } as T & Node & { css?: unknown };
  for (const key of ["style", "theme", "change_animation", "appear_animation"]) delete rest[key];
  if (rest.type !== "icon") delete rest.animation;
  // Its pieces are drawn there.
  const pieces = typeof rest.css === "string" ? piecesOf(rest.css) : undefined;
  if (pieces) rest.css = pieces;
  else delete rest.css;
  return rest;
}

export const shared = css`
  :host {
    --tgs-radius: var(--tangram-border-radius, var(--ha-card-border-radius, 12px));
    --tgs-surface: var(
      --tangram-surface-color,
      color-mix(in srgb, var(--primary-text-color) 7%, transparent)
    );
    /* Error text: the theme's error colour taken towards its text colour, legible (4.5:1) on cards. */
    --tgs-error-text: var(
      --tangram-error-text-color,
      color-mix(in srgb, var(--error-color) 70%, var(--primary-text-color))
    );
    /* How much an unavailable or disabled part fades. */
    --tgs-off-opacity: var(--tangram-off-opacity, 50%);
    box-sizing: border-box;
    font-family: var(--ha-font-family-body, Roboto, sans-serif);
    color: var(--primary-text-color);
  }
  :host([hidden]) {
    display: none !important;
  }
  :focus-visible {
    outline: 2px solid var(--tangram-focus-color, var(--primary-color));
    outline-offset: 2px;
  }
  /* For screen readers alone. */
  .spoken {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
