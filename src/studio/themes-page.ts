import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import { same } from "../schema/same";
import type { Snapshot } from "../tangram/registry-client";
import {
  THEME_GROUPS,
  asThemeNames,
  globalThemes,
  isAddOn,
  readTheme,
  styleKey,
  themeIds,
  themeLabel,
  themeLayer,
  themeSchema,
  themeVariables,
  variablesOf,
  type Theme,
  type ThemeEntry,
} from "../tangram/themes";
import { THEME_DEFAULTS } from "../tangram/theme-defaults";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { labelFor } from "../editor/forms";
import { notify } from "../ha/adapters/app-root";
import { deleteTheme, messageOf, saveTheme, setGlobalTheme } from "./backend";
import { copyName, slug, unique } from "./draft";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import type { Tangrams } from "../tangram/resolve";
import "./preview";
import {
  type Column,
  COLUMNS,
  changes,
  joined,
  namesSet,
  takenApart,
  valueAt,
  valueProblem,
  valueProblems,
  withValueOver,
} from "./theme-draft";
import { baseVariables, lookVariables, pageVariables, themesOf } from "./themes";
import { after, type MockAction, type Mocks } from "./mock";
import { ask } from "./dialog";
import { askTheme, type Answer } from "./theme-dialog";
import "./css-value";
import { docsLink, iconButton, moreMenu, note, toggle, ui, type MenuItem } from "./ui";
import { recall, remember } from "./remembered";

type Listed = "none" | "all" | "set";
/** Which settings of a theme are listed. */
const LISTINGS: readonly { value: Listed; label: string }[] = [
  { value: "none", label: "Collapse all" },
  { value: "all", label: "Expand all" },
  { value: "set", label: "Only what is set" },
];
const LISTED = "tangram-studio:theme-settings";

/** A variable's name in words, as the Appearance tab's Style has it. */
const labelOf = (name: string): string =>
  labelFor(styleKey(name)).replace(/^Sub (?=[a-z])/, "Sub-button ");

/** What a line for one mode says after its value. */
const modeOf = (column: Column): string => COLUMNS.find((one) => one.column === column)!.label;

/** Where a theme was made. The shipped ones need no mark: they are the ones without. */
const ORIGIN: Partial<Record<ThemeEntry["origin"], { icon: string; says: string }>> = {
  file: { icon: "mdi:file-outline", says: "From a file" },
  studio: { icon: "mdi:account-outline", says: "Made by you" },
};

/** What is kept while the page is away: a reload, or a look at another page of the Studio. */
const KEPT = "tangram-studio-theme-draft";
interface Base {
  /** The saved revision the draft was started from; none for a new theme. */
  revision?: string | undefined;
  /** The theme as it was then: a draft that differs from it holds changes not saved. */
  theme: Theme;
}

