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
  isColorVariable,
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
import { copyName, unique } from "./draft";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import type { Tangrams } from "../tangram/resolve";
import "./preview";
import {
  COLUMNS,
  asHex,
  differing,
  namesSet,
  setApart,
  valueAt,
  valueProblem,
  valueProblems,
  withAddOn,
  withValue,
  type Column,
} from "./theme-draft";
import { baseVariables, lookVariables, pageVariables, themesOf } from "./themes";
import { after, type MockAction, type Mocks } from "./mock";
import { ask } from "./dialog";
import { choicesFor } from "./theme-choices";
import { typed } from "./typed";
import { docsLink, iconButton, menuButton, note, toggle, ui } from "./ui";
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

/** Where a theme was made. The shipped ones need no mark: they are the ones without. */
const ORIGIN: Partial<Record<ThemeEntry["origin"], string>> = {
  file: "File",
  studio: "Studio",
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
    choosing: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  /** The theme open in the editor. */
  declare chosen: string | undefined;
  /** The open theme as edited, unsaved; only a Studio theme or a new one has one. */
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
  declare apart: readonly string[];
  /** The field whose list of values is made: one for every field at once would be slow. */
  declare choosing: string | undefined;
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
      /* Above the press area, so its button works; the rest of the row passes presses through. */
      .theme .bar {
        position: relative;
        pointer-events: none;
      }
      .theme .bar ha-button {
        pointer-events: auto;
      }
      .theme .tag {
        align-self: start;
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
      .theme .everywhere {
        display: inline-flex;
        align-items: center;
        gap: 12px;
        height: 40px;
        pointer-events: auto;
        cursor: pointer;
      }
      .theme > button.name {
        font-weight: 500;
      }
      /* Values and preview scroll apart, each the window's height, so what a value styles stays
         in view however far down the list it is. */
      .editor {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 420px);
        grid-template-rows: minmax(0, 1fr);
        gap: 24px;
        margin-top: 24px;
        height: calc(100vh - var(--header-height, 56px) - 32px);
        min-height: 480px;
        scroll-margin-top: 16px;
      }
      .editor > * {
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
      }
      .editor > .look {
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
          grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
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
        margin-top: 12px;
      }
      .find {
        flex: 1 1 220px;
      }
      /* One pencil, on the line pointed at; every line's where nothing can point. */
      @media (hover: hover) {
        .row.fixed > ha-icon-button {
          opacity: 0;
        }
        .row.fixed:hover > ha-icon-button,
        .row.fixed > ha-icon-button:focus-within {
          opacity: 1;
        }
      }
      .row {
        display: grid;
        grid-template-columns: minmax(130px, 2fr) minmax(0, 3fr) 40px;
        gap: 8px;
        align-items: center;
        margin-top: 8px;
      }
      .row.fixed {
        margin-inline: -8px;
        padding: 0 8px;
        border-radius: 8px;
        cursor: pointer;
      }
      .row.fixed:hover {
        background: var(--secondary-background-color);
      }
      .more {
        margin-top: 8px;
      }
      .row.set .variable > span:first-child {
        font-weight: 600;
      }
      .cells,
      .given {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .given > span {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      /* The width of the button there is not, so that every field is as wide. */
      .no-choices {
        flex: none;
        width: 40px;
      }
      ha-alert .bar {
        margin-top: 8px;
      }
      @media (max-width: 600px) {
        .row {
          grid-template-columns: minmax(0, 1fr) 40px;
        }
        .row > .cells,
        .row > .given,
        .row.fixed > .dim {
          grid-area: 2 / 1 / 3 / 3;
        }
        .row {
          margin-top: 16px;
        }
      }
      .mode {
        flex: none;
        width: 36px;
        font-size: 12px;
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
      .cell {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
      }
      .cell ha-input {
        flex: 1;
        min-width: 0;
      }
      /* The colour as it is, a variable's too; the browser's own picker opens from it. */
      .swatch {
        position: relative;
        flex: none;
        width: 32px;
        height: 32px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        overflow: hidden;
      }
      .swatch:focus-within {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .swatch > * {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
      }
      .swatch input {
        padding: 0;
        opacity: 0;
        cursor: pointer;
      }
      /* As the look under an add-on has it. */
      .cell ha-input {
        --wa-form-control-placeholder-color: var(--secondary-text-color);
      }
      .swatch.given {
        border-style: dashed;
      }
      /* Nothing set: a line across, as a colour would read as a value. */
      .swatch.unset {
        background: linear-gradient(
          to top right,
          transparent calc(50% - 1px),
          var(--secondary-text-color) calc(50% - 1px) calc(50% + 1px),
          transparent calc(50% + 1px)
        );
      }
      .theme.first {
        border-style: dashed;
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
      .over {
        display: flex;
        align-items: center;
        gap: 12px;
        margin-top: 12px;
        cursor: pointer;
      }
      .over .dim {
        display: block;
        font-size: 12px;
      }
    `,
  ];

  /** Settings that had a value while this draft was open: one emptied stays in the list. */
  private kept = new Set<string>();

  constructor() {
    super();
    this.busy = false;
    this.onTop = [];
    this.search = "";
    const listed = recall(LISTED);
    this.listed = LISTINGS.find(({ value }) => value === listed)?.value ?? "set";
    this.cards = {};
    this.apart = [];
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
      text: `The changes to ${this.draft?.name ?? this.draft?.theme} are lost.`,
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
      ${this.problem ? note("error", this.problem) : nothing} ${this.lists(ids)}
      ${this.chosen !== undefined || this.draft ? this.editor() : nothing}`;
  }

  /** A theme used everywhere that is no longer there: its cards have what is left, Tile without a look. */
  private gone() {
    const { missing_themes: gone = [] } = this.snapshot;
    if (!gone.length) return nothing;
    const { look, addOns } = globalThemes(this.snapshot);
    const names = gone.join(" and ");
    return note(
      "warning",
      html`<p>
          ${gone.length > 1 ? `The themes ${names} were` : `The theme ${names} was`} used
          everywhere, but ${gone.length > 1 ? "they no longer exist" : "it no longer exists"}.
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
    const own = addOns.some((id) => this.themes[id]!.origin !== "shipped");
    return html`<h2 class="kind">Looks</h2>
      <p class="dim">Each is a whole look: it replaces the theme a card already has.</p>
      ${list(looks)}
      <h2 class="kind">Add-ons</h2>
      <p class="dim">
        Your own changes, kept whichever look you choose. Each sets a few things on top of the look,
        and any number can be on at once.
      </p>
      <div class="list" role="list">
        ${addOns.map((id) => this.item(id))}
        ${
          own
            ? nothing
            : html`<div class="theme first" role="listitem">
                <strong>Make your first</strong>
                <span class="dim"
                  >Set your own corners, colours or text sizes once, then change looks as you like:
                  they stay.</span
                >
                <span class="bar">${this.newAddOn("plain")}</span>
              </div>`
        }
      </div>`;
  }

  private item(id: string) {
    const { look, addOns } = globalThemes(this.snapshot);
    const entry = this.themes[id]!;
    const { problem } = readTheme(this.snapshot, id);
    const about = (entry.definition as { description?: unknown } | undefined)?.description;
    // A new look takes the selected one's place in the preview, so that one is not marked.
    const selected = isAddOn(entry)
      ? // One that is on everywhere is on every card, so it is never shown as left out.
        addOns.includes(id) || this.onTop.includes(id)
      : id === this.over && !(this.isNew && !this.draft?.add_on);
    return html`<div class="theme ${selected ? "open" : ""}" role="listitem" data-id=${id}>
      <button class="name" aria-pressed=${selected} @click=${() => this.press(id)}>
        ${this.label(id)}
      </button>
      ${typeof about === "string" ? html`<span class="dim">${about}</span>` : nothing}
      ${problem ? nothing : this.sample(id)}
      ${problem ? html`<span class="dim" role="alert">${problem}</span>` : nothing}
      ${ORIGIN[entry.origin] ? html`<span class="tag">${ORIGIN[entry.origin]}</span>` : nothing}
      <span class="bar">
        ${
          isAddOn(entry)
            ? html`<label class="everywhere">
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
                <span>On everywhere<span class="spoken">: ${this.label(id)}</span></span>
              </label>`
            : look === id
              ? html`<span class="in-use" tabindex="-1"
                  ><ha-icon icon="mdi:check-circle"></ha-icon>In use</span
                >`
              : html`<ha-button
                  appearance="plain"
                  ?disabled=${this.busy || Boolean(problem)}
                  title="Use it for every tangram card"
                  @click=${async () => {
                    await this.setGlobal(id, addOns);
                    await this.updateComplete;
                    // The button is gone, with the focus: what took its place gets it.
                    this.renderRoot.querySelector<HTMLElement>(".in-use")?.focus();
                  }}
                >
                  Use everywhere<span class="spoken">: ${this.label(id)}</span>
                </ha-button>`
        }
      </span>
    </div>`;
  }

  /**
   * A new add-on over the selected look: empty, or with the one value that is to be changed, whose
   * field gets the focus.
   */
  private async startAddOn(name?: string): Promise<void> {
    if (!(await this.leave())) return;
    const look = this.over ? readTheme(this.snapshot, this.over).theme : undefined;
    const value = name && look?.values?.[name];
    const modes = name && look && setApart(look, name) ? look.modes : undefined;
    const only = (values: Record<string, string> | undefined) =>
      name && values?.[name] !== undefined ? { [name]: values[name] } : undefined;
    const [light, dark] = [only(modes?.light), only(modes?.dark)];
    this.begin({
      theme: unique("my_changes", Object.keys(this.themes)),
      name: "My changes",
      add_on: true,
      ...(name && value !== undefined && { values: { [name]: value } }),
      ...((light || dark) && { modes: { ...(light && { light }), ...(dark && { dark }) } }),
    } as Theme);
    // The lines of the look stay, now to be filled in, until the listing is chosen again.
    if (look) this.kept = namesSet(look);
    await this.updateComplete;
    if (name) await this.goTo(name, "Both");
    else this.renderRoot.querySelector(".editor")?.scrollIntoView({ block: "start" });
  }

  /** Changes a setting of a theme that is not changed here: a look's in an add-on, an add-on's in a copy. */
  private async change(theme: Theme, name: string): Promise<void> {
    if (!theme.add_on) return this.startAddOn(name);
    await this.start(this.chosen);
    if (this.isNew) await this.goTo(name, "Both");
  }

  /** Shows a variable's field, whatever hides it, and puts the focus in it. */
  private async goTo(name: string, column: string): Promise<void> {
    const group = THEME_GROUPS.find(({ variables }) => variables.includes(name));
    this.search = "";
    this.kept.add(name);
    if (group && this.listedIn(group.label) === "none")
      this.cards = { ...this.cards, [group.label]: "set" };
    await this.updateComplete;
    const field = [...this.renderRoot.querySelectorAll<HTMLElement>(".cell ha-input")].find(
      (one) =>
        (one as HTMLElement & { accessibleLabel?: string }).accessibleLabel ===
        `--tangram-${name}, ${column}`,
    );
    field?.scrollIntoView({ block: "center" });
    field?.focus();
  }

  private begin(draft: Theme): void {
    this.chosen = undefined;
    this.draft = draft;
    this.base = { theme: draft };
    this.restored = false;
    this.problem = undefined;
    this.afresh();
  }

  /** The settings as they are first shown for a theme. */
  private afresh(): void {
    this.search = "";
    this.apart = [];
    this.kept = new Set();
    this.choosing = undefined;
  }

  /** A new theme, or a copy of one. */
  private async start(from?: string): Promise<void> {
    if (!(await this.leave())) return;
    const taken = Object.keys(this.themes);
    const base = from ? readTheme(this.snapshot, from).theme : undefined;
    const { id, name } = from
      ? copyName(from, base?.name ?? from, taken)
      : { id: unique("my_theme", taken), name: "My theme" };
    this.begin({ ...base, theme: id, name } as Theme);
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
        const { chosen, draft, base } = this;
        sessionStorage.setItem(KEPT, JSON.stringify({ chosen, draft, base }));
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
        draft: Theme;
        base: Base;
      } | null;
      if (!kept) return;
      this.chosen = kept.chosen;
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
    if (entry && entry.revision !== this.base?.revision) this.load(this.chosen!);
    else if (!entry && before?.themes?.[this.chosen!]) {
      this.chosen = undefined;
      this.draft = undefined;
    }
  }

  /** Marks a theme as selected: a look in place of the last one, an add-on beside the others. */
  private select(id: string): void {
    if (!isAddOn(this.themes[id])) this.over = id;
    else if (!this.onTop.includes(id)) this.onTop = [...this.onTop, id];
  }

  /**
   * A press on a theme's tile selects it; on a selected add-on's, it takes it off again, but for one
   * that is on everywhere: only its switch does.
   */
  private async press(id: string): Promise<void> {
    // An add-on being changed stays open: the look goes under it.
    if (this.draft?.add_on && (this.isNew || this.touched) && !isAddOn(this.themes[id])) {
      this.over = id;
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

  private open(id: string): void {
    this.problem = undefined;
    if (this.chosen === id) return;
    this.chosen = id;
    this.select(id);
    this.load(id);
  }

  /** Starts the draft from the theme as it is saved now; only a Studio theme has one. */
  private load(id: string): void {
    const entry = this.themes[id];
    const { theme } = readTheme(this.snapshot, id);
    this.draft = entry?.origin === "studio" ? theme : undefined;
    this.base = this.draft && { revision: entry?.revision, theme: this.draft };
    this.restored = false;
    this.afresh();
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
            <ha-button appearance="plain" @click=${() => this.load(this.chosen!)}>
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

  private newAddOn(appearance: "filled" | "plain" | "accent") {
    return html`<ha-button
      appearance=${appearance}
      ?disabled=${this.busy}
      @click=${() => this.startAddOn()}
    >
      <ha-icon slot="start" icon="mdi:layers-plus"></ha-icon>New add-on
    </ha-button>`;
  }

  private newButton() {
    return html`<ha-button appearance="plain" ?disabled=${this.busy} @click=${() => this.start()}>
      <ha-icon slot="start" icon="mdi:plus"></ha-icon>New theme
    </ha-button>`;
  }

  private editor() {
    const theme = this.shown;
    const entry = this.chosen ? this.themes[this.chosen] : undefined;
    // One that cannot be read says so in the list; a new one can still be made.
    if (!theme)
      return html`<div class="bar" style="margin-top: 12px">
        ${this.newAddOn("accent")} ${this.newButton()}
      </div>`;
    const editable = this.draft !== undefined;
    const dirty = this.isNew || this.touched;
    const checked = themeSchema.safeParse(this.draft ?? theme);
    const error = checked.success
      ? undefined
      : checked.error.issues.map((i) => [...i.path, i.message].join(": ")).join("; ");
    return html`<div class="editor">
      <div>
        <h2>
          ${this.isNew ? (theme.add_on ? "New add-on" : "New theme") : this.label(this.chosen!)}
        </h2>
        ${this.meanwhile()}
        ${
          this.isNew
            ? nothing
            : html`<p class="dim">
                In YAML: <code>theme: ${this.chosen}</code>${
                  entry?.origin === "file"
                    ? html`, from the file <code>${entry.file}</code>`
                    : nothing
                }
              </p>`
        }
        ${
          editable
            ? html`<div class="bar" style="margin-top: 12px">
                ${
                  this.isNew
                    ? html`<ha-input
                        label="Id"
                        .value=${live(theme.theme)}
                        @input=${(event: Event) =>
                          (this.draft = {
                            ...theme,
                            theme: (event.target as HTMLInputElement).value,
                          })}
                      ></ha-input>`
                    : nothing
                }
                <ha-input
                  class="grow"
                  label="Name"
                  .value=${live(theme.name ?? "")}
                  @input=${(event: Event) =>
                    (this.draft = { ...theme, name: (event.target as HTMLInputElement).value })}
                ></ha-input>
              </div>`
            : nothing
        }
        <div class="bar" style="margin-top: 12px">
          ${
            editable
              ? html`<ha-button
                    ?disabled=${!dirty || this.busy || Boolean(error)}
                    @click=${() => this.save()}
                  >
                    Save
                  </ha-button>
                  <ha-button
                    appearance="plain"
                    ?disabled=${this.busy}
                    @click=${() => {
                      if (this.isNew) this.draft = undefined;
                      else this.load(this.chosen!);
                    }}
                  >
                    ${this.isNew ? "Cancel" : "Discard"}
                  </ha-button>`
              : nothing
          }
          ${
            this.isNew
              ? nothing
              : html`${this.newAddOn(editable || theme.add_on ? "plain" : "accent")}
                  ${this.newButton()}
                  <ha-button
                    appearance=${!editable && theme.add_on ? "accent" : "plain"}
                    ?disabled=${this.busy}
                    @click=${() => this.start(this.chosen)}
                  >
                    <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Duplicate
                  </ha-button>`
          }
          ${
            entry?.origin === "studio"
              ? html`<ha-button
                  variant="danger"
                  appearance="plain"
                  ?disabled=${this.busy}
                  @click=${() => this.deleteChosen()}
                >
                  <ha-icon slot="start" icon="mdi:delete-outline"></ha-icon>Delete
                </ha-button>`
              : nothing
          }
        </div>
        ${editable ? this.kind(theme) : nothing}
        ${error && editable ? note("error", error) : nothing} ${this.settings(theme, editable)}
      </div>
      ${this.previews(theme)}
    </div>`;
  }

  /** Which kind of theme it is; a whole look can be cut down to what makes it different. */
  private kind(theme: Theme) {
    const looks = themeIds(this.themes).filter(
      (id) => id !== this.chosen && !isAddOn(this.themes[id]),
    );
    return html`<label class="over">
        <ha-switch
          .checked=${live(theme.add_on === true)}
          @change=${(event: Event) =>
            (this.draft = withAddOn(theme, (event.target as HTMLInputElement).checked))}
        ></ha-switch>
        <span>
          Goes on top of another theme
          <span class="dim"
            >${
              theme.add_on
                ? "An add-on: what it leaves empty stays as the card's theme has it."
                : "A look: what it leaves empty goes back to its default."
            }</span
          >
        </span>
      </label>
      ${
        theme.add_on || !namesSet(theme).size
          ? nothing
          : html`<div class="bar">
              ${menuButton(
                "Turn it into an add-on",
                "Turn it into an add-on",
                230,
                looks.map((id) => ({
                  value: id,
                  label: `Keep what differs from ${this.label(id)}`,
                })),
                (id) => {
                  const look = readTheme(this.snapshot, id).theme;
                  if (!look) return;
                  this.draft = differing(theme, look);
                  this.over = id;
                },
                "mdi:layers-plus",
              )}
            </div>`
      }`;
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
    this.kept = new Set(this.draft && namesSet(this.draft));
    remember(LISTED, listed);
  }

  /** The same for one group. */
  private listIn({ label, variables }: (typeof THEME_GROUPS)[number], listed: Listed): void {
    this.cards = { ...this.cards, [label]: listed };
    const set = this.draft && namesSet(this.draft);
    for (const name of variables) if (!set?.has(name)) this.kept.delete(name);
  }

  /** Every setting, in groups that open: all of them, none, or those with a value. */
  private settings(theme: Theme, editable: boolean) {
    const wanted = this.search
      .trim()
      .toLowerCase()
      .replace(/^--tangram-/, "");
    const set = namesSet(theme);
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
          (name) => set.has(name) || (editable && this.kept.has(name)),
        );
        const names = wanted
          ? variables.filter((name) => found(name, label))
          : listed === "all"
            ? variables
            : listed === "set"
              ? given
              : [];
        const count = variables.filter((name) => set.has(name)).length;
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
            <span class="dim">${count ? `${count} set` : ""}</span>
          </summary>
          ${names.map((name) =>
            editable ? this.row(theme, name) : this.fixedRow(theme, name, set.has(name)),
          )}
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

  /** A setting of a theme that cannot be changed here. */
  private fixedRow(theme: Theme, name: string, set: boolean) {
    const values = COLUMNS.map(({ column, label: mode }) => {
      const value = valueAt(theme, column, name);
      if (!value) return nothing;
      const dot = isColorVariable(name)
        ? html`<i class="dot" style=${styleMap({ background: value })}></i>`
        : nothing;
      return html`<span
        >${dot}<code>${value}</code>${
          column === "values" ? nothing : html`<span class="dim">${mode}</span>`
        }</span
      >`;
    });
    return html`<div class="row fixed" @click=${() => void this.change(theme, name)}>
      ${this.named(name)}
      ${
        set
          ? html`<span class="given">${values}</span>`
          : html`<span class="dim"
              >${theme.add_on ? "As the look has it" : THEME_DEFAULTS[name]}</span
            >`
      }
      ${
        // For the keyboard, and to say what a press on the line does.
        iconButton(
          "mdi:pencil-outline",
          `Change ${labelOf(name)} in ${theme.add_on ? "a copy" : "an add-on"}`,
          () => void this.change(theme, name),
        )
      }
    </div>`;
  }

  private named(name: string, below: unknown = nothing) {
    return html`<span class="variable">
      <span>${labelOf(name)}</span>
      <code class="dim">--tangram-${name}</code>
      ${below}
    </span>`;
  }

  /** The selected look, under an add-on: what it sets stands in the fields the add-on leaves empty. */
  private under(theme: Theme): Theme | undefined {
    return theme.add_on && this.over ? readTheme(this.snapshot, this.over).theme : undefined;
  }

  /** What a setting is when the theme leaves it alone, in words. */
  private without(theme: Theme, name: string, apart: boolean): string {
    const look = this.under(theme);
    if (!look || !namesSet(look).has(name)) return `Default: ${THEME_DEFAULTS[name]}`;
    const own = valueAt(theme, "values", name) !== "";
    // What the fields show already is not said again.
    const values = COLUMNS.flatMap(({ column, label }) => {
      const value = valueAt(look, column, name);
      const seen = !own && !valueAt(theme, column, name) && (apart || column === "values");
      return value && !seen ? [column === "values" ? value : `${value} (${label})`] : [];
    });
    const said = values.length ? `: ${values.join(", ")}` : "";
    return `${own ? "" : "From "}${this.label(this.over!)}${said}`;
  }

  private row(theme: Theme, name: string) {
    const problem = COLUMNS.map(({ column }) =>
      valueProblem(name, valueAt(theme, column, name)),
    ).find(Boolean);
    const has = setApart(theme, name);
    const apart = has || this.apart.includes(name);
    return html`<div class="row ${namesSet(theme).has(name) ? "set" : ""}">
      ${this.named(
        name,
        // In the place of the default, so nothing below it moves.
        problem
          ? html`<span class="wrong" role="alert">${problem}</span>`
          : html`<span class="dim">${this.without(theme, name, apart)}</span>`,
      )}
      <span class="cells">
        ${COLUMNS.filter(({ column }) => apart || column === "values").map(({ column, label }) =>
          this.cell(theme, column, label, name, apart),
        )}
      </span>
      ${iconButton(
        "mdi:theme-light-dark",
        apart
          ? `${labelOf(name)}: one for light and dark`
          : `${labelOf(name)}: light and dark apart`,
        () => {
          this.apart = apart ? this.apart.filter((one) => one !== name) : [...this.apart, name];
        },
        // Its values for one mode are taken away in their fields, not by folding them.
        has,
      )}
    </div>`;
  }

  private cell(theme: Theme, column: Column, label: string, name: string, apart: boolean) {
    const value = valueAt(theme, column, name);
    const look = this.under(theme);
    // One value for both modes is in place of all that the look has.
    const over = column !== "values" && valueAt(theme, "values", name);
    const given = look && !over ? valueAt(look, column, name) : undefined;
    const shown = value || given;
    const set = (text: string) => {
      this.draft = withValue(this.draft!, column, name, text);
    };
    const choices = choicesFor(name);
    const id = `${name}, ${column}`;
    const what = `${labelOf(name)}, ${label}`;
    const ready = () => (this.choosing = id);
    return html`<span class="cell">
      ${apart ? html`<span class="mode dim">${label}</span>` : nothing}
      ${
        isColorVariable(name)
          ? html`<span class="swatch ${value ? "" : given ? "given" : "unset"}">
              <i style=${styleMap({ background: shown || "none" })}></i>
              <input
                type="color"
                title=${shown || "Pick a colour"}
                aria-label="Pick --tangram-${name}, ${label}"
                .value=${live(asHex(shown ?? "") ?? "#000000")}
                @input=${(event: Event) => set((event.target as HTMLInputElement).value)}
              />
            </span>`
          : nothing
      }
      <ha-input
        appearance="outlined"
        .accessibleLabel=${`--tangram-${name}, ${label}`}
        .invalid=${valueProblem(name, value) !== undefined}
        .placeholder=${given ?? ""}
        .value=${typed(value)}
        @change=${(event: Event) => set((event.target as HTMLInputElement).value)}
      ></ha-input>
      ${
        choices.length
          ? html`<ha-dropdown
              placement="bottom-end"
              @pointerenter=${ready}
              @focusin=${ready}
              @wa-select=${(event: CustomEvent<{ item?: { value?: string } }>) => {
                event.stopPropagation();
                const text = event.detail.item?.value;
                if (text !== undefined) set(text);
              }}
            >
              <ha-icon-button slot="trigger" .label=${`Values for ${what}`} title="Choose a value">
                <ha-icon icon="mdi:chevron-down"></ha-icon>
              </ha-icon-button>
              ${
                this.choosing === id
                  ? html`<ha-dropdown-item .value=${""}>
                        <ha-icon slot="icon" icon=${value ? "mdi:blank" : "mdi:check"}></ha-icon>Not
                        set
                      </ha-dropdown-item>
                      ${choices.map(
                        (choice) =>
                          html`<ha-dropdown-item .value=${choice.value}>
                            ${
                              choice.swatch
                                ? html`<i
                                    slot="icon"
                                    class="dot"
                                    style=${styleMap({ background: choice.value })}
                                  ></i>`
                                : html`<ha-icon
                                    slot="icon"
                                    icon=${choice.value === value ? "mdi:check" : "mdi:blank"}
                                  ></ha-icon>`
                            }${choice.label}${
                              choice.label === choice.value || choice.swatch
                                ? nothing
                                : html` <span class="dim">${choice.value}</span>`
                            }
                          </ha-dropdown-item>`,
                      )}`
                  : nothing
              }
            </ha-dropdown>`
          : html`<span class="no-choices"></span>`
      }
    </span>`;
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
    const others = [...new Set([...addOns, ...this.onTop])].filter((id) => id !== this.chosen);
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
    const draft = this.draft;
    if (!draft) return;
    const [wrong] = valueProblems(draft);
    if (wrong) {
      await this.goTo(wrong.name, COLUMNS.find((c) => c.column === wrong.column)!.label);
      return;
    }
    this.busy = true;
    try {
      const from = this.isNew ? undefined : this.base?.revision;
      const revision = await saveTheme(this.hass, draft as never, from);
      this.base = { revision, theme: draft };
      this.restored = false;
      this.chosen = draft.theme;
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }

  private async deleteChosen(): Promise<void> {
    const id = this.chosen;
    const entry = id ? this.themes[id] : undefined;
    if (!id || !entry) return;
    const sure = await ask({
      title: `Delete ${this.label(id)}?`,
      text: "Cards that name this theme will say it is missing.",
      yes: "Delete",
      danger: true,
    });
    if (!sure) return;
    this.busy = true;
    try {
      await deleteTheme(this.hass, id, entry.revision ?? "");
      if (this.over === id) this.over = undefined;
      this.onTop = this.onTop.filter((one) => one !== id);
      this.chosen = undefined;
      this.draft = undefined;
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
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
          `${this.together(look, addOns)} is used everywhere now.`,
          "Undo",
          () => void this.setGlobal(before.look, before.addOns, true),
          10_000,
        );
      // A look now in use is the one shown, unless something else is being made or changed.
      if (look !== before.look && !this.isNew && !this.touched) this.open(look);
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
