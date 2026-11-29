// The documentation site's live examples: `<tangram-live tangram="std_light" variant="Dimmed">`
// draws a variant of a dev tangram with the same code Home Assistant runs, on a page without Home
// Assistant. What the cards need from Home Assistant comes from `snapshot.json`
// (dev/live-snapshot.mjs): its theme, the states of the entities the examples use, icons and the
// text of states. Every entity is made up, as in the Studio, so pressing a part plays on the page.
// A variant that needs Home Assistant itself (its card features, one of its cards, templates) is
// left as the picture the element holds.
import { LitElement, css, html, nothing, svg, unsafeCSS, type PropertyValues } from "lit";
import type { Hass, HassEntity } from "../ha/types";
import { DARK } from "../studio/dark-palette";
import { after, mockedStates, type MockAction } from "../studio/mock";
import "../studio/preview";
import { resolveInstance, type RegistryEntry, type Tangrams } from "../tangram/resolve";
import {
  formatters,
  namedIconPath,
  needsHomeAssistant,
  shownFor,
  stateIconPath,
  type Shown,
  type Snapshot,
} from "./model";
import snapshot from "./snapshot.json";

const ha = snapshot as unknown as Snapshot;

// --- Home Assistant's own elements, as far as the cards use them ---------------------------------

class SvgIcon extends LitElement {
  static override properties = { path: { attribute: false } };
  declare path: string | undefined;
  static override styles = unsafeCSS(ha.styles["ha-svg-icon"] ?? "");
  override render() {
    return html`<svg
      viewBox="0 0 24 24"
      preserveAspectRatio="xMidYMid meet"
      focusable="false"
      role="img"
      aria-hidden="true"
    >
      <g>${this.path ? svgPath(this.path) : nothing}</g>
    </svg>`;
  }
}

// A <path> made by html`` would not be an SVG element; svg`` makes it one.
const svgPath = (d: string) => svg`<path class="primary-path" d=${d}></path>`;

class Icon extends LitElement {
  static override properties = { icon: {} };
  declare icon: string | undefined;
  static override styles = unsafeCSS(ha.styles["ha-icon"] ?? "");
  override render() {
    return html`<ha-svg-icon .path=${namedIconPath(ha, this.icon)}></ha-svg-icon>`;
  }
}

class StateIcon extends LitElement {
  static override properties = {
    stateObj: { attribute: false },
    icon: {},
    hass: { attribute: false },
  };
  declare stateObj: HassEntity | undefined;
  declare icon: string | undefined;
  declare hass: unknown;
  static override styles = unsafeCSS(ha.styles["ha-state-icon"] ?? "");
  override render() {
    const path = this.icon
      ? namedIconPath(ha, this.icon)
      : this.stateObj
        ? stateIconPath(ha, this.stateObj)
        : undefined;
    return html`<ha-svg-icon .path=${path}></ha-svg-icon>`;
  }
}

class Card extends LitElement {
  static override styles = unsafeCSS(ha.styles["ha-card"] ?? "");
  override render() {
    return html`<slot></slot>`;
  }
}

for (const [tag, element] of [
  ["ha-svg-icon", SvgIcon],
  ["ha-icon", Icon],
  ["ha-state-icon", StateIcon],
  ["ha-card", Card],
] as const)
  if (!customElements.get(tag)) customElements.define(tag, element);

// --- a hass without Home Assistant ---------------------------------------------------------------

const { formatState, formatAttribute } = formatters(ha);

const loaded = new Date().toISOString();
/** The captured entities, changed just now: their capture time would read as long ago. */
const states: Record<string, HassEntity> = Object.fromEntries(
  Object.entries(ha.entities).map(([id, entity]) => [
    id,
    { ...entity, last_changed: loaded, last_updated: loaded },
  ]),
);

function hassWith(tangrams: Tangrams): Hass {
  return {
    states,
    locale: { language: "en", time_format: "language", time_zone: "local" },
    config: ha.config as Hass["config"],
    user: { id: "visitor", is_admin: false },
    callService: () => Promise.resolve(undefined),
    formatEntityState: formatState,
    formatEntityAttributeValue: formatAttribute,
    connection: {
      subscribeMessage: <T>(callback: (message: T) => void, message: { type: string }) => {
        if (message.type === "tangram_studio/subscribe")
          queueMicrotask(() => callback({ tangrams, errors: [] } as T));
        return Promise.resolve(() => Promise.resolve());
      },
    },
  } as unknown as Hass;
}

