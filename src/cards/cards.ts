import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { adoptThemes, Look, shared } from "../components/base";
import { Dynamics, expectWidth } from "../components/dynamic";
import "../components/frame";
import { clean as withoutEmpty } from "../editor/lines";
import { likely } from "../ha/likely";
import type { Hass } from "../ha/types";
import { logProblems } from "../ha/log";
import { inPicker } from "../ha/adapters/app-root";
import { isNode, type Node } from "../schema/check";
import { isLive } from "../schema/found";
import { oursOnly } from "../schema/conditions";
import { type ComponentConfig } from "../schema/components";
import { same } from "../schema/same";
import { definitionSchema } from "../schema/tangram";
import { registry, type Snapshot } from "../tangram/registry-client";
import { offerTangrams, suggestion } from "./picker";
import { BUTTON_STUB, stub } from "./stubs";
import { resolveComponent, resolveInstance, type Resolved } from "../tangram/resolve";

/** The editors are loaded when a card is first edited, not on every page. */
async function editor(tag: string): Promise<HTMLElement> {
  await import("../editor/editors");
  return document.createElement(tag);
}

/**
 * Cards drawn for the first time take turns, with a paint between turns: a view of a hundred cards
 * shows its first ones at once and the rest follow, instead of nothing until all are drawn
 * (finding 55). The cards of a turn draw together, so styles and layout are worked out once for
 * the turn rather than for each card; each turn lays the view out again, so there are few.
 */
const turns: { card: HTMLElement; draw: () => void }[] = [];
let drawing = false;

/**
 * About a phone's screenful draws at once, in the frame the view is made in: waiting a turn, the
 * first paint of a new view had no cards in it at all, where Bubble Card's has its first ones.
 */
const AT_ONCE = 8;
let atOnce = AT_ONCE;

/** The cards of a later turn: more would keep a press waiting, fewer would lay the view out more often. */
const A_TURN = 48;

function takeTurn(card: HTMLElement, draw: () => void): void {
  if (!drawing && atOnce > 0) {
    if (atOnce === AT_ONCE) requestAnimationFrame(() => (atOnce = AT_ONCE));
    atOnce--;
    draw();
    return;
  }
  turns.push({ card, draw });
  if (!drawing) void drawInTurn();
}

async function drawInTurn(): Promise<void> {
  drawing = true;
  try {
    while (turns.length) {
      const turn = turns.splice(0, A_TURN);
      // Read together while the page is laid out: a card that goes by its width is then drawn once.
      for (const { card } of turn) expectWidth(card, card.offsetWidth);
      for (const { draw } of turn) draw();
      // Their parts draw in microtasks, all done before the next task.
      await nextTask();
      await nextFrame();
    }
  } finally {
    drawing = false;
  }
}

const nextTask = (): Promise<void> =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });

/** After the next paint; in a hidden tab, which draws no frames, the next task. */
const nextFrame = (): Promise<void> =>
  document.visibilityState === "hidden"
    ? nextTask()
    : new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));

// Keys Home Assistant itself puts on any card; they are not part of ours.
const HA_KEYS = ["grid_options", "layout_options", "view_layout", "visibility", "card_mod"];
type CardConfig = Record<string, unknown>;

abstract class TangramCardBase extends LitElement {
  static override properties = {
    hass: { attribute: false },
    resolved: { state: true },
    drawn: { state: true },
    // An empty list again is no news.
    errors: { state: true, hasChanged: (now: unknown, before: unknown) => !same(now, before) },
    preview: { attribute: false },
  };
  declare hass: Hass;
  /** The last configuration that resolved; kept on screen when a later one doesn't. */
  declare resolved: ComponentConfig | undefined;
  /** Its turn to draw came (see takeTurn). */
  declare drawn: boolean;
  private waiting = false;
  declare errors: string[];
  /** What it is not given yet and shows an example of. */
  protected lacks: string[] = [];
  /** Set by Home Assistant while the dashboard is being edited. */
  declare preview: boolean | undefined;

  /** Asks Home Assistant to keep a hidden card on the page, so it can show itself again. */
  readonly connectedWhileHidden = true;

  private config?: CardConfig;
  /** Whether it is a preview in the card picker. */
  private picking = false;
  /** Drawn even while something hides it: the picker would show an empty place. */
  protected get editing(): boolean {
    return this.preview === true || this.picking;
  }
  private snapshot?: Snapshot;
  /** A card visibility that Home Assistant cannot check: see `oursOnly`. */
  private visibilityErrors: string[] = [];
  private unsubscribe: (() => void) | undefined;

