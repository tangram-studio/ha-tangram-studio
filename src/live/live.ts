// The documentation site's live examples: `<tangram-live tangram="light" variant="Dimmed">`
// draws a variant of a dev tangram with the same code Home Assistant runs, on a page without Home
// Assistant. What the cards need from Home Assistant comes from `snapshot.json`
// (dev/live-snapshot.mjs): its theme, the states of the entities the examples use, icons and the
// text of states. Every entity is made up, as in the Studio, so pressing a part plays on the page.
// Home Assistant's tile card and its brightness and area controls features are simple clones here
// (clones.ts). A variant that needs Home Assistant itself (its other cards and card features,
// templates) is shown as Home Assistant drew it once (`frozen`, written by dev/live-snapshot.mjs),
// without presses; failing that, as the picture the element holds.
import { LitElement, css, html, nothing, svg, unsafeCSS, type PropertyValues } from "lit";
import { keyed } from "lit/directives/keyed.js";
import type { Hass, HassEntity } from "../ha/types";
import { DARK } from "../studio/dark-palette";
import { DARK_DEFAULTS, readTheme, themeVariables, type ThemeEntry } from "../tangram/themes";
import { after, mockedHome, played, type MockAction } from "../studio/mock";
import type { StudioPreview } from "../studio/preview";
import "../studio/preview";
import { complete } from "../tangram/extend";
import { resolveInstance, type RegistryEntry, type Tangrams } from "../tangram/resolve";
import {
  comeAndGo,
  formatters,
  howTo,
  namedIconPath,
  needsHomeAssistant,
  shownFor,
  stateIconPath,
  type Shown,
  type Snapshot,
} from "./model";
import { defineClones } from "./clones";
import "./add";
import snapshot from "./snapshot.json";

const ha = snapshot as unknown as Snapshot;
defineClones(ha);
/** Home Assistant's own colours, light. */
export const LIGHT: Record<string, string> = ha.light;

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

/** The areas the examples' entities are in, as Home Assistant's registries give them. */
const areas = Object.fromEntries(
  Object.entries(ha.areas ?? {}).map(([id, area]) => [id, { name: area.name, icon: area.icon }]),
);
const registry = Object.fromEntries(
  Object.entries(ha.areas ?? {}).flatMap(([area_id, area]) =>
    area.entities.map((entity_id) => [entity_id, { entity_id, area_id }]),
  ),
);

export function hassWith(tangrams: Tangrams, themes: Themes): Hass {
  return {
    states,
    areas,
    entities: registry,
    locale: { language: "en", time_format: "language", time_zone: "local" },
    config: ha.config as Hass["config"],
    user: { id: "visitor", is_admin: false },
    callService: () => Promise.resolve(undefined),
    formatEntityState: formatState,
    formatEntityAttributeValue: formatAttribute,
    connection: {
      subscribeMessage: <T>(callback: (message: T) => void, message: { type: string }) => {
        if (message.type === "tangram_studio/subscribe")
          queueMicrotask(() => callback({ tangrams, themes, errors: [] } as T));
        return Promise.resolve(() => Promise.resolve());
      },
    },
  } as unknown as Hass;
}

type Themes = Record<string, ThemeEntry>;

// --- the tangrams --------------------------------------------------------------------------------

let gathered: Promise<Tangrams> | undefined;
/** The dev tangrams, as the site's build gathered them (tangrams.json beside this module). */
export const tangramsFrom = (url: string): Promise<Tangrams> =>
  (gathered ??= fetch(url)
    .then((response) => response.json() as Promise<Record<string, RegistryEntry>>)
    .then((entries) => complete(entries as Tangrams)));

let shipped: Promise<Themes> | undefined;
/** The shipped themes, beside them (themes.json): a page's reader picks one for its examples. */
export const themesFrom = (url: string): Promise<Themes> =>
  (shipped ??= fetch(url).then((response) => response.json() as Promise<Themes>));

const declarations = (vars: Record<string, string>) =>
  Object.entries(vars)
    .map(([name, value]) => `${name}:${value};`)
    .join("");