/** The themes of this library's: listed, chosen for everything, and made or changed here (S19). */
class ThemesPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    chosen: { state: true },
    draft: { state: true },
    dark: { state: true },
    states: { state: true },
    over: { state: true },
    onTop: { state: true },
    problem: { state: true },
    busy: { state: true },
    search: { state: true },
    listed: { state: true },
    cards: { state: true },
    apart: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  /** The theme open in the editor. */
  declare chosen: string | undefined;
  /** The theme being changed, unsaved: the open one, or a new one. None while it is only looked at. */
  declare draft: Theme | undefined;
  /** The previews' mode; undefined follows the page. */
  declare dark: boolean | undefined;
  /** The previews' made-up states, as presses have changed them. */
  declare states: Mocks;
  /** The look selected: an add-on is shown on top of it. */
  declare over: string | undefined;
  /** The add-ons selected, any number of them, apart from the look: the preview has them all. */
  declare onTop: string[];
  declare problem: string | undefined;
  declare busy: boolean;
  /** What the settings listed are narrowed to. */
  declare search: string;
  /** Which settings the groups list: remembered, and the same when looking and when editing. */
  declare listed: Listed;
  /** The groups that list other ones than the rest. */
  declare cards: Readonly<Record<string, Listed>>;
  /** The variables shown with fields for light and dark of their own, beside those that have some. */
  declare apart: Readonly<Record<string, readonly Column[]>>;
  /** What the draft was started from. A save goes against it, never against a newer one. */
  private base: Base | undefined;
  /** Whether what was kept has been looked for, and whether it was there. */
  private looked = false;
  private restored = false;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 1400px;
        margin: 0 auto;
      }
      .list {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
        gap: 12px;
        margin-top: 12px;
      }
      .theme {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px 16px;
        border-radius: 12px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
      }
      .theme {
        position: relative;
      }
      /* Shown: an outline outside the border, so nothing inside moves. */
      .theme.open {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      /* The name's button covers the tile, so a press anywhere on it shows the theme. */
      .theme > button.name::after {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: inherit;
      }
      .theme > button.name:focus-visible {
        outline: none;
      }
      .theme:has(> button.name:focus-visible) {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      /* Beside the name, over the press area; the name leaves it room. */
      .theme > .menu {
        position: absolute;
        top: 0;
        inset-inline-end: 4px;
        z-index: 1;
      }
      .theme:has(> .menu) > button.name {
        padding-inline-end: 32px;
      }
      /* Above the press area, so its button works; the rest of the row passes presses through. */
      .theme .bar {
        position: relative;
        pointer-events: none;
      }
      .theme .bar ha-button {
        pointer-events: auto;
      }
      .theme > .bar {
        margin-top: auto;
      }
      .theme > .sample ~ .bar {
        margin-top: 0;
      }
      .theme .in-use {
        display: inline-flex;
        gap: 8px;
        align-items: center;
        height: 40px;
        padding: 0 12px;
        color: var(--primary-color);
        font-weight: 500;
      }
      .theme .bar ha-button {
        max-width: 100%;
      }
      .theme .bar ha-button::part(label) {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .theme .applied {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        height: 40px;
        pointer-events: auto;
        cursor: pointer;
      }
      .theme > button.name {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
      }
      /* Over the press area, so that it says what it is; a press on it is one on the tile. */
      .theme > button.name ha-icon {
        position: relative;
        z-index: 1;
        color: var(--secondary-text-color);
        --mdc-icon-size: 16px;
        height: 16px;
      }
      /* Values and preview scroll apart, each the window's height, so what a value styles stays
         in view however far down the list it is. */
      .editor {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
        grid-template-rows: auto auto minmax(0, 1fr);
        column-gap: 24px;
        margin-top: 24px;
        height: calc(100vh - var(--header-height, 56px) - 32px);
        min-height: 480px;
        scroll-margin-top: 16px;
      }
      .editor > * {
        min-height: 0;
      }
      .editor > :not(.look) {
        grid-column: 1;
        min-width: 0;
      }
      /* The heading of the settings: what is open and what to do with it, as high whichever
         buttons it has. */
      .top {
        display: flex;
        align-items: center;
        gap: 8px;
        height: 56px;
        margin-bottom: 12px;
        border-bottom: 1px solid var(--divider-color);
      }
      .top h2,
      .top .dim {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      .top .dim {
        font-size: 12px;
      }
      .top.changing {
        border-color: var(--primary-color);
      }
      .notes > ha-alert {
        margin: 0 0 12px;
      }
      .editor > .values {
        overflow: auto;
        overscroll-behavior: contain;
        /* Room for the ring of what has the focus at the edge. */
        margin-inline: -4px;
        padding-inline: 4px;
      }
      .editor > .look {
        grid-area: 1 / 2 / -1 / 3;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .editor > .look .previews {
        flex: 1;
        min-height: 0;
      }
      @media (max-width: 900px) {
        .editor {
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: auto auto minmax(0, 1fr) minmax(0, 1fr);
        }
        .editor > .look {
          grid-area: auto / 1;
          margin-top: 16px;
        }
      }
      details {
        margin: 12px 0 0;
        padding: 8px 12px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
      }
      details {
        padding: 0 12px;
      }
      details[open] {
        padding-bottom: 12px;
      }
      summary {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        font-weight: 500;
        cursor: pointer;
      }
      summary::before {
        content: "";
        flex: none;
        width: 7px;
        height: 7px;
        margin: 0 4px;
        border: solid var(--secondary-text-color);
        border-width: 0 2px 2px 0;
        rotate: -45deg;
      }
      summary:dir(rtl)::before {
        rotate: 135deg;
      }
      details[open] > summary::before {
        rotate: 45deg;
      }
      summary .dim {
        font-weight: 400;
      }
      .listing {
        padding-top: 4px;
      }
      .find {
        flex: 1 1 220px;
      }
      /* A line's buttons are seen on the one pointed at; on every line where nothing can point. */
      @media (hover: hover) {
        .row {
          --tgs-line-buttons: 0;
        }
        .row:hover,
        .row:focus-within {
          --tgs-line-buttons: 1;
        }
        .row > ha-icon-button {
          opacity: var(--tgs-line-buttons);
        }
      }
      .row {
        display: grid;
        grid-template-columns: minmax(130px, 2fr) minmax(0, 3fr) 40px;
        gap: 8px;
        align-items: center;
        position: relative;
        margin: 8px -8px 0;
        padding: 0 8px;
        border-radius: 8px;
      }
      /* What is set has a bar before its name, pale where the look underneath sets it; a default has
         none, and its name is dimmed. */
      .row:not(.usual)::before {
        content: "";
        position: absolute;
        inset-block: 0;
        inset-inline-start: 0;
        width: 4px;
        border-radius: 999px;
        background: var(--primary-color);
      }
      .row.under::before {
        background: color-mix(in srgb, var(--primary-color) 35%, transparent);
      }
      .row.usual .variable > span:first-child {
        color: var(--secondary-text-color);
      }
      @media (forced-colors: active) {
        .row.set::before {
          background: Highlight;
          forced-color-adjust: none;
        }
        .row.under::before {
          background: GrayText;
          forced-color-adjust: none;
        }
      }
      .row.fixed {
        cursor: pointer;
      }
      .row:hover {
        background: var(--secondary-background-color);
      }
      .more {
        margin-top: 8px;
      }
      .cells {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      ha-alert .bar {
        margin-top: 8px;
      }
      @media (max-width: 600px) {
        .row {
          grid-template-columns: minmax(0, 1fr) 40px;
        }
        .row > .cells {
          grid-area: 2 / 1 / 3 / 3;
        }
        .row {
          margin-top: 16px;
        }
      }
      .dot {
        flex: none;
        display: inline-block;
        width: 20px;
        height: 20px;
        border: 1px solid var(--divider-color);
        border-radius: 50%;
      }
      .wrong {
        font-size: 12px;
        color: color-mix(in srgb, var(--error-color) 70%, var(--primary-text-color));
      }
      .variable {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .variable .dim {
        font-size: 12px;
      }
      .previews {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 12px;
        border-radius: 12px;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
        overflow: auto;
        overscroll-behavior: contain;
      }
      /* At the foot of its tile, so that the looks' samples stand level. */
      .sample {
        margin-top: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
        border-radius: 8px;
      }
      .sample.picture {
        background: linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b) !important;
      }
      .previews.picture tgs-studio-preview {
        padding: 12px;
        border-radius: 12px;
        background: linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b);
      }
      .previews figure {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
      }
      .previews figcaption {
        font-size: 12px;
      }
      ha-alert {
        margin-top: 12px;
      }
      h2.kind {
        margin: 24px 0 0;
      }
      /* Room for two lines, as it says more once there is something on top. */
      .editor > .look > .dim {
        min-height: 2lh;
      }
    `,
  ];

  /** Settings that had a value while this draft was open: one emptied stays in the list. */
  private kept = new Set<string>();
  /** The theme that was open when a new one was started from it. */
  private from: string | undefined;

  constructor() {
    super();
    this.busy = false;
    this.onTop = [];
    this.search = "";
    const listed = recall(LISTED);
    this.listed = LISTINGS.find(({ value }) => value === listed)?.value ?? "set";
    this.cards = {};
    this.apart = {};
    this.states = GALLERY_STATES;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener("beforeunload", this.leaving);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener("beforeunload", this.leaving);
  }
  private readonly leaving = (event: BeforeUnloadEvent): void => {
    if (this.touched) event.preventDefault();
  };

  /** Whether the draft holds changes that are not saved. */
  private get touched(): boolean {
    return this.draft !== undefined && !same(this.draft, this.base?.theme);
  }

  /** Whether to go on to something that closes the draft: asked only when it has changes. */
  private async leave(): Promise<boolean> {
    if (!this.touched) return true;
    return ask({
      title: "Leave without saving?",
      text: "Your changes are lost.",
      yes: "Leave",
      danger: true,
    });
  }

  private get themes(): Record<string, ThemeEntry> {
    return this.snapshot.themes ?? {};
  }

  private label(id: string): string {
    return themeLabel(this.themes, id);
  }

  override render() {
    const ids = themeIds(this.themes);
    const errors = this.snapshot.errors.filter(({ file }) => file.startsWith("themes/"));
    return html`<p class="dim">
        A theme sets the look of every tangram card.
        ${docsLink("theming/#themes", "How themes combine")}
      </p>
      ${this.gone()}
      ${
        errors.length
          ? note(
              "error",
              html`<ul>
                ${errors.map(({ file, message }) => html`<li><strong>${file}</strong>: ${message}</li>`)}
              </ul>`,
            )
          : nothing
      }
      ${this.problem && !this.draft ? note("error", this.problem) : nothing} ${this.lists(ids)}
      ${this.chosen !== undefined || this.draft ? this.editor() : nothing}`;
  }

  /** A theme in use that is no longer there: its cards have what is left, Tile without a look. */
  private gone() {
    const { missing_themes: gone = [] } = this.snapshot;
    if (!gone.length) return nothing;
    const { look, addOns } = globalThemes(this.snapshot);
    const names = gone.join(" and ");
    return note(
      "warning",
      html`<p>
          ${gone.length > 1 ? `The themes ${names} were` : `The theme ${names} was`} in use, but
          ${gone.length > 1 ? "they no longer exist" : "it no longer exists"}.
          ${this.together(look, addOns)} is used now. Choose another below, or keep it.
        </p>
        <ha-button
          appearance="plain"
          ?disabled=${this.busy}
          @click=${() => this.setGlobal(look, addOns)}
          >Keep ${this.together(look, addOns)}</ha-button
        >`,
    );
  }

  /** The looks, then the add-ons; each under its heading once there are both. */
  private lists(ids: string[]) {
    const list = (some: string[]) =>
      html`<div class="list" role="list">${some.map((id) => this.item(id))}</div>`;
    const addOns = ids.filter((id) => isAddOn(this.themes[id]));
    const looks = ids.filter((id) => !addOns.includes(id));
    return html`<h2 class="kind">Looks</h2>
      <p class="dim">Each is a whole look: it replaces the theme a card already has.</p>
      ${list(looks)}
      <h2 class="kind">Add-ons</h2>
      <p class="dim">
        Each sets a few things on top of the look, and stays when you switch to another. To make
        your own, press any value below and change it.
      </p>
      ${list(addOns)}`;
  }

  private item(id: string) {
    const { look, addOns } = globalThemes(this.snapshot);
    const entry = this.themes[id]!;
    const { problem } = readTheme(this.snapshot, id);
    const origin = ORIGIN[entry.origin];
    const about = (entry.definition as { description?: unknown } | undefined)?.description;
    // A new look takes the selected one's place in the preview, so that one is not marked.
    const selected = isAddOn(entry)
      ? // An applied one is on every card, so it is never shown as left out.
        addOns.includes(id) || this.onTop.includes(id)
      : id === this.over && !(this.isNew && !this.draft?.add_on);
    return html`<div class="theme ${selected ? "open" : ""}" role="listitem" data-id=${id}>
      <button class="name" aria-pressed=${selected} @click=${() => this.press(id)}>
        <span class="grow">${this.label(id)}</span>
        ${
          origin
            ? html`<ha-icon icon=${origin.icon} title=${origin.says}></ha-icon
                ><span class="spoken">${origin.says}</span>`
            : nothing
        }
      </button>
      ${
        entry.origin === "studio"
          ? html`<span class="menu"
              >${moreMenu(
                this.actions(id),
                (action) => void this.act(id, action),
                `More for ${this.label(id)}`,
              )}</span
            >`
          : nothing
      }
      ${typeof about === "string" ? html`<span class="dim">${about}</span>` : nothing}
      ${problem ? nothing : this.sample(id)}
      ${problem ? html`<span class="dim" role="alert">${problem}</span>` : nothing}
      <span class="bar">
        ${
          isAddOn(entry)
            ? html`<label class="applied" title="On top of all your tangram cards">
                <ha-switch
                  .checked=${live(addOns.includes(id))}
                  ?disabled=${this.busy || (Boolean(problem) && !addOns.includes(id))}
                  @change=${() => {
                    const on = addOns.includes(id);
                    if (on) this.onTop = this.onTop.filter((one) => one !== id);
                    void this.setGlobal(
                      look,
                      on ? addOns.filter((one) => one !== id) : [...addOns, id],
                    );
                  }}
                ></ha-switch>
                <span>Applied<span class="spoken">: ${this.label(id)}</span></span>
              </label>`
            : look === id
              ? html`<span class="in-use" tabindex="-1"
                  ><ha-icon icon="mdi:check-circle"></ha-icon>Current</span
                >`
              : html`<ha-button
                  appearance="plain"
                  ?disabled=${this.busy || Boolean(problem)}
                  title="For all your tangram cards, except those with a theme of their own"
                  @click=${async () => {
                    await this.setGlobal(id, addOns);
                    await this.updateComplete;
                    // The button is gone, with the focus: what took its place gets it.
                    this.renderRoot.querySelector<HTMLElement>(".in-use")?.focus();
                  }}
                >
                  Switch to ${this.label(id)}
                </ha-button>`
        }
      </span>
    </div>`;
  }

  /**
   * Starts changing the open theme. One made in the Studio is changed itself; changes to any other
   * are kept in a new one: an add-on over a look, or a copy of an add-on.
   */
  private edit(): void {
    const id = this.chosen;
    const { theme } = id ? readTheme(this.snapshot, id) : {};
    if (!id || !theme || this.draft) return;
    this.problem = undefined;
    this.restored = false;
    if (this.themes[id]!.origin === "studio") {
      this.draft = theme;
      this.base = { revision: this.themes[id]!.revision, theme };
      return;
    }
    const taken = Object.keys(this.themes);
    const named = theme.add_on
      ? copyName(id, theme.name ?? id, taken)
      : { id: unique("my_changes", taken), name: "My changes" };
    this.draft = { ...(theme.add_on ? theme : {}), theme: named.id, add_on: true } as Theme;
    // What it was a copy of is not what it is about.
    delete this.draft.description;
    this.draft.name = named.name;
    this.base = { theme: this.draft };
    this.from = id;
    this.chosen = undefined;
  }

  /** Back to looking, at what was open before. */
  private async cancel(): Promise<void> {
    if (!(await this.leave())) return;
    this.stop(this.chosen ?? this.from);
  }

  /** Ends the changing, with a theme open; the focus goes to what starts it again. */
  private stop(id: string | undefined): void {
    this.draft = undefined;
    this.base = undefined;
    this.from = undefined;
    this.restored = false;
    this.problem = undefined;
    this.chosen = id;
    this.kept = new Set();
    this.apart = {};
    void this.focusOn(".edit");
  }

  /** Puts the focus on a button of the heading that took another's place. */
  private async focusOn(what: string): Promise<void> {
    await this.updateComplete;
    const button = this.renderRoot.querySelector<LitElement>(what);
    await button?.updateComplete;
    button?.focus({ preventScroll: true });
  }

  /** A press on a value that is only looked at: starts changing, with its field ready. */
  private async change(name: string, mode: string): Promise<void> {
    this.edit();
    if (this.draft) await this.goTo(name, mode);
  }

  /** Shows a variable's field, whatever hides it, and puts the focus in it. */
  private async goTo(name: string, mode: string): Promise<void> {
    const group = THEME_GROUPS.find(({ variables }) => variables.includes(name));
    this.kept.add(name);
    if (group && this.listedIn(group.label) === "none")
      this.cards = { ...this.cards, [group.label]: "set" };
    const find = async () => {
      this.requestUpdate();
      await this.updateComplete;
      const fields = [
        ...this.renderRoot.querySelectorAll<HTMLElement & { name: string; mode: string }>(
          "tgs-css-value",
        ),
      ].filter((one) => one.name === name);
      return fields.find((one) => one.mode === mode) ?? fields[0];
    };
    let field = await find();
    if (!field && this.search) {
      this.search = "";
      field = await find();
    }
    // A line that is in view stays where it is.
    field?.scrollIntoView({ block: "nearest" });
    field?.focus();
  }

  /**
   * A look is always selected: the global one until another is. Its values are shown when no other
   * theme's are, a new theme's draft included.
   */
  protected override willUpdate(changed: PropertyValues): void {
    if (!this.looked) this.restore();
    else if (changed.has("snapshot") && this.chosen && !this.busy && !this.touched)
      this.follow(changed.get("snapshot") as Snapshot | undefined);
    // Saving can make the open theme the other kind; it is selected as what it now is.
    if (this.chosen && this.themes[this.chosen]) this.select(this.chosen);
    if (this.onTop.some((id) => !isAddOn(this.themes[id])))
      this.onTop = this.onTop.filter((id) => isAddOn(this.themes[id]));
    if (!this.over || !this.themes[this.over] || isAddOn(this.themes[this.over])) {
      const { look } = globalThemes(this.snapshot);
      this.over = this.themes[look] ? look : Object.keys(this.themes)[0];
    }
    if (this.draft) for (const name of namesSet(this.draft)) this.kept.add(name);
    if (this.draft !== undefined || (this.chosen && this.themes[this.chosen])) return;
    if (this.over !== undefined) this.open(this.over);
  }

  protected override updated(): void {
    try {
      if (this.touched) {
        const { chosen, from, draft, base } = this;
        sessionStorage.setItem(KEPT, JSON.stringify({ chosen, from, draft, base }));
      } else sessionStorage.removeItem(KEPT);
    } catch {
      // Not being able to keep the draft does not stop the editing.
    }
  }

  /** Puts back changes that were not saved when the page was left. */
  private restore(): void {
    this.looked = true;
    try {
      const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as {
        chosen?: string;
        from?: string;
        draft: Theme;
        base: Base;
      } | null;
      if (!kept) return;
      this.chosen = kept.chosen;
      this.from = kept.from;
      if (kept.from && this.themes[kept.from]) this.select(kept.from);
      this.draft = kept.draft;
      this.base = kept.base;
      this.restored = true;
    } catch {
      // Nothing that can be read was kept.
    }
  }

  /** Shows the open theme as it was saved elsewhere, while nothing here is changed. */
  private follow(before: Snapshot | undefined): void {
    const entry = this.themes[this.chosen!];
    if (!entry && before?.themes?.[this.chosen!]) {
      this.chosen = undefined;
      this.draft = undefined;
    } else if (this.draft && entry?.revision !== this.base?.revision) {
      this.draft = undefined;
      this.edit();
    }
  }

  /** Marks a theme as selected: a look in place of the last one, an add-on beside the others. */
  private select(id: string): void {
    if (!isAddOn(this.themes[id])) this.over = id;
    else if (!this.onTop.includes(id)) this.onTop = [...this.onTop, id];
  }

  /**
   * A press on a theme's tile selects it; on a selected add-on's, it takes it off again, but for one
   * that is applied: only its switch does.
   */
  private async press(id: string): Promise<void> {
    // An add-on being changed stays open: the look goes under it.
    if (this.draft?.add_on && this.touched && !isAddOn(this.themes[id])) {
      this.over = id;
      if (this.from && !isAddOn(this.themes[this.from])) this.from = id;
      return;
    }
    if (!this.onTop.includes(id) || globalThemes(this.snapshot).addOns.includes(id)) {
      if (this.chosen === id || (await this.leave())) this.open(id);
      return;
    }
    if (this.chosen === id) {
      if (!(await this.leave())) return;
      this.open(this.over!);
    }
    this.onTop = this.onTop.filter((one) => one !== id);
  }

  /** Opens a theme to look at. */
  private open(id: string): void {
    this.problem = undefined;
    if (this.chosen === id) return;
    this.chosen = id;
    this.select(id);
    this.draft = undefined;
    this.base = undefined;
    this.from = undefined;
    this.restored = false;
    this.search = "";
    this.apart = {};
    this.kept = new Set();
  }

  /** Says that the open theme was changed or deleted elsewhere while it has changes here. */
  private meanwhile() {
    if (this.busy || this.isNew || !this.touched) return nothing;
    const entry = this.themes[this.chosen!];
    if (entry?.revision === this.base?.revision && entry)
      return this.restored ? note("info", "Your unsaved changes are still here.") : nothing;
    return note(
      "warning",
      entry
        ? html`<p>It was changed somewhere else meanwhile, so yours cannot be saved over it.</p>
            <ha-button appearance="plain" @click=${() => this.stop(this.chosen)}>
              Drop mine and load theirs
            </ha-button>`
        : html`<p>It was deleted somewhere else meanwhile.</p>
            <ha-button appearance="plain" @click=${() => (this.chosen = undefined)}>
              Keep it as a new theme
            </ha-button>`,
    );
  }

  /** The theme the editor shows: the draft, or the saved one read-only. */
  private get shown(): Theme | undefined {
    return this.draft ?? (this.chosen ? readTheme(this.snapshot, this.chosen).theme : undefined);
  }

  private get isNew(): boolean {
    return this.draft !== undefined && this.chosen === undefined;
  }

  private editor() {
    const theme = this.shown;
    // One that cannot be read says why in the list.
    if (!theme) return nothing;
    const editable = this.draft !== undefined;
    const checked = themeSchema.safeParse(this.draft ?? theme);
    const error = checked.success
      ? undefined
      : checked.error.issues.map((i) => [...i.path, i.message].join(": ")).join("; ");
    return html`<div
      class="editor"
      @keydown=${(event: KeyboardEvent) => {
        // A search is emptied by it first.
        if (event.key !== "Escape" || !editable || event.defaultPrevented) return;
        if (this.search && (event.target as HTMLElement).matches(".find")) return;
        event.preventDefault();
        void this.cancel();
      }}
    >
      ${this.top(this.heading(theme), this.about(theme))}
      <div class="notes">
        ${this.meanwhile()} ${editable && this.problem ? note("error", this.problem) : nothing}
        ${editable && error ? note("error", error) : nothing}
      </div>
      <div class="values">${this.settings(theme, editable)}</div>
      ${this.previews(theme)}
    </div>`;
  }

  /** What the heading names: the theme, or what the changes are to while they have no name yet. */
  private heading(theme: Theme): string {
    if (this.chosen) return this.label(this.chosen);
    return this.from ? `Your changes to ${this.label(this.from)}` : (theme.name ?? theme.theme);
  }

  /** The line under it: how many changes, or what the theme is. */
  private about(theme: Theme): string {
    if (this.draft) {
      const count = this.base ? changes(this.draft, this.base.theme) : 0;
      return count ? `${count} changed` : "Nothing changed yet";
    }
    const entry = this.themes[this.chosen!];
    if (entry?.origin === "studio")
      return theme.add_on && this.over ? `On top of ${this.label(this.over)}` : "A look of its own";
    const press = "Press any value to change it";
    return entry?.origin === "file" ? `${press}. From the file ${entry.file}` : press;
  }

  /** The heading: what is open, and one way in and out of changing it, in the same places. */
  private top(title: string, about: string) {
    return html`<div class="top ${this.draft ? "changing" : ""}">
      <div class="grow">
        <h2 title=${title}>${title}</h2>
        <div class="dim" title=${about}>${about}</div>
      </div>
      ${
        this.draft
          ? html`<ha-button
                class="cancel"
                appearance="plain"
                ?disabled=${this.busy}
                @click=${() => this.cancel()}
                >Cancel</ha-button
              >
              <ha-button class="save" ?disabled=${this.busy} @click=${() => this.save()}
                >Save</ha-button
              >`
          : html`<ha-button
              class="edit"
              ?disabled=${this.busy}
              @click=${() => {
                this.edit();
                void this.focusOn(".cancel");
              }}
              >Edit</ha-button
            >`
      }
    </div>`;
  }

  /** What is seldom done with a theme of one's own. */
  private actions(id: string): MenuItem[] {
    const { theme } = readTheme(this.snapshot, id);
    const remove = { value: "delete", label: "Delete", icon: "mdi:delete-outline", danger: true };
    const items = !theme
      ? [remove]
      : [
          { value: "rename", label: "Rename", icon: "mdi:rename-outline" },
          theme.add_on
            ? { value: "turn", label: "Make it a look of its own", icon: "mdi:palette-outline" }
            : { value: "turn", label: "Put it on top of any look", icon: "mdi:layers-outline" },
          { value: "copy", label: `Copy the id for YAML: ${id}`, icon: "mdi:content-copy" },
          remove,
        ];
    // What is being changed is saved or left first.
    const disabled = this.busy || this.draft !== undefined;
    return items.map((item) => ({ ...item, disabled }));
  }

  private async act(id: string, action: string): Promise<void> {
    if (action === "delete") return this.deleteTheme(id);
    const { theme } = readTheme(this.snapshot, id);
    if (!theme) return;
    if (action === "turn") return this.turn(theme);
    if (action === "copy") {
      try {
        await navigator.clipboard.writeText(id);
        notify("tangram-studio-theme", `Copied ${id}`, "OK", () => undefined, 3000);
      } catch {
        this.problem = `The browser did not allow copying. The id is ${id}`;
      }
      return;
    }
    await askTheme({
      title: `Rename ${this.label(id)}`,
      name: theme.name ?? id,
      save: ({ name }) => this.store({ ...theme, name }, this.themes[id]?.revision),
    });
  }

  /**
   * Makes an add-on a look, with what the look under it has, or a look an add-on, with only what
   * differs from the look it then goes on: everything drawn with it stays as it is.
   */
  private async turn(theme: Theme): Promise<void> {
    const id = theme.theme;
    const looks = Object.fromEntries(
      themeIds(this.themes)
        .filter((one) => one !== id && !isAddOn(this.themes[one]))
        .flatMap((one) => {
          const { theme: look } = readTheme(this.snapshot, one);
          return look ? [[one, look]] : [];
        }),
    );
    const active = globalThemes(this.snapshot);
    const used = active.look === id || active.addOns.includes(id);
    // On the cards it is over the current look, so that is the one it is joined with.
    const under = used && theme.add_on ? active.look : this.over;
    const made = theme.add_on
      ? under && looks[under] && { theme: joined(theme, looks[under]), look: under }
      : takenApart(theme, looks);
    if (!made) return;
    this.problem = await this.store(made.theme, this.themes[id]?.revision);
    if (this.problem) return;
    if (!theme.add_on) this.over = made.look;
    if (!used) return;
    const others = active.addOns.filter((one) => one !== id);
    await this.setGlobal(
      theme.add_on ? id : made.look,
      theme.add_on ? others : [...others, id],
      true,
    );
  }

  /** Which settings a group lists: as chosen for it, else for them all. */
  private listedIn(group: string): Listed {
    return this.cards[group] ?? this.listed;
  }

  /** Lists every group in one way. A setting that was emptied is no longer one that is set. */
  private list(listed: Listed): void {
    this.listed = listed;
    this.cards = {};
    this.search = "";
    this.kept = new Set();
    remember(LISTED, listed);
  }

  /** The same for one group. */
  private listIn({ label, variables }: (typeof THEME_GROUPS)[number], listed: Listed): void {
    this.cards = { ...this.cards, [label]: listed };
    for (const name of variables) this.kept.delete(name);
  }

  /** Every setting, in groups that open: all of them, none, or those with a value. */
  private settings(theme: Theme, editable: boolean) {
    const wanted = this.search
      .trim()
      .toLowerCase()
      .replace(/^--tangram-/, "");
    const set = namesSet(theme);
    // Changes to a look start from its lines, so these are listed until it is saved.
    const look = this.isNew ? this.under(theme) : undefined;
    const under = look ? namesSet(look) : new Set<string>();
    const found = (name: string, label: string) =>
      name.includes(wanted.replaceAll(" ", "-")) ||
      `${label} ${labelOf(name)}`.toLowerCase().includes(wanted);
    const groups = THEME_GROUPS.filter(
      ({ label, variables }) => !wanted || variables.some((name) => found(name, label)),
    );
    const alike =
      !wanted && THEME_GROUPS.every(({ label }) => this.listedIn(label) === this.listed);
    return html`<div class="bar listing">
        <ha-input
          class="find"
          type="search"
          label="Find a setting"
          .value=${live(this.search)}
          @input=${(event: Event) => (this.search = (event.target as HTMLInputElement).value)}
        ></ha-input>
        <div class="bar" role="group" aria-label="Settings listed">
          ${LISTINGS.map(({ value, label }) => {
            const on = alike && value === this.listed;
            return html`<ha-button
              size="s"
              appearance=${on ? "filled" : "plain"}
              variant=${on ? "brand" : "neutral"}
              aria-pressed=${on ? "true" : "false"}
              @click=${() => this.list(value)}
              >${label}</ha-button
            >`;
          })}
        </div>
      </div>
      ${groups.length ? nothing : html`<p class="dim">No setting has that in its name.</p>`}
      ${groups.map((group) => {
        const { label, variables } = group;
        const listed = wanted ? "all" : this.listedIn(label);
        const given = variables.filter(
          (name) => set.has(name) || under.has(name) || (editable && this.kept.has(name)),
        );
        const names = wanted
          ? variables.filter((name) => found(name, label))
          : listed === "all"
            ? variables
            : listed === "set"
              ? given
              : [];
        const own = variables.filter((name) => set.has(name)).length;
        const rests = variables.filter((name) => under.has(name) && !set.has(name)).length;
        const counts = [
          own ? `${own} set` : "",
          rests ? `${rests} from ${this.label(this.over!)}` : "",
        ];
        const rest = variables.length - names.length;
        const open = names.length > 0;
        return html`<details
          .open=${live(open)}
          @toggle=${(event: Event) => {
            const now = (event.target as HTMLDetailsElement).open;
            if (wanted || now === open) return;
            const opened = this.listed === "all" || !given.length ? "all" : "set";
            // Closed and opened again, it has what it had.
            this.cards = { ...this.cards, [label]: now ? opened : "none" };
          }}
        >
          <summary>
            <span class="grow">${label}</span>
            <span class="dim">${counts.filter(Boolean).join(", ")}</span>
          </summary>
          ${names.map((name) => this.row(theme, name, editable))}
          ${
            !open || wanted || (listed === "set" && !rest)
              ? nothing
              : html`<ha-button
                  class="more"
                  size="s"
                  appearance="plain"
                  @click=${() => this.listIn(group, listed === "set" ? "all" : "set")}
                >
                  <ha-icon
                    slot="start"
                    icon=${listed === "set" ? "mdi:chevron-down" : "mdi:chevron-up"}
                  ></ha-icon>
                  ${listed === "set" ? `Show ${rest} more` : "Only what is set"}
                </ha-button>`
          }
        </details>`;
      })}`;
  }

  private named(name: string, says: string, problem?: string) {
    return html`<span class="variable">
      <span>${labelOf(name)}<span class="spoken">, ${says}</span></span>
      ${
        // In the place of the variable, so nothing moves.
        problem
          ? html`<span class="wrong" role="alert">${problem}</span>`
          : html`<code class="dim">--tangram-${name}</code>`
      }
    </span>`;
  }

  /** The selected look, under an add-on: what it sets stands in the fields the add-on leaves empty. */
  private under(theme: Theme): Theme | undefined {
    return theme.add_on && this.over ? readTheme(this.snapshot, this.over).theme : undefined;
  }

  /**
   * A setting with its values: one for both modes, and those of a mode that has its own. The same
   * lines whether they can be changed here or not, so nothing moves when a change is started.
   */
  private row(theme: Theme, name: string, editable: boolean) {
    const problem = editable
      ? COLUMNS.map(({ column }) => valueProblem(name, valueAt(theme, column, name))).find(Boolean)
      : undefined;
    const look = this.under(theme);
    // One value for both modes is in place of all that the look has.
    const givenAt = (column: Column) =>
      (look &&
        (column === "values" || !valueAt(theme, "values", name)) &&
        valueAt(look, column, name)) ||
      "";
    const has = (column: Column) =>
      Boolean(valueAt(theme, column, name) || (look && valueAt(look, column, name)));
    const kept = this.apart[name] ?? [];
    const own = (column: Column) => has(column) || kept.includes(column);
    // With a line for each mode, one for both would say nothing.
    const lines = COLUMNS.filter(({ column }) =>
      column === "values" ? !(own("light") && own("dark")) : own(column),
    );
    const usual = THEME_DEFAULTS[name]!;
    const cells = COLUMNS.map((line) => {
      if (!lines.includes(line)) return nothing;
      const { column, label } = line;
      const both = column === "values";
      const value = valueAt(theme, column, name);
      return html`<tgs-css-value
        ?fixed=${!editable}
        .name=${name}
        .label=${labelOf(name)}
        .value=${value}
        .given=${givenAt(column) || (both ? "" : valueAt(theme, "values", name) || givenAt("values"))}
        .usual=${typeof usual === "string" ? usual : usual[column === "dark" ? 1 : 0]}
        .modes=${both && typeof usual !== "string" ? usual : undefined}
        .mode=${both ? "" : label}
        .invalid=${editable && valueProblem(name, value) !== undefined}
        @value-set=${(event: CustomEvent<string>) => {
          // A line does not go while its values are changed.
          this.apart = { ...this.apart, [name]: lines.map((one) => one.column) };
          this.draft = withValueOver(this.draft!, look, column, name, event.detail);
        }}
      ></tgs-css-value>`;
    });
    const [kind, says] = namesSet(theme).has(name)
      ? ["set", "set"]
      : look && namesSet(look).has(name)
        ? ["under", `from ${this.label(this.over!)}`]
        : ["usual", "default"];
    const modes = lines.filter(({ column }) => column !== "values").length === 2;
    return html`<div
      class="row ${kind} ${editable ? "" : "fixed"}"
      @click=${
        editable
          ? this.intoLine
          : (event: Event) => {
              const { mode } = event.target as { mode?: string };
              void this.change(name, mode ?? "");
            }
      }
    >
      ${this.named(name, says, problem)}
      <span class="cells">${cells}</span>
      ${
        editable
          ? iconButton(
              "mdi:theme-light-dark",
              modes ? "One for light and dark" : "Light and dark apart",
              () => {
                this.apart = { ...this.apart, [name]: modes ? [] : ["light", "dark"] };
              },
              // Values for one mode are taken away in their fields, not by folding them.
              modes && has("light") && has("dark"),
              `${labelOf(name)}: ${modes ? "one for light and dark" : "light and dark apart"}`,
            )
          : // For the keyboard, and to say what a press on the line does.
            iconButton(
              "mdi:pencil-outline",
              "Change",
              () => void this.change(name, ""),
              false,
              `Change ${labelOf(name)}`,
            )
      }
    </div>`;
  }

  /** A press on a line, beside its field, is one on the field. */
  private intoLine(event: Event): void {
    const line = event.currentTarget as HTMLElement;
    if ((event.target as HTMLElement).localName !== "tgs-css-value")
      line.querySelector<HTMLElement>("tgs-css-value")?.focus();
  }

  /** Themes together, in words: the look and what is on top of it. */
  private together(look: string, addOns: string[]): string {
    return [look, ...addOns].map((id) => this.label(id)).join(" + ");
  }

  /** What stands around a preview: the page's own colours for the mode, under the theme's. */
  private surroundings(layers: Record<string, string>, dark: boolean): Record<string, string> {
    return {
      ...lookVariables({ dark }, themesOf(this.hass), baseVariables(), pageVariables()),
      ...layers,
      background: "var(--primary-background-color)",
      color: "var(--primary-text-color)",
    };
  }

  /** Two small cards in a theme; an add-on's over the selected look, as the preview. */
  private sample(id: string) {
    const { look } = globalThemes(this.snapshot);
    const over = this.over && this.themes[this.over] ? this.over : look;
    const under = isAddOn(this.themes[id]) ? over : id;
    const dark = this.dark ?? themesOf(this.hass).darkMode === true;
    // A see-through look is for a dashboard with a picture, so it is shown on one.
    const picture =
      readTheme(this.snapshot, under).theme?.values?.["backdrop-filter"] !== undefined;
    const layers = {
      ...themeLayer({ theme: DEFAULT_LOOK }, dark),
      ...variablesOf(this.snapshot, under, dark),
      ...variablesOf(this.snapshot, id, dark),
    };
    const { tangrams, samples } = this.gallery();
    return html`<div
      class="sample ${picture ? "picture" : ""}"
      inert
      aria-hidden="true"
      style=${styleMap(this.surroundings(layers, dark))}
    >
      ${samples
        .slice(0, 2)
        .map(
          (instance) =>
            html`<tgs-studio-preview
              quiet
              demo
              .hass=${this.hass}
              .tangrams=${tangrams}
              .instance=${instance}
              .mocks=${GALLERY_STATES}
            ></tgs-studio-preview>`,
        )}
    </div>`;
  }

  /** Parts that show every theme variable, drawn with the theme, as a card's `theme:` would. */
  private previews(theme: Theme) {
    const themes = themesOf(this.hass);
    const dark = this.dark ?? themes.darkMode === true;
    // Home Assistant's own colours for that mode under the theme's, as the editor's preview does:
    // a theme that leaves a colour to Home Assistant changes with the mode too.
    // Every variable a look leaves out goes back to its default, not to the global theme's. As on a
    // card, the add-ons in use are over any look, and the selected ones with them.
    const { look, addOns } = globalThemes(this.snapshot);
    // The one whose values are shown goes last, as they are being edited.
    // A copy of an add-on is in the place of what it is a copy of.
    const others = [...new Set([...addOns, ...this.onTop])].filter(
      (id) => id !== this.chosen && id !== this.from,
    );
    const over = this.over && this.themes[this.over] ? this.over : look;
    const layers = {
      ...themeLayer({ theme: DEFAULT_LOOK }, dark),
      ...(theme.add_on ? variablesOf(this.snapshot, over, dark) : themeVariables(theme, dark)),
      ...variablesOf(this.snapshot, others, dark),
      ...(theme.add_on && themeVariables(theme, dark)),
    };
    // A see-through look is for a dashboard with a picture, so it is shown on one.
    const drawn = theme.add_on && over ? readTheme(this.snapshot, over).theme : theme;
    const seeThrough = drawn?.values?.["backdrop-filter"] !== undefined;
    const beside = theme.add_on
      ? `, on top of ${this.together(over, others)}`
      : others.length
        ? `, with ${others.map((id) => this.label(id)).join(" and ")} on top`
        : "";
    const variables = this.surroundings(layers, dark);
    return html`<div class="look">
      <div class="bar">
        <h2 class="grow">Preview</h2>
        ${(["light", "dark"] as const).map((mode) =>
          toggle(mode === "dark" ? "Dark" : "Light", dark === (mode === "dark"), () => {
            this.dark = mode === "dark";
          }),
        )}
      </div>
      <p class="dim">
        In ${dark ? "dark" : "light"} mode${beside}. The Studio's own colours are not changed.
      </p>
      <div class="previews ${seeThrough ? "picture" : ""}" style=${styleMap(variables)}>
        ${this.gallery().instances.map(
          (instance, index) =>
            html`<figure>
              <figcaption class="dim">
                ${GALLERY[index]!.title}${GALLERY[index]!.note ? `. ${GALLERY[index]!.note}` : ""}
              </figcaption>
              <tgs-studio-preview
                quiet
                demo
                .hass=${this.hass}
                .tangrams=${this.gallery().tangrams}
                .instance=${instance}
                .mocks=${this.states}
                @mock-action=${(event: CustomEvent<MockAction>) => this.play(event.detail)}
              ></tgs-studio-preview>
            </figure>`,
        )}
      </div>
    </div>`;
  }

  /** A press in a preview changes its made-up state, as in the editor's demo. */
  private play({ entity, after: change }: MockAction): void {
    if (!entity || !change) return;
    this.states = { ...this.states, [entity]: after(this.states[entity], change) };
  }

  private galleryMemo: { on: Tangrams; drawn: ReturnType<typeof galleryTangrams> } | undefined;
  /** The gallery's parts, as tangrams beside the registry's (they may use its tangrams). */
  private gallery(): ReturnType<typeof galleryTangrams> {
    const on = this.snapshot.tangrams;
    if (this.galleryMemo?.on !== on) this.galleryMemo = { on, drawn: galleryTangrams(on) };
    return this.galleryMemo.drawn;
  }

  private async save(): Promise<void> {
    const { draft, base } = this;
    if (!draft) return;
    if (!this.touched && base) return this.stop(this.chosen ?? this.from);
    const [wrong] = valueProblems(draft);
    if (wrong) return this.goTo(wrong.name, wrong.column === "values" ? "" : modeOf(wrong.column));
    if (!this.isNew) {
      this.problem = await this.store(draft, base?.revision);
      return;
    }
    const { from, over } = this;
    const { look, addOns } = globalThemes(this.snapshot);
    const copied = from !== undefined && isAddOn(this.themes[from]) ? from : undefined;
    const switches = draft.add_on && over !== look;
    await askTheme({
      title: "Save your changes",
      name: this.unusedName(draft.name ?? draft.theme),
      ...(draft.add_on && over && { look: this.label(over) }),
      use: [
        "For all your tangram cards.",
        switches && over ? `They switch to ${this.label(over)} too.` : "",
        copied && addOns.includes(copied) ? `It takes the place of ${this.label(copied)}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
      save: (answer) => this.saveNew(draft, answer, copied),
    });
  }

  /** A name no theme has yet. */
  private unusedName(name: string): string {
    const taken = Object.keys(this.themes).map((id) => this.label(id));
    let free = name;
    for (let i = 2; taken.includes(free); i++) free = `${name} ${i}`;
    return free;
  }

  /** Saves a new theme as was asked; why it could not, when it could not. */
  private async saveNew(
    draft: Theme,
    { name, whole, use }: Answer,
    copied: string | undefined,
  ): Promise<string | undefined> {
    const under = this.under(draft);
    const id = unique(slug(name) || "my_theme", Object.keys(this.themes));
    const made = { ...(whole && under ? joined(draft, under) : draft), theme: id, name };
    const problem = await this.store(made);
    if (problem) return problem;
    // It is shown in the place of what it was made from.
    this.onTop = this.onTop.filter((one) => one !== copied);
    if (!use) return undefined;
    const others = globalThemes(this.snapshot).addOns.filter((one) => one !== copied);
    if (made.add_on) await this.setGlobal(this.over!, [...others, id]);
    else await this.setGlobal(id, others);
    return undefined;
  }

  /** Writes a theme, and goes back to looking at it; why it could not, when it could not. */
  private async store(theme: Theme, revision?: string): Promise<string | undefined> {
    this.busy = true;
    try {
      const saved = await saveTheme(this.hass, theme as never, revision);
      // What is looked at comes from the snapshot, which follows a moment later.
      for (let i = 0; i < 60 && this.themes[theme.theme]?.revision !== saved; i++)
        await new Promise((resolve) => setTimeout(resolve, 50));
      this.stop(theme.theme);
      return undefined;
    } catch (error) {
      return messageOf(error);
    } finally {
      this.busy = false;
    }
  }

  private async deleteTheme(id: string): Promise<void> {
    const entry = this.themes[id];
    if (!entry) return;
    const { look, addOns } = globalThemes(this.snapshot);
    const used = look === id || addOns.includes(id);
    const sure = await ask({
      title: `Delete ${this.label(id)}?`,
      text: `${
        used
          ? `It is in use: your cards go without it${look === id ? ", in the Tile look" : ""}. `
          : ""
      }Cards that name it themselves will say it is missing.`,
      yes: "Delete",
      danger: true,
    });
    if (!sure) return;
    this.busy = true;
    try {
      await deleteTheme(this.hass, id, entry.revision ?? "");
      if (this.over === id) this.over = undefined;
      this.onTop = this.onTop.filter((one) => one !== id);
      if (this.chosen === id) this.chosen = undefined;
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
      return;
    } finally {
      this.busy = false;
    }
    if (used)
      await this.setGlobal(
        look === id ? "tile" : look,
        addOns.filter((one) => one !== id),
        true,
      );
  }

  /** Uses a look and add-ons for every card; the one is changed without touching the other. */
  private async setGlobal(look: string, addOns: string[], undoing = false): Promise<void> {
    const before = globalThemes(this.snapshot);
    const after = [look, ...addOns];
    this.busy = true;
    try {
      await setGlobalTheme(this.hass, asThemeNames(after) ?? null);
      // It changes every card in the house at once, for everyone.
      if (!undoing && String(after) !== String([before.look, ...before.addOns]))
        notify(
          "tangram-studio-theme",
          `Your tangram cards now have ${this.together(look, addOns)}.`,
          "Undo",
          () => void this.setGlobal(before.look, before.addOns, true),
          10_000,
        );
      // A look now in use is the one shown, unless something else is being made or changed.
      const mine = this.chosen && after.includes(this.chosen) && this.chosen !== before.look;
      if (look !== before.look && !this.draft && !mine) this.open(look);
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
      // The switch as it is, not as it was pressed.
      this.requestUpdate();
    } finally {
      this.busy = false;
    }
  }
}
customElements.define("tgs-themes-page", ThemesPage);
