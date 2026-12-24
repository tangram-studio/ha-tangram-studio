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
import { typed } from "./typed";
import { docsLink, note, toggle, ui } from "./ui";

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
      fieldset {
        margin: 12px 0 0;
        padding: 8px 12px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
      }
      legend {
        padding: 0 4px;
        font-weight: 500;
      }
      .row {
        display: grid;
        grid-template-columns: minmax(150px, 1fr) repeat(3, minmax(0, 1fr));
        gap: 8px;
        align-items: center;
        margin-top: 8px;
      }
      .row.head {
        font-size: 12px;
        color: var(--secondary-text-color);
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
        gap: 4px;
        min-width: 0;
      }
      .cell ha-input {
        flex: 1;
        min-width: 0;
      }
      /* The browser's own colour picker, drawn as a swatch beside the value. */
      .cell input[type="color"] {
        flex: none;
        align-self: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: none;
        cursor: pointer;
      }
      .cell input[type="color"]::-webkit-color-swatch-wrapper {
        padding: 0;
      }
      .cell input[type="color"]::-webkit-color-swatch {
        border: none;
        border-radius: 8px;
      }
      /* Nothing set: the picker's black would read as a value. */
      .cell input[type="color"].unset {
        opacity: 0.25;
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
      .over.fixed {
        cursor: default;
      }
      .over .dim {
        display: block;
        font-size: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.busy = false;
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
    if (!addOns.length) return list(ids);
    return html`<h2 class="kind">Looks</h2>
      <p class="dim">Each is a whole look: it replaces the theme a card already has.</p>
      ${list(ids.filter((id) => !addOns.includes(id)))}
      <h2 class="kind">Add-ons</h2>
      <p class="dim">
        Each changes a few things, on top of the look. Switched on, it stays on whichever look is
        used, on cards with a theme of their own too.
      </p>
      ${list(addOns)}`;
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

  /** A new theme, or a copy of one. */
  private async start(from?: string): Promise<void> {
    if (!(await this.leave())) return;
    const taken = Object.keys(this.themes);
    const base = from ? readTheme(this.snapshot, from).theme : undefined;
    const { id, name } = from
      ? copyName(from, base?.name ?? from, taken)
      : { id: unique("my_theme", taken), name: "My theme" };
    this.chosen = undefined;
    this.draft = {
      ...base,
      theme: id,
      name,
    } as Theme;
    this.base = { theme: this.draft };
    this.restored = false;
    this.problem = undefined;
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

  private newButton() {
    return html`<ha-button appearance="plain" ?disabled=${this.busy} @click=${() => this.start()}>
      <ha-icon slot="start" icon="mdi:plus"></ha-icon>New theme
    </ha-button>`;
  }

  private editor() {
    const theme = this.shown;
    const entry = this.chosen ? this.themes[this.chosen] : undefined;
    // One that cannot be read says so in the list; a new one can still be made.
    if (!theme) return html`<div class="bar" style="margin-top: 12px">${this.newButton()}</div>`;
    const editable = this.draft !== undefined;
    const dirty = this.isNew || this.touched;
    const checked = themeSchema.safeParse(this.draft ?? theme);
    const error = checked.success
      ? undefined
      : checked.error.issues.map((i) => [...i.path, i.message].join(": ")).join("; ");
    return html`<div class="editor">
      <div>
        <h2>${this.isNew ? "New theme" : this.label(this.chosen!)}</h2>
        ${this.meanwhile()}
        ${this.isNew ? nothing : html`<p class="dim">In YAML: <code>theme: ${this.chosen}</code></p>`}
        ${
          editable
            ? nothing
            : note(
                "info",
                html`${
                  entry?.origin === "shipped"
                    ? "Ships with Tangram Studio, so it is not changed here."
                    : html`This theme is in the file <strong>${entry?.file}</strong>; change it
                        there.`
                }
                Duplicate it to make your own.`,
              )
        }
        <div class="bar" style="margin-top: 12px">
          ${
            this.isNew
              ? html`<ha-input
                  label="Id"
                  .value=${live(theme.theme)}
                  @input=${(event: Event) =>
                    (this.draft = { ...theme, theme: (event.target as HTMLInputElement).value })}
                ></ha-input>`
              : nothing
          }
          <ha-input
            class="grow"
            label="Name"
            ?readonly=${!editable}
            .value=${live(theme.name ?? "")}
            @input=${(event: Event) =>
              (this.draft = { ...theme, name: (event.target as HTMLInputElement).value })}
          ></ha-input>
        </div>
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
              : html`<ha-button
                    appearance="plain"
                    ?disabled=${this.busy}
                    @click=${() => this.start(this.chosen)}
                  >
                    <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Duplicate
                  </ha-button>
                  ${this.newButton()}`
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
        <label class="over ${editable ? "" : "fixed"}">
          <ha-switch
            .checked=${live(theme.add_on === true)}
            ?disabled=${!editable}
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
        ${error && editable ? note("error", error) : nothing}
        ${THEME_GROUPS.map(
          ({ label, variables }) =>
            html`<fieldset>
              <legend>${label}</legend>
              <div class="row head" aria-hidden="true">
                <span>Variable</span>
                ${COLUMNS.map(({ label: column }) => html`<span>${column}</span>`)}
              </div>
              ${variables.map((name) => this.row(theme, name, editable))}
            </fieldset>`,
        )}
      </div>
      ${this.previews(theme)}
    </div>`;
  }

  private row(theme: Theme, name: string, editable: boolean) {
    const problem = COLUMNS.map(({ column }) =>
      valueProblem(name, valueAt(theme, column, name)),
    ).find(Boolean);
    return html`<div class="row">
      <span class="variable">
        <span>${labelOf(name)}</span>
        <code class="dim">--tangram-${name}</code>
        ${
          // In the place of the default, so nothing below it moves.
          problem
            ? html`<span class="wrong" role="alert">${problem}</span>`
            : html`<span class="dim">Default: ${THEME_DEFAULTS[name]}</span>`
        }
      </span>
      ${COLUMNS.map(({ column, label }) => this.cell(theme, column, label, name, editable))}
    </div>`;
  }

  private cell(theme: Theme, column: Column, label: string, name: string, editable: boolean) {
    const value = valueAt(theme, column, name);
    const set = (text: string) => {
      this.draft = withValue(this.draft!, column, name, text);
    };
    return html`<span class="cell">
      <ha-input
        appearance="outlined"
        .accessibleLabel=${`--tangram-${name}, ${label}`}
        ?readonly=${!editable}
        .invalid=${valueProblem(name, value) !== undefined}
        .value=${typed(value)}
        @change=${(event: Event) => set((event.target as HTMLInputElement).value)}
      ></ha-input>
      ${
        isColorVariable(name) && editable
          ? html`<input
              type="color"
              class=${asHex(value) ? "" : "unset"}
              title=${asHex(value) ? value : "Pick a colour"}
              aria-label="Pick --tangram-${name}, ${label}"
              .value=${live(asHex(value) ?? "#000000")}
              @input=${(event: Event) => set((event.target as HTMLInputElement).value)}
            />`
          : nothing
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
    const dark = this.dark ?? themesOf(this.hass).darkMode === true;
    const { look } = globalThemes(this.snapshot);
    const over = this.over && this.themes[this.over] ? this.over : look;
    const under = isAddOn(this.themes[id]) ? over : id;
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
      ${samples.map(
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
      const name = `--tangram-${wrong.name}, ${COLUMNS.find((c) => c.column === wrong.column)!.label}`;
      const field = [...this.renderRoot.querySelectorAll<HTMLElement>(".cell ha-input")].find(
        (one) => (one as HTMLElement & { accessibleLabel?: string }).accessibleLabel === name,
      );
      field?.scrollIntoView({ block: "center" });
      field?.focus();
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