  constructor() {
    super();
    this.errors = [];
    this.drawn = false;
  }

  static override styles = [
    shared,
    css`
      :host {
        display: block;
        height: 100%;
      }
      /* The card picker stretches a preview to the tallest beside it: shown as tall as it is. */
      :host([picking]) {
        height: auto;
      }
      tgs-frame {
        height: 100%;
      }
      .stale {
        display: flex;
        flex-direction: column;
        height: 100%;
      }
      .stale > tgs-frame {
        flex: 1;
      }
      details {
        padding: 8px 12px;
        border-radius: var(--ha-card-border-radius, 12px);
        font-size: 12px;
        background: color-mix(in srgb, var(--error-color) 15%, transparent);
      }
      .example {
        margin: 4px 0 0;
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      summary {
        color: var(--tgs-error-text);
        font-weight: 600;
        cursor: pointer;
      }
      ul {
        margin: 6px 0 0;
        padding-left: 18px;
        overflow-wrap: anywhere;
      }
      .loading {
        min-height: 56px;
      }
      .unset {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        height: 100%;
        min-height: 56px;
        box-sizing: border-box;
        padding: 8px 12px;
        color: var(--secondary-text-color);
      }
    `,
  ];

  protected abstract resolve(config: CardConfig, snapshot: Snapshot): Resolved;

  /** What the section around the card sets for every card in it: its look, and when it is hidden. */
  protected around: Node | undefined;
  private readonly dynamics = new Dynamics(this);
  private readonly look = new Look();
  /** What `around` was when it was last put on. */
  private dressed: Node | undefined;
  /** Whether the section hides it now. */
  private away = false;

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    adoptThemes(root);
    return root;
  }

  /** The section's look goes on the card's own element, so the card's `theme` and `style` win. */
  private dress(): void {
    if (!this.hass || !this.resolved || !(this.around ?? this.dressed)) return;
    this.dressed = this.around;
    const { config, hidden, problems } = this.dynamics.compute(this.hass, this.around ?? {});
    const problem = this.look.apply(this, this.hass, config);
    logProblems(problem ? [...problems, `theme: ${problem}`] : problems);
    this.away = hidden;
  }

  setConfig(config: CardConfig): void {
    const kinds = oursOnly(config.visibility);
    this.visibilityErrors = kinds.length
      ? [
          `visibility: Home Assistant checks a card's own visibility, and does not know ${kinds
            .map((kind) => `"${kind}"`)
            .join(", ")}; put it on a part inside the tangram, or use a state condition`,
        ]
      : [];
    this.config = Object.fromEntries(
      Object.entries(config).filter(([key]) => !HA_KEYS.includes(key)),
    );
    this.update_();
  }

  getCardSize(): number {
    const { resolved } = this;
    if (resolved?.type === "list") return 1 + resolved.rows.length;
    if (resolved?.type === "section") return resolved.cards.length;
    if (resolved?.type === "group") return 1 + resolved.cards.length;
    return resolved?.type === "button" && resolved.bottom?.length ? 2 : 1;
  }

  // `rows: auto` lets the height follow the content, so an error message is never clipped.
  getGridOptions(): Record<string, unknown> {
    const { resolved } = this;
    if (resolved?.type === "section") return { columns: "full", rows: "auto" };
    const own =
      resolved && "grid_options" in resolved ? (resolved.grid_options as CardConfig) : undefined;
    // The whole width of the section unless it says otherwise, as Home Assistant's own cards.
    return { columns: 12, min_columns: 3, rows: "auto", ...own };
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.picking = inPicker(this);
    this.toggleAttribute("picking", this.picking);
    this.requestUpdate();
  }

  override updated(changed: PropertyValues): void {
    // Being edited, it may be shown with an example of what it lacks; on the dashboard it is not.
    if (changed.has("preview") && (this.errors.length || this.lacks.length)) this.update_();
  }

  /** Before it is drawn: a registry already here is then in its first drawing, not in a second. */
  private listen(): void {
    if (!this.hass || !this.isConnected || this.unsubscribe) return;
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => {
      this.snapshot = snapshot;
      this.update_();
    });
  }

  protected update_(): void {
    if (!this.config || !this.snapshot) return;
    const resolved = this.resolve(this.config, this.snapshot);
    const { visibilityErrors } = this;
    const result: Resolved = !visibilityErrors.length
      ? resolved
      : { ok: false, errors: [...visibilityErrors, ...(resolved.ok ? [] : resolved.errors)] };
    const before = JSON.stringify(this.getGridOptions());
    if (result.ok) this.resolved = result.config;
    if (result.ok && !this.drawn && !this.waiting) {
      this.waiting = true;
      takeTurn(this, () => {
        this.drawn = true;
      });
    }
    // The grid asked for the size before the tangram was known.
    if (JSON.stringify(this.getGridOptions()) !== before) {
      this.dispatchEvent(new CustomEvent("card-updated", { bubbles: true, composed: true }));
    }
    this.errors = result.ok ? [] : result.errors;
    logProblems(this.errors);
  }

  override render() {
    if (!this.hass || !this.config) return nothing;
    const { resolved, errors } = this;
    return html`<div
      class=${errors.length || this.lacks.length ? "stale" : "fine"}
      style="height: 100%"
    >
      ${
        resolved && this.drawn
          ? html`<tgs-frame
              .hass=${this.hass}
              .config=${resolved}
              .editing=${this.editing}
              @tgs-hidden=${this.hiddenChanged}
            ></tgs-frame>`
          : errors.length
            ? nothing
            : html`<div class="loading"></div>`
      }
      ${
        this.lacks.length && !this.picking
          ? html`<p class="example">An example, until you choose: ${this.lacks.join(", ")}</p>`
          : nothing
      }
      ${
        errors.length
          ? // The messages are English, so they read left to right in any language.
            html`<details role="alert" dir="ltr" ?open=${!resolved}>
              <summary>
                ${resolved ? "Not updated: showing the last valid version" : "Tangram error"}
              </summary>
              <ul>
                ${errors.map((error) => html`<li>${error}</li>`)}
              </ul>
            </details>`
          : nothing
      }
    </div>`;
  }

  /** Home Assistant then takes the place in the grid away too. */
  private readonly hiddenChanged = (event: Event): void => {
    const frame = event.target as HTMLElement;
    if (frame.localName !== "tgs-frame") return;
    this.place(frame.hidden === true || (this.away && !this.editing));
  };

  /** A pop-up or a nav bar takes no place in the grid, except while the dashboard is edited. */
  private place(hidden: boolean): void {
    const apart = this.resolved?.type === "popup" || this.resolved?.type === "nav_bar";
    const away = hidden || (apart && !this.editing);
    if (away === this.hidden) return;
    this.hidden = away;
    this.dispatchEvent(
      new CustomEvent("card-visibility-changed", {
        bubbles: true,
        composed: true,
        detail: { value: !this.hidden },
      }),
    );
  }

  protected override willUpdate(changed: PropertyValues): void {
    super.willUpdate(changed);
    if (changed.has("hass") && this.hass) registry.speak(this.hass);
    this.listen();
    const { away } = this;
    this.dress();
    if (changed.has("resolved") || changed.has("preview") || away !== this.away) {
      const frame = this.renderRoot?.querySelector?.("tgs-frame") as HTMLElement | null;
      this.place(frame?.hidden === true || (this.away && !this.editing));
    }
  }
}