// --- the tangrams --------------------------------------------------------------------------------

let gathered: Promise<Tangrams> | undefined;
/** The dev tangrams, as the site's build gathered them (tangrams.json beside this module). */
const tangramsFrom = (url: string): Promise<Tangrams> =>
  (gathered ??= fetch(url)
    .then((response) => response.json() as Promise<Record<string, RegistryEntry>>)
    .then((entries) => entries as Tangrams));

const declarations = (vars: Record<string, string>) =>
  Object.entries(vars)
    .map(([name, value]) => `${name}:${value};`)
    .join("");

/**
 * `<tangram-live tangram="…" variant="…" tangrams="…/tangrams.json">` holding the variant's picture.
 * Without `variant`, the tangram as the Studio first shows it.
 */
export class TangramLive extends LitElement {
  static override properties = {
    tangram: {},
    variant: {},
    tangrams: {},
    dark: { type: Boolean, reflect: true },
    live: { type: Boolean, reflect: true },
    shown: { state: true },
    told: { state: true },
  };
  declare tangram: string;
  declare variant: string | null;
  declare tangrams: string;
  declare dark: boolean;
  /** Drawn live; otherwise the picture inside is shown. */
  declare live: boolean;
  declare shown: Shown | undefined;
  /** What the last press would have done. */
  declare told: string;
  private hass?: Hass;
  private all?: Tangrams;
  private readonly watch = new MutationObserver(() => this.readTheme());

  constructor() {
    super();
    this.variant = null;
    this.dark = false;
    this.live = false;
    this.told = "";
  }

  static override styles = [
    unsafeCSS(`.frame{${declarations(ha.light)}}`),
    unsafeCSS(`:host([dark]) .frame{${declarations(DARK)}}`),
    css`
      :host {
        display: block;
        margin-block: 8px 16px;
      }
      .frame {
        box-sizing: border-box;
        width: 404px;
        max-width: 100%;
        padding: 16px;
        border: 1px dashed var(--divider-color);
        border-radius: 12px;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
        font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
        -webkit-font-smoothing: antialiased;
      }
      .told {
        min-height: 1.5em;
        margin: 6px 0 0;
        font-size: 0.85em;
        opacity: 0.8;
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    this.readTheme();
    this.watch.observe(document.documentElement, { attributeFilter: ["data-theme"] });
    void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.watch.disconnect();
  }

  private readTheme(): void {
    this.dark = document.documentElement.dataset.theme === "dark";
  }

  private async load(): Promise<void> {
    try {
      const all = await tangramsFrom(this.tangrams);
      const shown = shownFor(all, this.tangram, this.variant, states);
      if (!shown) return;
      const resolved = resolveInstance(shown.instance, all);
      if (!resolved.ok || needsHomeAssistant(resolved.config)) return;
      this.all = all;
      this.hass = hassWith(all);
      this.shown = shown;
      this.live = true;
    } catch {
      // The picture stays.
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    if ((changed.has("tangram") || changed.has("variant")) && this.isConnected && this.all)
      void this.load();
  }

  private played = (event: CustomEvent<MockAction>): void => {
    const action = event.detail;
    const shown = this.shown ? mockedStates(states, this.shown.mocks)[action.entity] : undefined;
    const name = String(shown?.attributes.friendly_name ?? action.entity);
    // As the Studio lists it: a call by its name, or what would have happened.
    const what = action.text.startsWith("would ") ? action.text : `called ${action.text}`;
    this.told = `${name}: ${what}${action.after ? "" : ", which changes nothing here"}`;
    if (action.after && this.shown)
      this.shown = {
        ...this.shown,
        mocks: {
          ...this.shown.mocks,
          [action.entity]: after(this.shown.mocks[action.entity], action.after),
        },
      };
  };

  override render() {
    const { shown } = this;
    return html`${
      shown
        ? html`<div class="frame">
              <tgs-studio-preview
                .hass=${this.hass}
                .tangrams=${this.all}
                .instance=${shown.instance}
                .mocks=${shown.mocks}
                quiet
                @mock-action=${this.played}
              ></tgs-studio-preview>
            </div>
            <p class="told" aria-live="polite">${this.told}</p>`
        : html`<slot></slot>`
    }`;
  }
}

if (!customElements.get("tangram-live")) customElements.define("tangram-live", TangramLive);
