import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import { same } from "../schema/same";
import type { Snapshot } from "../tangram/registry-client";
import {
  asThemeNames,
  globalThemes,
  isAddOn,
  readTheme,
  themeIds,
  themeLabel,
  themeLayer,
  themeSchema,
  themeVariables,
  variablesOf,
  type Theme,
  type ThemeEntry,
} from "../tangram/themes";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { notify } from "../ha/adapters/app-root";
import { deleteTheme, messageOf, saveTheme, setGlobalTheme } from "./backend";
import { copyName, slug, unique } from "./draft";
import { GALLERY, GALLERY_STATES } from "./theme-gallery";
import "./preview";
import {
  type Column,
  COLUMNS,
  changes,
  joined,
  takenApart,
  valueProblems,
  withValueOver,
} from "./theme-draft";
import { themesOf } from "./themes";
import { after, type MockAction, type Mocks } from "./mock";
import { ask } from "./dialog";
import { askTheme, type Answer } from "./theme-dialog";
import { galleryOf, sampleStyles, surroundings, themeSample } from "./theme-sample";
import "./settings-list";
import type { SettingsList } from "./settings-list";
import { docsLink, moreMenu, note, segments, switchByName, toggle, ui, type MenuItem } from "./ui";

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
    tab: { state: true },
    busy: { state: true },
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
  /** What the options show: the themes to choose from, or the values of the one chosen. */
  declare tab: "themes" | "values";
  declare busy: boolean;
  /** What the draft was started from. A save goes against it, never against a newer one. */
  private base: Base | undefined;
  /** Whether what was kept has been looked for, and whether it was there. */
  private looked = false;
  private restored = false;

  static override styles = [
    ui,
    sampleStyles,
    css`
      /* The Studio's two columns: what is made on the left, what is changed on the right. */
      :host {
        display: grid;
        grid-template-columns: minmax(0, min(470px, 45%)) minmax(0, 1fr);
        height: 100%;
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
      .stage,
      aside {
        display: flex;
        flex-direction: column;
        min-width: 0;
        min-height: 0;
      }
      .stage {
        border-inline-end: 1px solid var(--divider-color);
      }
      aside {
        background: var(--card-background-color);
        container-type: inline-size;
      }
      .stage > .top,
      aside > :not(.scroll) {
        margin-inline: 24px;
      }
      /* What is under the heading and the tabs scrolls by itself, so both stay in sight. */
      .scroll {
        flex: 1;
        min-height: 0;
        overflow: auto;
        overscroll-behavior: contain;
        padding: 12px 24px 32px;
      }
      .scroll[hidden] {
        display: none;
      }
      .scroll > p:first-child {
        margin-top: 0;
      }
      /* The heading of the settings: what is open and what to do with it, as high whichever
         buttons it has. */
      .top {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: none;
        height: 56px;
        margin-top: 8px;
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
      .notes > ha-alert {
        margin: 0 0 12px;
      }
      /* On a phone, the preview stays in sight over what is changed. */
      @media (max-width: 900px) {
        :host {
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: minmax(0, 2fr) minmax(0, 3fr);
        }
        .stage {
          border-inline-end: none;
          border-bottom: 1px solid var(--divider-color);
        }
        .stage > .top,
        aside > :not(.scroll) {
          margin-inline: 16px;
        }
        .scroll {
          padding-inline: 16px;
        }
      }
      ha-alert .bar {
        margin-top: 8px;
      }
      .dot {
        flex: none;
        display: inline-block;
        width: 20px;
        height: 20px;
        border: 1px solid var(--divider-color);
        border-radius: 50%;
      }
      .previews {
        display: flex;
        flex-direction: column;
        gap: 12px;
        background: var(--primary-background-color);
        color: var(--primary-text-color);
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
      h2.kind.first {
        margin-top: 16px;
      }
    `,
  ];

  /** The theme that was open when a new one was started from it. */
  private from: string | undefined;

  constructor() {
    super();
    this.busy = false;
    this.tab = "themes";
    this.onTop = [];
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
    // One that cannot be read says why in the list.
    const theme = this.shown ?? { theme: this.chosen ?? DEFAULT_LOOK };
    const editable = this.draft !== undefined;
    const checked = themeSchema.safeParse(theme);
    const wrong =
      editable && !checked.success
        ? checked.error.issues.map((i) => [...i.path, i.message].join(": ")).join("; ")
        : undefined;
    return html`${this.previews(theme)}
      <aside
        class="editor"
        aria-label="Options"
        @keydown=${(event: KeyboardEvent) => {
          if (event.key !== "Escape" || !editable || event.defaultPrevented) return;
          event.preventDefault();
          void this.cancel();
        }}
      >
        ${this.top(this.heading(theme), this.about(theme))}
        <div class="notes">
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
          ${this.meanwhile()} ${this.problem ? note("error", this.problem) : nothing}
          ${wrong ? note("error", wrong) : nothing}
        </div>
        ${segments(
          "Options",
          [
            { value: "themes", label: "Themes" },
            { value: "values", label: "Values" },
          ],
          this.tab,
          (tab) => (this.tab = tab),
        )}
        <div class="scroll" ?hidden=${this.tab !== "themes"}>${this.lists(ids)}</div>
        <div class="scroll values" ?hidden=${this.tab !== "values"}>${this.values(theme)}</div>
      </aside>`;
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
    return html`<p class="dim">
        A theme sets the look of every tangram card.
        ${docsLink("theming/#themes", "How themes combine")}
      </p>
      <h2 class="kind first">Looks</h2>
      <p class="dim">Each is a whole look: it replaces the theme a card already has.</p>
      ${list(looks)}
      <h2 class="kind">Add-ons</h2>
      <p class="dim">
        Each sets a few things on top of the look, and stays when you switch to another. To make
        your own, change any value under Values.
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
            ? html`<label
                class="applied"
                @click=${switchByName}
                title="On top of all your tangram cards"
              >
                <ha-switch
                  .checked=${live(addOns.includes(id))}
                  ?disabled=${this.busy || (Boolean(problem) && !addOns.includes(id))}
                  @change=${() => void this.apply(id, !addOns.includes(id))}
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
    this.tab = "values";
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
    this.settings?.forget(false);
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

  private get settings(): SettingsList | null {
    return this.renderRoot?.querySelector<SettingsList>("tgs-settings") ?? null;
  }

  /** Shows a variable's field, whatever hides it, and puts the focus in it. */
  private async goTo(name: string, mode: string): Promise<void> {
    this.tab = "values";
    await this.updateComplete;
    await this.settings?.goTo(name, mode);
  }

  /**
   * A look is always selected: the global one until another is. Its values are shown when no other
   * theme's are, a new theme's draft included.
   */
  protected override willUpdate(changed: PropertyValues): void {
    if (!this.looked) this.restore();
    else if (changed.has("snapshot") && this.chosen && !this.busy && !this.touched)
      this.follow(changed.get("snapshot") as Snapshot | undefined);
    if (changed.has("snapshot")) this.takenOff(changed.get("snapshot") as Snapshot | undefined);
    // Saving can make the open theme the other kind; it is selected as what it now is.
    if (this.chosen && this.themes[this.chosen]) this.select(this.chosen);
    if (this.onTop.some((id) => !isAddOn(this.themes[id])))
      this.onTop = this.onTop.filter((id) => isAddOn(this.themes[id]));
    if (!this.over || !this.themes[this.over] || isAddOn(this.themes[this.over])) {
      const { look } = globalThemes(this.snapshot);
      this.over = this.themes[look] ? look : Object.keys(this.themes)[0];
    }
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
      this.tab = "values";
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

  /** The switch of an add-on: changes to it that are not saved are asked about before it goes off. */
  private async apply(id: string, on: boolean): Promise<void> {
    if (!on && (this.chosen === id || this.from === id)) {
      if (!(await this.leave())) {
        // The switch as it is, not as it was pressed.
        this.requestUpdate();
        return;
      }
      if (this.over !== undefined) this.open(this.over);
    }
    const { look, addOns } = globalThemes(this.snapshot);
    const others = addOns.filter((one) => one !== id);
    await this.setGlobal(look, on ? [...others, id] : others);
  }

  /**
   * An add-on that is no longer applied is no longer selected, whatever took it off: its switch,
   * Undo or another page. Only one with changes that are not saved stays open.
   */
  private takenOff(before: Snapshot | undefined): void {
    if (!before) return;
    const { addOns } = globalThemes(this.snapshot);
    const gone = globalThemes(before).addOns.filter(
      (id) => !addOns.includes(id) && isAddOn(this.themes[id]),
    );
    for (const id of gone) {
      if (this.chosen === id || this.from === id) {
        if (this.touched) continue;
        if (this.over !== undefined) this.open(this.over);
      }
      this.onTop = this.onTop.filter((one) => one !== id);
    }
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
    this.settings?.forget(true);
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

  /** Every value of the theme shown, to look at or to change. */
  private values(theme: Theme) {
    return html`<tgs-settings
      .theme=${theme}
      .under=${this.under(theme)}
      .underName=${this.over ? this.label(this.over) : ""}
      .follows=${this.isNew}
      .over=${this.onTopOf(theme)}
      .editable=${this.draft !== undefined}
      @setting-set=${(event: CustomEvent<{ name: string; column: Column; text: string }>) => {
        const { name, column, text } = event.detail;
        this.draft = withValueOver(this.draft!, this.under(this.draft!), column, name, text);
      }}
      @setting-change=${(event: CustomEvent<{ name: string; mode: string }>) =>
        void this.change(event.detail.name, event.detail.mode)}
    ></tgs-settings>`;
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
    const press = this.tab === "values" ? "Press any value to change it" : "Shown in the preview";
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
              ?disabled=${this.busy || !this.shown}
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
          { value: "edit", label: "Edit", icon: "mdi:pencil-outline" },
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
    if (action === "edit") {
      this.open(id);
      this.edit();
      await this.focusOn(".cancel");
      return;
    }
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

  /** The selected look, under an add-on: what it sets stands in the fields the add-on leaves empty. */
  private under(theme: Theme): Theme | undefined {
    return theme.add_on && this.over ? readTheme(this.snapshot, this.over).theme : undefined;
  }

  /** The add-ons on top of a look: those in use, and those selected with it. */
  private onTopOf(theme: Theme): { name: string; theme: Theme }[] {
    if (theme.add_on) return NOTHING_ON_TOP;
    const { addOns } = globalThemes(this.snapshot);
    return [...new Set([...addOns, ...this.onTop])].flatMap((id) => {
      const { theme: one } = readTheme(this.snapshot, id);
      return one ? [{ name: this.label(id), theme: one }] : [];
    });
  }

  /** Themes together, in words: the look and what is on top of it. */
  private together(look: string, addOns: string[]): string {
    return [look, ...addOns].map((id) => this.label(id)).join(" + ");
  }

  /** Two small cards in a theme; an add-on's over the selected look, as the preview. */
  private sample(id: string) {
    const { look } = globalThemes(this.snapshot);
    const over = this.over && this.themes[this.over] ? this.over : look;
    return themeSample(
      this.hass,
      this.snapshot,
      isAddOn(this.themes[id]) ? [over, id] : [id],
      this.dark ?? themesOf(this.hass).darkMode === true,
      2,
    );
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
    const variables = surroundings(this.hass, layers, dark);
    const said = `In ${dark ? "dark" : "light"} mode${beside}`;
    return html`<div class="stage">
      <div class="top">
        <div class="grow">
          <h2>Preview</h2>
          <div class="dim" title=${said}>${said}</div>
        </div>
        ${(["light", "dark"] as const).map((mode) =>
          toggle(mode === "dark" ? "Dark" : "Light", dark === (mode === "dark"), () => {
            this.dark = mode === "dark";
          }),
        )}
      </div>
      <div class="scroll previews ${seeThrough ? "picture" : ""}" style=${styleMap(variables)}>
        ${galleryOf(this.snapshot.tangrams).instances.map(
          (instance, index) =>
            html`<figure>
              <figcaption class="dim">
                ${GALLERY[index]!.title}${GALLERY[index]!.note ? `. ${GALLERY[index]!.note}` : ""}
              </figcaption>
              <tgs-studio-preview
                quiet
                demo
                .hass=${this.hass}
                .tangrams=${galleryOf(this.snapshot.tangrams).tangrams}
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
const NOTHING_ON_TOP: never[] = [];
customElements.define("tgs-themes-page", ThemesPage);