/** `custom:tangram-card`: an instance of a tangram (a blueprint for components). */
class TangramCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-card-editor");
  }

  /** The picker's Tangram entry: none yet, so its editor asks which. */
  static getStubConfig(): CardConfig {
    return { tangram: "" };
  }

  /** Not told which tangram it is: a place that says so, and no error. */
  private unset = false;

  override setConfig(config: CardConfig): void {
    if (config.tangram && typeof config.tangram !== "string")
      throw new Error("Set tangram to a tangram's id");
    this.unset = !config.tangram;
    super.setConfig(config);
    this.requestUpdate();
  }

  protected override update_(): void {
    if (!this.unset) super.update_();
  }

  override render() {
    if (!this.unset) return super.render();
    return html`<ha-card class="unset">
      <ha-icon icon="mdi:puzzle-outline"></ha-icon>Choose a tangram
    </ha-card>`;
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    this.lacks = [];
    const resolved = resolveInstance(config, tangrams);
    return resolved.ok || !this.editing ? resolved : (this.example(config, tangrams) ?? resolved);
  }

  /** While it is picked or edited, one not given what it needs yet is shown with an example of it. */
  private example(config: CardConfig, tangrams: Snapshot["tangrams"]): Resolved | undefined {
    const parsed = definitionSchema.safeParse(tangrams[String(config.tangram)]?.definition);
    if (!parsed.success || !this.hass) return undefined;
    if (!helpers) {
      void import("../studio/draft").then((loaded) => {
        helpers = loaded;
        this.update_();
      });
      return undefined;
    }
    const lacks = helpers.lacking(parsed.data, config);
    if (!lacks.length) return undefined;
    const given = isNode(config.params) ? config.params : {};
    const { params } = helpers.sampleInstance(
      parsed.data,
      String(config.tangram),
      given,
      likely(this.hass.states),
    );
    const shown = resolveInstance(
      { ...config, params: { ...given, ...(params as Node) } },
      tangrams,
    );
    if (shown.ok) this.lacks = lacks;
    return shown.ok ? shown : undefined;
  }
}
let helpers: typeof import("../studio/draft") | undefined;