/** An entity without a name, by its id in words: `input_boolean.child_lock` is "Child lock". */
const nameOf = (entity: string) => {
  const words = (entity.split(".")[1] ?? entity).replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

interface Look {
  values?: Record<string, string>;
  modes?: { light?: Record<string, string>; dark?: Record<string, string> };
}

/** The name a component example is drawn under, as a tangram of its own. */
const EXAMPLE = "docs_example";

/** The tangrams with a component example among them, its made-up states as its one variant. */
function withExample(all: Tangrams, component: string | null, made: string | null): Tangrams {
  if (!component) return all;
  const render = JSON.parse(component) as Record<string, unknown>;
  const definition = {
    tangram: EXAMPLE,
    render,
    variants: { Example: { states: made ? (JSON.parse(made) as unknown) : {} } },
  };
  return { ...all, [EXAMPLE]: { file: "", origin: "file", definition } } as unknown as Tangrams;
}

/**
 * `<tangram-live tangram="…" variant="…" tangrams="…/tangrams.json">` holding the variant's picture.
 * Without `variant`, the tangram as the Studio first shows it. With `held="entity"`, the variant
 * shows that entity in a state no press could set again, so it takes no presses and says so.
 */
export class TangramLive extends LitElement {
  static override properties = {
    tangram: {},
    variant: {},
    tangrams: {},
    held: {},
    frozen: {},
    /** The card alone, without what each press does: in the list of examples. */
    bare: { type: Boolean, reflect: true },
    hiding: { type: Boolean },
    component: {},
    states: {},
    look: { type: Object },
    theme: {},
    addOn: { attribute: "add-ons" },
    mode: {},
    picked: { state: true },
    addOns: { state: true },
    themes: { state: true },
    dark: { type: Boolean, reflect: true },
    live: { type: Boolean, reflect: true },
    shown: { state: true },
    drawn: { state: true },
    settled: { state: true },
    told: { state: true },
  };
  declare tangram: string;
  declare variant: string | null;
  declare tangrams: string;
  declare held: string | null;
  declare bare: boolean;
  /** What a dashboard hides is hidden, in place of being shown and marked. */
  declare hiding: boolean;
  /** Where the variant as Home Assistant drew it is, for a variant that needs Home Assistant. */
  declare frozen: string | null;
  /** A component used directly, as JSON (an example on a Components page), in place of `tangram`. */
  declare component: string | null;
  /** Its entities' made-up states, as JSON: `{ "light.kitchen": { state, attributes } }`. */
  declare states: string | null;
  /** A theme to draw it in, whatever the reader picked: its values, and those of one mode. */
  declare look: Look | null;
  /** A look by name, and add-ons with spaces between them, whatever the reader picked. */
  declare theme: string | null;
  declare addOn: string | null;
  /** Light or dark, whatever the page is in. */
  declare mode: "light" | "dark" | null;
  /** The theme picked for the site's examples, in its top bar (ThemeSelect.astro). */
  declare picked: string | undefined;
  /** The add-ons picked beside it, with spaces between them. */
  declare addOns: string | undefined;
  declare themes: Themes | undefined;
  declare dark: boolean;
  /** Drawn live; otherwise the picture inside is shown. */
  declare live: boolean;
  declare shown: Shown | undefined;
  /** The variant as Home Assistant drew it, when it cannot be drawn here. */
  declare drawn: string | undefined;
  /** Known to be drawn live or not; until then the picture keeps its place unseen. */
  declare settled: boolean;
  /** What the last press would have done. */
  declare told: string;
  private hass?: Hass;
  private all?: Tangrams;
  /** The variant's configuration, resolved: what the line on how to use it is worked out from. */
  private config?: unknown;
  /** As it was before any press: what "Start again" goes back to. */
  private first?: Shown;
  private times = 0;
  private readonly watch = new MutationObserver(() => this.readTheme());

  constructor() {
    super();
    this.variant = null;
    this.held = null;
    this.frozen = null;
    this.component = null;
    this.states = null;
    this.look = null;
    this.theme = null;
    this.addOn = null;
    this.mode = null;
    this.dark = false;
    this.live = false;
    this.settled = false;
    this.told = "";
  }

  static override styles = [
    unsafeCSS(`.frame{${declarations(ha.light)}}`),
    unsafeCSS(`:host([dark]) .frame{${declarations({ ...DARK, ...DARK_DEFAULTS })}}`),
    css`
      :host {
        display: block;
        margin-block: 8px 16px;
      }
      .frame {
        box-sizing: border-box;
        width: var(--frame-width, 404px);
        max-width: 100%;
        padding: var(--frame-padding, 16px);
        border: var(--frame-border, 1px dashed var(--divider-color));
        border-radius: 12px;
        /* A page can put a picture behind a see-through look. */
        background: var(--behind, var(--primary-background-color));
        color: var(--primary-text-color);
        font-family: var(--ha-font-family-body, Roboto, Noto, sans-serif);
        -webkit-font-smoothing: antialiased;
      }
      .frame:focus {
        outline: none;
      }
      .how,
      .said,
      .switches {
        box-sizing: border-box;
        width: 404px;
        max-width: 100%;
        margin: 6px 0 0;
        font-size: 0.85em;
      }
      .waiting {
        visibility: hidden;
      }
      :host([bare]) {
        margin-block: 0;
      }
      :host([bare]) .how,
      :host([bare]) .switches,
      :host([bare]) .said {
        display: none;
      }
      .how:empty {
        display: none;
      }
      /* One line, always there: what a press did must not move what is below. */
      .said {
        display: flex;
        gap: 12px;
      }
      .said button {
        flex: none;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        line-height: 1.5em;
        text-decoration: underline;
        cursor: pointer;
      }
      .said button[hidden] {
        display: block;
        visibility: hidden;
      }
      .switches {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .switches button {
        padding: 4px 12px;
        border: 1px solid color-mix(in srgb, currentColor 35%, transparent);
        border-radius: 16px;
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
      }
      .switches button::before {
        content: "";
        display: inline-block;
        width: 0.6em;
        height: 0.6em;
        margin-inline-end: 0.5em;
        border: 1px solid currentColor;
        border-radius: 50%;
      }
      .switches button[aria-checked="true"] {
        background: color-mix(in srgb, currentColor 14%, transparent);
      }
      .switches button[aria-checked="true"]::before {
        background: currentColor;
      }
      .told {
        flex: 1;
        min-width: 0;
        margin: 0;
        height: 1.5em;
        line-height: 1.5em;
        opacity: 0.8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `,
  ];

  override connectedCallback(): void {
    super.connectedCallback();
    this.readTheme();
    this.watch.observe(document.documentElement, {
      attributeFilter: ["data-theme", "data-tangram-theme", "data-tangram-add-ons"],
    });
    void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.watch.disconnect();
  }

  private readTheme(): void {
    const { theme, tangramTheme, tangramAddOns } = document.documentElement.dataset;
    this.dark = (this.mode ?? theme) === "dark";
    this.picked = tangramTheme;
    this.addOns = tangramAddOns;
  }

  private async load(mocks?: Shown["mocks"]): Promise<void> {
    try {
      const [gathered, themes] = await Promise.all([
        tangramsFrom(this.tangrams),
        themesFrom(this.tangrams.replace(/[^/]*$/, "themes.json")),
      ]);
      const all = withExample(gathered, this.component, this.states);
      this.themes = themes;
      const shown = this.component
        ? shownFor(all, EXAMPLE, "Example", states)
        : shownFor(all, this.tangram, this.variant, states);
      if (!shown) return;
      const resolved = resolveInstance(shown.instance, all);
      if (!resolved.ok || needsHomeAssistant(resolved.config)) {
        if (this.frozen) {
          const response = await fetch(this.frozen);
          if (response.ok) this.drawn = await response.text();
        }
        return;
      }
      this.all = all;
      this.config = resolved.config;
      this.hass = hassWith(all, themes);
      this.first = shown;
      this.shown = mocks ? { ...shown, mocks } : shown;
      this.told = "";
      this.live = true;
    } catch {
      // The picture stays.
    } finally {
      this.settled = true;
    }
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("mode")) this.readTheme();
    if (!this.isConnected || !this.all) return;
    // Another card for the same entities keeps what was pressed.
    if (changed.has("component")) void this.load(this.shown?.mocks);
    else if (changed.has("tangram") || changed.has("variant")) void this.load();
  }

  private played = (event: CustomEvent<MockAction>): void => this.play(event.detail);

  /** Everything as it was before the first press. */
  private again = (): void => {
    this.shown = this.first;
    this.times++;
    this.told = "Started again";
    // The button goes; the example takes its focus.
    this.renderRoot.querySelector<HTMLElement>(".frame")?.focus({ preventScroll: true });
  };

  /** A switch for each entity that a press can make disappear from the example. */
  private switches(shown: Shown) {
    const entities = comeAndGo(this.config, mockedHome(this.hass!, shown.mocks));
    if (!entities.length) return nothing;
    return html`<div class="switches" role="group" aria-label="Entities in this example">
      ${entities.map(
        (entity) =>
          html`<button
            role="switch"
            aria-checked=${["on", "open", "unlocked"].includes(entity.state) ? "true" : "false"}
            @click=${() =>
              this.renderRoot
                .querySelector<StudioPreview>("tgs-studio-preview")
                ?.play(played(entity.entity_id, entity, "homeassistant", "toggle"))}
          >
            ${entity.attributes.friendly_name ?? nameOf(entity.entity_id)}
          </button>`,
      )}
    </div>`;
  }

  private play(action: MockAction): void {
    // A card that goes leaves its room, or the switches and the page would move under the pointer.
    const frame = this.renderRoot.querySelector<HTMLElement>(".frame");
    if (frame) frame.style.minHeight = `${frame.offsetHeight}px`;
    const shown = this.shown
      ? mockedHome(this.hass!, this.shown.mocks).states[action.entity]
      : undefined;
    // The card's own entity by the card's name, as the page shows it.
    // Home Assistant's own card inside an ha_card, such as the cloned tile, by its own name.
    const outer = this.config as { card?: unknown } | undefined;
    const card = (outer?.card && typeof outer.card === "object" ? outer.card : outer) as
      { entity?: unknown; name?: unknown } | undefined;
    const name = String(
      card?.entity === action.entity && typeof card.name === "string"
        ? card.name
        : (shown?.attributes.friendly_name ?? nameOf(action.entity)),
    );
    // As the Studio lists it: a call by its name, or what would have happened.
    const what = action.text.startsWith("would ") ? action.text : `called ${action.text}`;
    if (!action.step)
      this.told = `${name}: ${what}${action.after ? "" : ", which changes nothing here"}`;
    if (action.after && this.shown)
      this.shown = {
        ...this.shown,
        mocks: {
          ...this.shown.mocks,
          [action.entity]: after(this.shown.mocks[action.entity], action.after),
        },
      };
  }

  /** How to use it as it is now (its `when` rules follow the states); or, held, that it cannot be. */
  private guide(shown: Shown): string {
    const now = mockedHome(this.hass!, shown.mocks).states;
    if (this.held) {
      const entity = now[this.held];
      const named = (this.config as { name?: unknown } | undefined)?.name;
      const name = String(
        typeof named === "string" ? named : (entity?.attributes.friendly_name ?? this.held),
      );
      const state = entity ? formatState(entity) : "";
      return `${name} is ${state}. Shown as it is: pressing does nothing here.`;
    }
    return howTo(this.config, now);
  }

  protected override updated(): void {
    // Home Assistant's elements, renamed so that nothing takes them over, with their shadow roots.
    const frozen = this.renderRoot.querySelector<HTMLElement>(".frozen");
    if (frozen && this.drawn !== undefined && frozen.dataset.drawn !== "yes") {
      frozen.setHTMLUnsafe(this.drawn);
      frozen.dataset.drawn = "yes";
    }
  }

  /** The theme's variables, set on what is drawn as the Studio sets them on its preview. */
  private lookStyle(): string {
    if (this.look) return declarations(themeVariables({ theme: "", ...this.look }, this.dark));
    const all = { themes: this.themes ?? {} } as unknown as Parameters<typeof readTheme>[0];
    // The look, then each add-on over it.
    const vars: Record<string, string> = {};
    for (const id of [this.theme ?? this.picked, ...(this.addOn ?? this.addOns ?? "").split(" ")]) {
      const theme = id ? readTheme(all, id).theme : undefined;
      if (theme) Object.assign(vars, themeVariables(theme, this.dark));
    }
    return declarations(vars);
  }

  override render() {
    const { shown } = this;
    if (!shown && this.drawn !== undefined)
      return html`<div class="frame" style=${this.lookStyle()} inert>
          <div class="frozen"></div>
        </div>
        <p class="how">
          Drawn by Home Assistant: this one needs Home Assistant itself (a template, or one of its
          cards or card features), so it takes no presses here.
        </p>`;
    return html`${
      shown
        ? html`<div
              class="frame"
              tabindex="-1"
              style=${this.lookStyle()}
              ?inert=${this.held !== null}
            >
              ${keyed(
                this.times,
                html`<tgs-studio-preview
                  .hass=${this.hass}
                  .tangrams=${this.all}
                  .instance=${shown.instance}
                  .mocks=${shown.mocks}
                  quiet
                  ?hiding=${this.hiding}
                  @mock-action=${this.played}
                ></tgs-studio-preview>`,
              )}
            </div>
            ${this.held === null ? this.switches(shown) : nothing}
            <p class="how">${this.guide(shown)}</p>
            ${
              this.held === null
                ? html`<div class="said">
                    <p class="told" aria-live="polite" title=${this.told}>${this.told}</p>
                    <button ?hidden=${shown === this.first} @click=${this.again}>
                      Start again
                    </button>
                  </div>`
                : nothing
            }`
        : html`<slot class=${this.settled ? "" : "waiting"}></slot>`
    }`;
  }
}

if (!customElements.get("tangram-live")) customElements.define("tangram-live", TangramLive);
