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
import type { Node } from "../schema/check";
import type { StyleConfig } from "../schema/components";
import { Dynamics, PART } from "./dynamic";

/**
 * What a part's `theme`, `style` and `light_color` put on its element: the theme's class, and the
 * variables inline, so its own `style` beats its theme. Each reaches everything inside it.
 */
export class Look {
  /** The variables set inline, to take away when they change. */
  private inline: Record<string, string> = {};
  private className: string | undefined;

  /** Puts them on `element`; says why the theme cannot be used, if it cannot. */
  apply(element: HTMLElement, hass: Hass, config: Node): string | undefined {
    const { theme, light_color, style } = config as {
      theme?: unknown;
      light_color?: unknown;
      style?: StyleConfig;
    };
    const applied = themeClass(hass, registry.current, themeList(theme));
    if (applied.className !== this.className) {
      if (this.className) element.classList.remove(this.className);
      if (applied.className) element.classList.add(applied.className);
      this.className = applied.className;
    }
    this.inline = setVariables(element, this.inline, {
      ...lightVariables(light_color),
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

/** Base of every component element: it gets Home Assistant and its validated configuration. */
export abstract class Part<Config> extends LitElement {
  static override properties = { hass: { attribute: false }, config: { attribute: false } };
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
  /** Marks a component element; see `cardOf` in `dynamic.ts`. */
  readonly [PART] = true;

  /** Every part's shadow root takes in the sheet of the themes' classes. */
  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    adoptThemes(root);
    return root;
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
    this.problems = problem ? [...problems, `theme: ${problem}`] : problems;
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
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.dispatchEvent(new CustomEvent("tgs-hidden", { bubbles: true, composed: false }));
  }
}

/**
 * A part's configuration for what it draws inside itself as the same part (a card's frame, a
 * stack's place): its `style` and `theme` are already on the outer element and reach it from there.
 */
export function inner<T>(config: T): T {
  const rest = { ...config } as T & { style?: unknown; theme?: unknown };
  delete rest.style;
  delete rest.theme;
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