/** `custom:tangram-button`: the button component used directly, without a tangram. */
class TangramButtonCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-button-editor");
  }

  static getStubConfig(hass: Hass): CardConfig {
    const entity = likely(hass.states).find((id) => id.startsWith("light."));
    return entity ? { entity } : structuredClone(BUTTON_STUB);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "button" }, tangrams);
  }
}

/** Options that the editor left empty mean the same as options that aren't there. */
function tidy(config: CardConfig): CardConfig {
  const clean = withoutEmpty(config);
  for (const key of ["style", "slider", "menu", "stepper", "commands"]) {
    if (isNode(clean[key])) clean[key] = withoutEmpty(clean[key]);
  }
  return clean;
}

/** `custom:tangram-list`: rows of readouts used directly. */
class TangramListCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-list-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("list");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.rows)) throw new Error("Set rows to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "list" }, tangrams);
  }
}

/** `custom:tangram-badges`: a row of badges used directly. */
class TangramBadgesCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-badges-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("badges");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.badges)) throw new Error("Set badges to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "badges" }, tangrams);
  }
}

/** `custom:tangram-badge`: a badge used directly, or an instance of a tangram that renders one. */
class TangramBadgeCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-badge-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("badge");
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    const result = own(config, "tangram")
      ? resolveInstance(config, tangrams)
      : resolveComponent({ ...tidy(config), type: "badge" }, tangrams);
    return result.ok && result.config.type !== "badge"
      ? { ok: false, errors: [`a badge cannot show a ${result.config.type}`] }
      : result;
  }
}

/** `custom:tangram-popup`: cards that open over the dashboard, used directly. */
class TangramPopupCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-popup-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("popup");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.cards)) throw new Error("Set cards to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "popup" }, tangrams);
  }
}

/** `custom:tangram-picture`: a picture with parts over it, used directly. */
class TangramPictureCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-picture-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("picture");
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "picture" }, tangrams);
  }
}

/** `custom:tangram-group`: cards under a title, used directly. */
class TangramGroupCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-group-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("group");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.cards)) throw new Error("Set cards to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "group" }, tangrams);
  }
}

/** `custom:tangram-tabs`: cards split into tabs, used directly. */
class TangramTabsCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-tabs-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("tabs");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.tabs)) throw new Error("Set tabs to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "tabs" }, tangrams);
  }
}

/** `custom:tangram-stack`: parts in one card, used directly. */
class TangramStackCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-stack-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("stack");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.parts)) throw new Error("Set parts to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "stack" }, tangrams);
  }
}

/** `custom:tangram-canvas`: parts one over another, each in a place of its own, used directly. */
class TangramCanvasCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-canvas-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("canvas");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.elements)) throw new Error("Set elements to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "canvas" }, tangrams);
  }
}

/** `custom:tangram-heading`: a heading over cards, used directly. */
class TangramHeadingCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-heading-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("heading");
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "heading" }, tangrams);
  }
}

/** `custom:tangram-nav-bar`: a bar of badges fixed to the bottom of the view, used directly. */
class TangramNavBarCard extends TangramCardBase {
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-nav-bar-editor");
  }

  static getStubConfig(): CardConfig {
    return stub("nav_bar");
  }

  override setConfig(config: CardConfig): void {
    if (!Array.isArray(config.badges)) throw new Error("Set badges to a list");
    super.setConfig(config);
  }

  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    return resolveComponent({ ...tidy(config), type: "nav_bar" }, tangrams);
  }
}

/** One card of a section tangram; what the section strategy puts on the dashboard. */
class TangramSectionCard extends TangramCardBase {
  protected resolve(config: CardConfig, { tangrams }: Snapshot): Resolved {
    // Without its type, as the section strategy resolved it: the same result, already known.
    const { index, ...instance } = config;
    delete instance.type;
    const result = resolveInstance(instance, tangrams);
    if (!result.ok || result.config.type !== "section") return result;
    const { cards, ...section } = result.config;
    const at = cards[Number(index)];
    // What repeats over a filter is one place in the section, with its cards on columns of its own.
    const card = isLive(at) ? ({ type: "group", cards: [at] } as unknown as typeof at) : at;
    this.around = aroundOf(section);
    const visibility = [...(section.visibility ?? []), ...(card?.visibility ?? [])];
    return card
      ? { ok: true, config: { ...card, ...(visibility.length && { visibility }) } }
      : { ok: false, errors: ["the section no longer has this card: reload the page"] };
  }
}

