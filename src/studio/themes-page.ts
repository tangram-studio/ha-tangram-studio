import { LitElement, css, html, nothing } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import type { Snapshot } from "../tangram/registry-client";
import {
  THEME_GROUPS,
  isColorVariable,
  readTheme,
  themeSchema,
  themeVariables,
  type Theme,
  type ThemeEntry,
} from "../tangram/themes";
import { deleteTheme, messageOf, saveTheme, setGlobalTheme } from "./backend";
import { unique } from "./draft";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import type { Tangrams } from "../tangram/resolve";
import "./preview";
import { COLUMNS, asHex, valueAt, withValue, type Column } from "./theme-draft";
import { baseVariables, lookVariables, pageVariables, themesOf } from "./themes";
import { after, type MockAction, type Mocks } from "./mock";
import { ui } from "./ui";

const ORIGIN: Record<ThemeEntry["origin"], string> = {
  shipped: "Standard",
  file: "File",
  studio: "Studio",
};

/** The themes of this library's: listed, chosen for everything, and made or changed here (S19). */
class ThemesPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    chosen: { state: true },
    draft: { state: true },
    dark: { state: true },
    states: { state: true },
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
  declare problem: string | undefined;
  declare busy: boolean;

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
      .theme .bar button {
        pointer-events: auto;
      }
      .theme .ids {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: auto;
      }
      .theme .in-use {
        display: inline-flex;
        align-items: center;
        height: 36px;
        padding: 0 12px;
        color: var(--primary-color);
        font-weight: 500;
      }
      .theme > button.name {
        justify-content: flex-start;
        height: auto;
        padding: 0;
        border: 0;
        background: none;
        font-weight: 500;
        text-align: start;
        white-space: normal;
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
      .row code {
        font-size: 12px;
        overflow-wrap: anywhere;
      }
      .cell {
        display: flex;
        gap: 4px;
        min-width: 0;
      }
      .cell input[type="text"] {
        flex: 1;
        min-width: 0;
        padding: 0 8px;
      }
      .cell input[type="color"] {
        flex: none;
        width: 36px;
        padding: 4px;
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
      .previews figure {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin: 0;
      }
      .previews figcaption {
        font-size: 12px;
      }
      label.field {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .note {
        margin-top: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.busy = false;
    this.states = GALLERY_STATES;
  }

  private get themes(): Record<string, ThemeEntry> {
    return this.snapshot.themes ?? {};
  }

  private label(id: string): string {
    const name = (this.themes[id]?.definition as { name?: unknown } | undefined)?.name;
    return typeof name === "string" && name ? name : id;
  }

  override render() {
    const ids = Object.keys(this.themes).sort(
      (a, b) =>
        Number(this.themes[b]!.origin === "shipped") -
          Number(this.themes[a]!.origin === "shipped") || a.localeCompare(b),
    );
    const global = this.snapshot.theme ?? null;
    const errors = this.snapshot.errors.filter(({ file }) => file.startsWith("themes/"));
    return html`<p class="dim">
        A theme sets the look of every tangram card: colours, sizes and corners. The global theme
        applies everywhere; a card's <code>theme:</code> option overrides it, and a Home Assistant
        theme that sets <code>--tangram-*</code> variables overrides the global one.
      </p>
      <div class="bar">
        <button class="primary" ?disabled=${this.busy} @click=${() => this.start()}>
          <ha-icon icon="mdi:plus"></ha-icon>New theme
        </button>
        <span class="grow"></span>
        <span>Global theme: <strong>${global ? this.label(global) : "none"}</strong></span>
        ${
          global
            ? html`<button ?disabled=${this.busy} @click=${() => this.setGlobal(null)}>
                Use none
              </button>`
            : nothing
        }
      </div>
      ${
        errors.length
          ? html`<div class="note error" role="alert">
              <ul>
                ${errors.map(({ file, message }) => html`<li><strong>${file}</strong>: ${message}</li>`)}
              </ul>
            </div>`
          : nothing
      }
      ${this.problem ? html`<div class="note error" role="alert">${this.problem}</div>` : nothing}
      <div class="list" role="list">${ids.map((id) => this.item(id, global === id))}</div>
      ${this.chosen !== undefined || this.draft ? this.editor() : nothing}`;
  }

  private item(id: string, isGlobal: boolean) {
    const entry = this.themes[id]!;
    const { problem } = readTheme(this.snapshot, id);
    const about = (entry.definition as { description?: unknown } | undefined)?.description;
    return html`<div class="theme ${this.chosen === id ? "open" : ""}" role="listitem">
      <button class="name" aria-pressed=${this.chosen === id} @click=${() => this.open(id)}>
        ${this.label(id)}
      </button>
      ${typeof about === "string" ? html`<span class="dim">${about}</span>` : nothing}
      ${problem ? html`<span class="dim" role="alert">${problem}</span>` : nothing}
      <span class="ids">
        <span class="tag">${ORIGIN[entry.origin]}</span>
        <code class="dim">${id}</code>
      </span>
      <span class="bar">
        ${
          isGlobal
            ? html`<span class="in-use">In use</span>`
            : html`<button
                ?disabled=${this.busy || Boolean(problem)}
                title="Use it for every tangram card"
                @click=${() => this.setGlobal(id)}
              >
                Use everywhere
              </button>`
        }
      </span>
    </div>`;
  }

  /** A new theme, or a copy of one. */
  private start(from?: string): void {
    const taken = Object.keys(this.themes);
    const base = from ? readTheme(this.snapshot, from).theme : undefined;
    const id = unique(from ? `my_${from.replace(/^my_/, "")}` : "my_theme", taken);
    this.chosen = undefined;
    this.draft = {
      ...base,
      theme: id,
      name: base ? `${base.name ?? from} (copy)` : "My theme",
    } as Theme;
    this.problem = undefined;
  }

  /**
   * A theme is always shown: the global one, or with none Default, which is then what applies.
   * Only a new theme's draft shows instead.
   */
  protected override willUpdate(): void {
    if (this.draft !== undefined || (this.chosen && this.themes[this.chosen])) return;
    const ids = Object.keys(this.themes);
    const global = this.snapshot.theme;
    const first =
      (global && this.themes[global] && global) ||
      (this.themes.default ? "default" : undefined) ||
      ids[0];
    if (first !== undefined) this.open(first);
  }

  private open(id: string): void {
    this.problem = undefined;
    if (this.chosen === id) return;
    this.chosen = id;
    const entry = this.themes[id]!;
    this.draft = entry.origin === "studio" ? readTheme(this.snapshot, id).theme : undefined;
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
    const entry = this.chosen ? this.themes[this.chosen] : undefined;
    if (!theme) return nothing;
    const editable = this.draft !== undefined;
    const saved = entry ? readTheme(this.snapshot, this.chosen!).theme : undefined;
    const dirty = this.isNew || JSON.stringify(this.draft) !== JSON.stringify(saved);
    const checked = themeSchema.safeParse(this.draft ?? theme);
    const error = checked.success
      ? undefined
      : checked.error.issues.map((i) => [...i.path, i.message].join(": ")).join("; ");
    return html`<div class="editor">
      <div>
        <h2>${this.isNew ? "New theme" : this.label(this.chosen!)}</h2>
        ${
          editable
            ? nothing
            : html`<div class="note">
                ${
                  entry?.origin === "shipped"
                    ? "This theme ships with Tangram Studio and is updated with it, so the Studio does not change it."
                    : html`This theme is in the file <strong>${entry?.file}</strong>; change it
                        there.`
                }
                Duplicate it to make your own.
              </div>`
        }
        <div class="bar" style="margin-top: 12px">
          ${
            this.isNew
              ? html`<label class="field">
                  Id
                  <input
                    .value=${live(theme.theme)}
                    @input=${(event: Event) =>
                      (this.draft = { ...theme, theme: (event.target as HTMLInputElement).value })}
                  />
                </label>`
              : nothing
          }
          <label class="field grow">
            Name
            <input
              ?disabled=${!editable}
              .value=${live(theme.name ?? "")}
              @input=${(event: Event) =>
                (this.draft = { ...theme, name: (event.target as HTMLInputElement).value })}
            />
          </label>
        </div>
        <div class="bar" style="margin-top: 12px">
          ${
            editable
              ? html`<button
                    class="primary"
                    ?disabled=${!dirty || this.busy || Boolean(error)}
                    @click=${() => this.save()}
                  >
                    Save
                  </button>
                  <button
                    ?disabled=${this.busy}
                    @click=${() => {
                      if (this.isNew) this.draft = undefined;
                      else this.draft = saved;
                    }}
                  >
                    ${this.isNew ? "Cancel" : "Discard changes"}
                  </button>`
              : nothing
          }
          ${
            this.isNew
              ? nothing
              : html`<button ?disabled=${this.busy} @click=${() => this.start(this.chosen)}>
                  <ha-icon icon="mdi:content-copy"></ha-icon>Duplicate
                </button>`
          }
          ${
            entry?.origin === "studio"
              ? html`<button
                  class="danger"
                  ?disabled=${this.busy}
                  @click=${() => this.deleteChosen()}
                >
                  Delete
                </button>`
              : nothing
          }
        </div>
        ${error && editable ? html`<div class="note error" role="alert">${error}</div>` : nothing}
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
    return html`<div class="row">
      <code>--tangram-${name}</code>
      ${COLUMNS.map(({ column, label }) => this.cell(theme, column, label, name, editable))}
    </div>`;
  }

  private cell(theme: Theme, column: Column, label: string, name: string, editable: boolean) {
    const value = valueAt(theme, column, name);
    const set = (text: string) => {
      this.draft = withValue(this.draft!, column, name, text);
    };
    return html`<span class="cell">
      <input
        type="text"
        aria-label="--tangram-${name}, ${label}"
        ?disabled=${!editable}
        .value=${live(value)}
        @change=${(event: Event) => set((event.target as HTMLInputElement).value)}
      />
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

  /** Parts that show every theme variable, drawn with the theme, as a card's `theme:` would. */
  private previews(theme: Theme) {
    const themes = themesOf(this.hass);
    const dark = this.dark ?? themes.darkMode === true;
    // Home Assistant's own colours for that mode under the theme's, as the editor's preview does:
    // a theme that leaves a colour to Home Assistant changes with the mode too.
    const variables = {
      ...lookVariables({ dark }, themes, baseVariables(), pageVariables()),
      ...themeVariables(theme, dark),
      background: "var(--primary-background-color)",
      color: "var(--primary-text-color)",
    };
    return html`<div class="look">
      <div class="bar">
        <h2 class="grow">Preview</h2>
        ${(["light", "dark"] as const).map(
          (mode) =>
            html`<button
              aria-pressed=${dark === (mode === "dark")}
              @click=${() => (this.dark = mode === "dark")}
            >
              ${mode === "dark" ? "Dark" : "Light"}
            </button>`,
        )}
      </div>
      <p class="dim">
        In ${dark ? "dark" : "light"} mode. The Studio's own colours are not changed.
      </p>
      <div class="previews" style=${styleMap(variables)}>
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
    const revision = this.isNew ? undefined : this.themes[this.chosen!]?.revision;
    this.busy = true;
    try {
      await saveTheme(this.hass, draft as never, revision);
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
    if (
      !window.confirm(
        `Delete the theme ${this.label(id)}? Cards that name it will say it is missing.`,
      )
    )
      return;
    this.busy = true;
    try {
      await deleteTheme(this.hass, id, entry.revision ?? "");
      this.chosen = undefined;
      this.draft = undefined;
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }

  private async setGlobal(id: string | null): Promise<void> {
    this.busy = true;
    try {
      await setGlobalTheme(this.hass, id);
      // The theme now in use is the one shown, unless a new one is being made.
      if (id && !this.isNew) this.open(id);
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }
}
customElements.define("tgs-themes-page", ThemesPage);
