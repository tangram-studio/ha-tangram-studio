import { LitElement, css, type PropertyValues } from "lit";
import { lightVariables, type Hass } from "../ha/types";
import { logProblems } from "../ha/log";
import { registry } from "../tangram/registry-client";
import { applyGlobalTheme, setVariables, themeOn } from "../tangram/themes";
import { concerns, watchedBy } from "../ha/watch";
import type { Node } from "../schema/check";
import { Dynamics, PART } from "./dynamic";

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
  /** False to stay hidden: the part has nothing to offer right now (see sub-button). */
  protected offers(): boolean {
    return true;
  }
  private readonly dynamics = new Dynamics(this);
  /** The variables this part's `theme:` set on it, to take away when it changes. */
  private themed: Record<string, string> = {};
  /** Marks a component element; see `cardOf` in `dynamic.ts`. */
  readonly [PART] = true;

  /** A new `hass` alone redraws only when something this part reads changed (`ha/watch.ts`). */
  protected override shouldUpdate(changed: PropertyValues): boolean {
    if (changed.size !== 1 || !changed.has("hass")) return true;
    const before = changed.get("hass") as Hass | undefined;
    if (!before || !this.hass) return true;
    // Light and dark, and Home Assistant's themes, change what a theme sets.
    if (before.themes !== this.hass.themes) return true;
    return concerns(before, this.hass, watchedBy(this.config));
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (!this.hass || !this.config) return;
    const computed = this.dynamics.compute(this.hass, this.config as Node);
    const { config, problems } = computed;
    this.now = config as Config;
    const theme = (config as { theme?: unknown }).theme;
    const snapshot = registry.current;
    applyGlobalTheme(snapshot, this.hass);
    const applied =
      typeof theme === "string" && theme
        ? themeOn(this.hass, snapshot, theme)
        : { variables: {}, problem: undefined };
    this.themed = setVariables(this, this.themed, {
      ...applied.variables,
      ...lightVariables((config as { light_color?: unknown }).light_color),
    });
    this.problems = applied.problem ? [...problems, `theme: ${applied.problem}`] : problems;
    logProblems(this.problems);
    const hidden = (computed.hidden || !this.offers()) && !this.reveal;
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.dispatchEvent(new CustomEvent("tgs-hidden", { bubbles: true, composed: false }));
  }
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
    outline: 2px solid var(--primary-color);
    outline-offset: 2px;
  }
`;