/** The options of a section that reach each of its cards, besides `visibility`. */
const AROUND = ["theme", "style", "hidden", "when"];
function aroundOf(section: object): Node | undefined {
  const given = Object.entries(section).filter(([key]) => AROUND.includes(key));
  return given.length ? { type: "section", ...Object.fromEntries(given) } : undefined;
}

const keyOf = ({ tangram, params, slots }: CardConfig): string =>
  JSON.stringify([tangram, params, slots]);

const own = (object: object, key: string): boolean => Object.hasOwn(object, key);

/**
 * `strategy: { type: custom:tangram, tangram: living_room }` on a section. The cards stay bound to
 * the tangram, and Home Assistant makes the section again when the tangrams change.
 */
class TangramSectionStrategy extends HTMLElement {
  /** The tangrams each section was last made from. */
  private static readonly made = new Map<string, Snapshot>();

  /** The section's own dialog asks for this: which tangram, and what this section gives it. */
  static getConfigElement(): Promise<HTMLElement> {
    return editor("tangram-card-editor");
  }

  /** The Tangram entry of Create section → Automatic section: none yet, so its editor asks which. */
  static getStubConfig(): CardConfig {
    return { type: "custom:tangram", tangram: "" };
  }

  static shouldRegenerate(config: CardConfig): boolean {
    const { current } = registry;
    return current !== undefined && this.made.get(keyOf(config)) !== current;
  }

  static async generate(config: CardConfig, hass: Hass): Promise<CardConfig> {
    const snapshot = await registry.ready(hass);
    this.made.set(keyOf(config), snapshot);
    const instance: CardConfig = { ...config };
    delete instance.type;
    const result = resolveInstance(instance, snapshot.tangrams);
    const section = result.ok && result.config.type === "section" ? result.config : undefined;
    // An error, or a single card, shows through the ordinary card.
    if (!section) {
      return { type: "grid", cards: [{ type: "custom:tangram-card", ...instance }] };
    }
    return {
      type: "grid",
      cards: section.cards.map((card, index) =>
        card.type === "ha_card" &&
        !card.visibility &&
        !card.when &&
        !section.visibility &&
        !aroundOf(section)
          ? { ...card.card, ...(card.grid_options && { grid_options: card.grid_options }) }
          : {
              type: "custom:tangram-section-card",
              ...instance,
              index,
              ...("grid_options" in card &&
                card.grid_options && { grid_options: card.grid_options }),
            },
      ),
    };
  }
}
define("ll-strategy-section-tangram", TangramSectionStrategy);

define("tangram-card", TangramCard);
define("tangram-button", TangramButtonCard);
define("tangram-list", TangramListCard);
define("tangram-badge", TangramBadgeCard);
define("tangram-badges", TangramBadgesCard);
define("tangram-group", TangramGroupCard);
define("tangram-stack", TangramStackCard);
define("tangram-canvas", TangramCanvasCard);
define("tangram-tabs", TangramTabsCard);
define("tangram-heading", TangramHeadingCard);
define("tangram-picture", TangramPictureCard);
define("tangram-popup", TangramPopupCard);
define("tangram-nav-bar", TangramNavBarCard);
define("tangram-section-card", TangramSectionCard);

declare global {
  interface Window {
    customCards?: Record<string, unknown>[];
    customBadges?: Record<string, unknown>[];
    customStrategies?: Record<string, unknown>[];
  }
}
// Offered under Create section → Automatic section in Home Assistant's dashboard editor.
window.customStrategies ??= [];
window.customStrategies.push({
  type: "tangram",
  strategyType: "section",
  name: "Tangram",
  description: "Every section of Tangram Studio: rooms, devices, and your own.",
});
window.customCards ??= [];
// One entry for all there is. Home Assistant's search reads the description, so it says what for.
window.customCards.push({
  type: "tangram-card",
  name: "Tangram",
  description:
    "Every card of Tangram Studio: lights, climate, covers, media, rooms, people, vacuums, sensors, buttons, lists, tabs, and your own.",
  preview: true,
  getEntitySuggestion: (_hass: Hass, entity: string) => suggestion(entity),
});
offerTangrams();
window.customBadges ??= [];
window.customBadges.push({
  type: "tangram-badge",
  name: "Tangram badge",
  description: "A badge whose content, icon and colour can follow anything.",
});
