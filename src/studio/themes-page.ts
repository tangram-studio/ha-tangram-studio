import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { live } from "lit/directives/live.js";
import type { Hass } from "../ha/types";
import { same } from "../schema/same";
import type { Snapshot } from "../tangram/registry-client";
import {
  asThemeNames,
  everyonesThemes,
  globalThemes,
  isAddOn,
  readTheme,
  themeIds,
  themeLabel,
  themeSchema,
  type Theme,
  type ThemeEntry,
} from "../tangram/themes";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { notify } from "../ha/adapters/app-root";
import {
  deleteTheme,
  importFrom,
  messageOf,
  navigate,
  saveTheme,
  setGlobalTheme,
  setThemePeople,
} from "./backend";
import { loadUsers, type User } from "../editor/conditions-editor";
import "./export-dialog";
import type { ThemeToShare } from "./export-dialog";
import { copyName, slug, unique, type Path } from "./draft";
import { GALLERY_STATES } from "./theme-gallery";
import {
  type Column,
  COLUMNS,
  changes,
  joined,
  takenApart,
  valueProblems,
  withValueOver,
} from "./theme-draft";
import { switchName } from "../editor/spoken";
import { themesOf } from "./themes";
import { after, type MockAction, type Mocks } from "./mock";
import { ask } from "./dialog";
import { MyCards, myCardsStyles } from "./my-cards";
import { panes } from "./panes";
import { recall, remember } from "./remembered";
import type { Root } from "./usage";
import { comeBack, setOut, type Left } from "./trip";
import { askTheme, type Answer } from "./theme-dialog";
import { galleryView, previewPane, sampleStyles, themeLook, themeSample } from "./theme-sample";
import "./piece-picker";
import type { PiecePicker, Picked } from "./piece-picker";
import { withReferred } from "./pieces";
import "./settings-list";
import type { SettingsList } from "./settings-list";
import {
  docsLink,
  iconButton,
  menuButton,
  moreMenu,
  note,
  segments,
  switchByName,
  ui,
  type MenuItem,
} from "./ui";

/** What a line for one mode says after its value. */
const modeOf = (column: Column): string => COLUMNS.find((one) => one.column === column)!.label;

/** Where a theme was made. The shipped ones need no mark: they are the ones without. */
const ORIGIN: Partial<Record<ThemeEntry["origin"], { icon: string; says: string }>> = {
  file: { icon: "mdi:file-outline", says: "From a file" },
  studio: { icon: "mdi:account-outline", says: "Made by you" },
};

/** The choice of whose cards an add-on is on that is not a user. */
const EVERYONE = "_everyone";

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
    roots: { attribute: false },
    showing: { state: true },
    chosen: { state: true },
    draft: { state: true },
    dark: { state: true },
    states: { state: true },
    over: { state: true },
    onTop: { state: true },
    problem: { state: true },
    tab: { state: true },
    busy: { state: true },
    shared: { state: true },
    users: { state: true },
    inspecting: { state: true },
    picked: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  /** Where tangrams are used, which says which are yours. */
  declare roots: readonly Root[] | undefined;
  /** What the preview shows: parts that have every value between them, or cards chosen for it. */
  declare showing: "all" | "mine";
  /** What the Export dialog has. */
  declare shared: ThemeToShare | null;
  /** The people an add-on can be for. */
  declare users: User[];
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
  /** Whether the next press in the preview picks a piece, in place of doing what it would do. */
  declare inspecting: boolean;
  /** The piece picked in the preview, and which part of it that is in: the values are its. */
  declare picked: (Picked & { at: number }) | undefined;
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
    panes,
    sampleStyles,
    myCardsStyles,
    css`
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
      .theme .bar ha-button,
      .theme .bar .menu-button {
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
      .theme .bar .menu-button {
        margin-inline-start: auto;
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
      ha-alert {
        margin-top: 12px;
      }
      /* The theme's name and description, as the lines of the values under them. */
      .naming {
        container-type: inline-size;
        margin-bottom: 8px;
      }
      .naming label {
        display: grid;
        grid-template-columns: minmax(130px, 3fr) minmax(0, 5fr) 40px;
        gap: 0 8px;
        align-items: start;
        margin: 0 -8px;
        padding: 4px 8px;
        border-radius: 8px;
      }
      .naming label > span:first-child {
        padding-block: 4px;
      }
      .naming label:hover {
        background: var(--secondary-background-color);
      }
      .naming textarea {
        field-sizing: content;
        box-sizing: border-box;
        width: calc(100% + 8px);
        margin-inline: -4px;
        padding: 4px;
        border: none;
        border-radius: 8px;
        background: none;
        color: inherit;
        font: inherit;
        resize: none;
        overflow-wrap: anywhere;
      }
      /* Room for two lines, so that nothing moves when changes to another theme start without one. */
      .naming textarea.about {
        min-height: calc(2lh + 8px);
      }
      .naming textarea[readonly] {
        cursor: pointer;
      }
      .naming textarea:not([readonly]):hover {
        outline: 1px solid var(--divider-color);
      }
      .naming textarea:not([readonly]):focus {
        outline: 2px solid var(--primary-color);
        outline-offset: -2px;
        background: var(--card-background-color);
      }
      .naming textarea[readonly]:focus:not(:focus-visible) {
        outline: none;
      }
      .naming .wrong {
        grid-column: 2;
        font-size: 12px;
        color: color-mix(in srgb, var(--error-color) 70%, var(--primary-text-color));
      }
      @container (max-width: 480px) {
        .naming label {
          grid-template-columns: minmax(0, 1fr);
        }
        .naming label > span:first-child {
          padding-block: 0;
          font-size: 12px;
          color: var(--secondary-text-color);
        }
        .naming .wrong {
          grid-column: 1;
        }
      }
      .piece {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
      }
      .piece h3,
      .piece p {
        margin: 0;
      }
      .piece h3 {
        font-size: 16px;
        font-weight: 500;
        letter-spacing: normal;
        text-transform: none;
        color: inherit;
      }
      .piece h3 button {
        padding: 0;
        color: var(--primary-color);
        font: inherit;
      }
      .piece h3 button:hover {
        text-decoration: underline;
      }
      .piece h3:focus {
        outline: none;
      }
      /* As quiet as an icon of Home Assistant's own toolbar, and in its colour while it is on. */
      .inspect.on {
        color: var(--primary-color);
        border-radius: 50%;
        background: color-mix(in srgb, var(--primary-color) 12%, transparent);
      }
      /* One height, whatever it says and whether there is a button. */
      .previews > .hint {
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 32px;
        margin: 0;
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
    this.shared = null;
    this.users = [];
    this.tab = "themes";
    this.inspecting = false;
    this.onTop = [];
    this.states = GALLERY_STATES;
    this.showing = recall(SHOWING) === "mine" ? "mine" : "all";
  }

  private readonly mine = new MyCards(this);

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.hass)
      void loadUsers(this.hass).then(
        (users) =>
          (this.users = users.filter((one) => !one.system_generated && one.is_active !== false)),
      );
    window.addEventListener("beforeunload", this.leaving);
    window.addEventListener("keydown", this.inspectKey, { capture: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.pointing);
    window.removeEventListener("beforeunload", this.leaving);
    window.removeEventListener("keydown", this.inspectKey, { capture: true });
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
    const toOptions = () =>
      this.renderRoot
        .querySelector<HTMLElement>('aside [role="tab"][aria-selected="true"]')
        ?.focus();
    return html`<button class="skip" @click=${toOptions}>Skip to the options</button>
      ${this.previews(theme)}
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
        <div
          class="scroll values"
          ?hidden=${this.tab !== "values"}
          @focusin=${(event: FocusEvent) => {
            // A field to write in: from here on the cards show what is changed.
            const [into] = event.composedPath();
            const field = 'input:not([type="search"]), textarea, select';
            if (editable && into instanceof HTMLElement && into.matches(field))
              this.stopInspecting();
          }}
        >
          ${this.picked ? this.piece(this.picked) : this.naming(theme)} ${this.values(theme)}
        </div>
      </aside>
      <tgs-export-dialog
        .hass=${this.hass}
        .themes=${this.themes}
        .theme=${this.shared}
      ></tgs-export-dialog>
      ${this.showing === "mine" ? this.mine.dialogs() : nothing}`;
  }

  /** Begins or ends picking a piece. A menu that is open stays so, to pick a piece of it. */
  private async inspect(on: boolean): Promise<void> {
    const open = on ? this.menus.filter((one) => one.isConnected) : [];
    this.menus = [];
    this.inspecting = on;
    if (!on) this.point(undefined);
    await this.updateComplete;
    for (const menu of open) if (!menu.matches(":popover-open")) menu.showPopover();
  }

  private pointing: ReturnType<typeof setTimeout> | undefined;
  /**
   * While inspecting, the pieces that the setting under the pointer shapes are marked, once it rests
   * there: not those of every setting it passes. The page itself need not be drawn again for it.
   */
  private point(name: string | undefined): void {
    clearTimeout(this.pointing);
    this.pointing = setTimeout(() => void this.mark(this.inspecting ? name : undefined), 80);
  }

  private marked: string | undefined;
  /** Each preview is measured in a frame of its own, so that nothing on the page waits for all. */
  private async mark(name: string | undefined): Promise<void> {
    this.marked = name;
    const pickers = [...this.renderRoot.querySelectorAll<PiecePicker>("tgs-pieces")];
    for (const picker of pickers) picker.pointed = undefined;
    if (!name) return;
    for (const picker of pickers) {
      if (!picker.inSight) continue;
      picker.pointed = name;
      await new Promise(requestAnimationFrame);
      if (this.marked !== name) return;
    }
  }

  /** Changing the theme ends it: the cards work again, to try what is changed. */
  private stopInspecting(): void {
    if (this.inspecting) void this.inspect(false);
  }

  /** The menus open as Inspect is pressed: that press closes them. */
  private menus: HTMLElement[] = [];
  private readonly keepMenus = (): void => {
    this.menus = [...this.renderRoot.querySelectorAll<PiecePicker>("tgs-pieces")].flatMap(
      (picker) => picker.menus(),
    );
  };

  /** Escape ends it before it does anything else, and Alt+I begins it over a pop-up too. */
  private readonly inspectKey = (event: KeyboardEvent): void => {
    const begin = event.altKey && !event.ctrlKey && !event.metaKey && event.code === "KeyI";
    if (!begin && !(event.key === "Escape" && this.inspecting)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void this.inspect(begin && !this.inspecting);
  };

  /** What a press does now, and the way back from what presses changed: one line, always there. */
  private hint() {
    const mine = this.showing === "mine";
    if (mine && this.mine.empty) return nothing;
    return html`<p class="dim hint">
        <span class="grow"
          >${
            this.inspecting
              ? "Press a piece of a card to see the values that shape it."
              : mine && this.mine.real
                ? "The cards work. Your own entities are only read."
                : "The cards work, on made-up entities."
          }</span
        >
        ${
          (mine ? !this.mine.played : this.states === GALLERY_STATES)
            ? nothing
            : html`<ha-button
                size="s"
                appearance="plain"
                @click=${() => (mine ? this.mine.again() : (this.states = GALLERY_STATES))}
                >Show the first states</ha-button
              >`
        }
      </p>
      ${mine ? this.mine.bar() : nothing}`;
  }

  /** A theme in use that is no longer there: its cards have what is left, Tile without a look. */
  private gone() {
    const { missing_themes: gone = [] } = this.snapshot;
    if (!gone.length) return nothing;
    const { look, addOns } = everyonesThemes(this.snapshot);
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
    return html`<div class="bar">
        <p class="dim grow">
          A theme sets the look of every tangram card.
          ${docsLink("theming/#themes", "How themes combine")}
        </p>
        <ha-button appearance="plain" @click=${() => navigate(importFrom("_themes"))}>
          <ha-icon slot="start" icon="mdi:import"></ha-icon>Import
        </ha-button>
      </div>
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
    const { look } = everyonesThemes(this.snapshot);
    const has = this.has(id);
    const entry = this.themes[id]!;
    const { problem } = readTheme(this.snapshot, id);
    const origin = ORIGIN[entry.origin];
    const about = (entry.definition as { description?: unknown } | undefined)?.description;
    // A new look takes the selected one's place in the preview, so that one is not marked.
    const selected = isAddOn(entry)
      ? // One on all of one's own cards is never shown as left out.
        globalThemes(this.snapshot).addOns.includes(id) || this.onTop.includes(id)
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
        entry.origin !== "shipped"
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
                  title="On top of all tangram cards"
                >
                  <ha-switch
                    .checked=${live(has.length > 0)}
                    ?disabled=${this.busy || (Boolean(problem) && !has.length)}
                    @change=${() => void this.apply(id, has.length ? [] : [EVERYONE])}
                    >${switchName(`Applied: ${this.label(id)}`)}</ha-switch
                  >
                  <span aria-hidden="true">Applied</span>
                </label>
                ${problem ? nothing : this.whose(id, has)}`
            : look === id
              ? html`<span class="in-use" tabindex="-1"
                  ><ha-icon icon="mdi:check-circle"></ha-icon>Current</span
                >`
              : html`<ha-button
                  appearance="plain"
                  ?disabled=${this.busy || Boolean(problem)}
                  title="For all your tangram cards, except those with a theme of their own"
                  @click=${async () => {
                    await this.setGlobal(id, everyonesThemes(this.snapshot).addOns);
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

  /** Whose cards an add-on is on: everyone's, some people's by their ids, or nobody's. */
  private has(id: string, snapshot = this.snapshot): string[] {
    if (everyonesThemes(snapshot).addOns.includes(id)) return [EVERYONE];
    return snapshot.theme_people?.[id] ?? [];
  }

  /** In words: "everyone", "Anna", "Anna and Ben", "3 people". */
  private people(has: readonly string[]): string {
    if (has.includes(EVERYONE)) return "everyone";
    if (has.length > 2) return `${has.length} people`;
    return has
      .map((id) => this.users.find((user) => user.id === id)?.name ?? "someone")
      .join(" and ");
  }

  /** The choice of whose cards an add-on is on, where there is more than one person. */
  private whose(id: string, has: readonly string[]) {
    if (this.users.length < 2 && (!has.length || has.includes(EVERYONE))) return nothing;
    const said =
      has.length > 1
        ? `${has.length} people`
        : has.includes(EVERYONE)
          ? "Everyone"
          : has.length
            ? this.people(has)
            : "Nobody";
    return menuButton(
      `Who has ${this.label(id)}`,
      said,
      124,
      [
        { value: EVERYONE, label: "Everyone", checked: has.includes(EVERYONE) },
        ...this.users.map((user, index) => ({
          value: user.id,
          label: user.name,
          checked: has.includes(user.id),
          apart: index === 0,
        })),
      ],
      (value) => {
        if (this.busy) return;
        const others = has.filter((one) => one !== value && one !== EVERYONE);
        const on = !has.includes(value);
        void this.apply(id, !on ? others : value === EVERYONE ? [EVERYONE] : [...others, value]);
      },
    );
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
    // Its name and description stay in their fields, to change from; Save asks for a name not taken.
    this.draft = {
      ...(theme.add_on ? theme : {}),
      theme: copyName(id, this.label(id), Object.keys(this.themes)).id,
      name: this.label(id),
      ...(theme.description && { description: theme.description }),
      add_on: true,
    } as Theme;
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
    this.stopInspecting();
    if (this.draft) await this.goTo(name, mode);
  }

  /** Puts the focus in the field of the name or the description, and selects its text if asked. */
  private async goToText(what: "name" | "description", select = true): Promise<void> {
    this.tab = "values";
    this.picked = undefined;
    await this.updateComplete;
    const field = this.renderRoot.querySelector<HTMLTextAreaElement>(`textarea[name=${what}]`);
    field?.focus();
    if (select) field?.select();
  }

  private get settings(): SettingsList | null {
    return this.renderRoot?.querySelector<SettingsList>("tgs-settings") ?? null;
  }

  /** Shows a variable's field, whatever hides it, and puts the focus in it. */
  private async goTo(name: string, mode: string): Promise<void> {
    this.tab = "values";
    if (!this.only?.names.has(name)) this.picked = undefined;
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
    // An import opens the page with what it brought selected.
    const wanted = new URLSearchParams(location.search).get("theme");
    if (wanted !== null) {
      history.replaceState(history.state, "", location.pathname);
      if (Object.hasOwn(this.themes, wanted)) this.open(wanted);
    }
    const left = comeBack();
    if (left) this.backAt(left);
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
      this.restored = !left;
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

  /**
   * Puts an add-on on everyone's cards, some people's or nobody's: changes to it that are not saved
   * are asked about before it goes off.
   */
  private async apply(id: string, has: string[]): Promise<void> {
    if (!has.length && (this.chosen === id || this.from === id)) {
      if (!(await this.leave())) {
        // The switch as it is, not as it was pressed.
        this.requestUpdate();
        return;
      }
      if (this.over !== undefined) this.open(this.over);
    }
    const { look, addOns } = everyonesThemes(this.snapshot);
    const others = addOns.filter((one) => one !== id);
    if (has.includes(EVERYONE)) await this.setGlobal(look, [...others, id]);
    else if (has.length || !addOns.includes(id)) await this.setPeople(id, has);
    else await this.setGlobal(look, others);
  }

  /** Puts an add-on on these people's cards alone. */
  private async setPeople(id: string, users: string[]): Promise<void> {
    const before = this.snapshot;
    // Someone who is no longer there would have it refused.
    const known = users.filter((user) => this.users.some((one) => one.id === user));
    this.busy = true;
    try {
      await setThemePeople(this.hass, id, known);
      this.problem = undefined;
      // What they get is seen at once.
      if (known.length) this.select(id);
      notify(
        "tangram-studio-theme",
        known.length
          ? `${this.label(id)} is now on every tangram card for ${this.people(known)}.`
          : `${this.label(id)} is off.`,
        "Undo",
        () => void this.undo(before),
        10_000,
      );
    } catch (error) {
      this.problem = messageOf(error);
      this.requestUpdate();
    } finally {
      this.busy = false;
    }
  }

  /** Puts back whose cards have what, as it was. */
  private async undo(before: Snapshot): Promise<void> {
    const { look, addOns } = everyonesThemes(before);
    const now = this.snapshot.theme_people ?? {};
    await this.setGlobal(look, addOns, true);
    const were = before.theme_people ?? {};
    for (const id of new Set([...Object.keys(were), ...Object.keys(now)]))
      if (!addOns.includes(id) && isAddOn(this.themes[id]) && !same(were[id], now[id]))
        try {
          await setThemePeople(this.hass, id, were[id] ?? []);
        } catch (error) {
          this.problem = messageOf(error);
        }
  }

  /** The add-ons on anyone's cards. */
  private inUse(snapshot: Snapshot): string[] {
    return [...globalThemes(snapshot).addOns, ...Object.keys(snapshot.theme_people ?? {})];
  }

  /**
   * An add-on that is no longer applied is no longer selected, whatever took it off: its switch,
   * Undo or another page. Only one with changes that are not saved stays open.
   */
  private takenOff(before: Snapshot | undefined): void {
    if (!before) return;
    const addOns = this.inUse(this.snapshot);
    const gone = this.inUse(before).filter(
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

  /** What a theme is called and what it is for: lines like those of its values. */
  private naming(theme: Theme) {
    const editable = this.draft !== undefined;
    const wrong = editable ? this.nameProblem(theme.name) : undefined;
    const field = (what: "name" | "description", label: string, empty: string) =>
      html`<label>
        <span>${label}</span>
        <textarea
          class=${what === "name" ? "" : "about"}
          name=${what}
          rows="1"
          placeholder=${editable ? empty : ""}
          ?readonly=${!editable}
          aria-invalid=${what === "name" && wrong ? "true" : "false"}
          .value=${live(theme[what] ?? (what === "name" ? theme.theme : ""))}
          @click=${() => {
            if (editable) return;
            this.edit();
            void this.goToText(what, false);
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key !== "Enter" || event.isComposing) return;
            // Each is one text, without lines of its own.
            event.preventDefault();
            if (editable) return;
            this.edit();
            void this.goToText(what, false);
          }}
          @input=${(event: Event) => {
            const text = (event.target as HTMLTextAreaElement).value.replaceAll(/\s*\n\s*/g, " ");
            const draft = { ...this.draft!, [what]: text };
            if (!draft.description) delete draft.description;
            this.draft = draft;
          }}
        ></textarea>
        ${what === "name" && wrong ? html`<span class="wrong" role="alert">${wrong}</span>` : nothing}
      </label>`;
    return html`<div class="naming">
      ${field("name", "Name", "A name")} ${field("description", "Description", "What it is for")}
    </div>`;
  }

  /** Why a theme cannot be called so. One that keeps the name it had is left alone, as in the form. */
  private nameProblem(name: string | undefined, asked = false): string | undefined {
    const wanted = (name ?? "").trim().toLowerCase();
    if (!asked && name === this.base?.theme.name) return undefined;
    if (!wanted) return "Give it a name";
    const taken = Object.keys(this.themes).some(
      (id) => id !== this.chosen && this.label(id).toLowerCase() === wanted,
    );
    return taken ? "Another theme has this name" : undefined;
  }

  /** What picks pieces of a card, by the card's place: one that cannot be drawn has none. */
  private pickerOf(at: number): PiecePicker | undefined {
    return this.renderRoot.querySelector<PiecePicker>(`tgs-pieces[data-at="${at}"]`) ?? undefined;
  }

  /** What the values are of, while a piece is picked: it, in what it stands in, and the way back. */
  private piece(picked: Picked & { at: number }) {
    const { names, shaping, at, part } = picked;
    const count = this.only!.names.size;
    const picker = () => this.pickerOf(at);
    return html`<div class="piece" role="group" aria-label="The piece the values are of">
      <div class="grow">
        <h3 tabindex="-1">
          ${names.map((name, index) => {
            const steps = names.length - 1 - index;
            return steps
              ? html`<button @click=${() => picker()?.outwards(steps)}>${name}</button>
                  <span class="dim" aria-hidden="true">›</span> `
              : name;
          })}
        </h3>
        <p class="dim" role="status">
          ${
            count
              ? `${count} ${count === 1 ? "value shapes" : "values shape"} it as it is now`
              : "No value of a theme shapes it"
          }${Object.keys(shaping.card).length ? ", some set by the card itself" : ""}
        </p>
      </div>
      ${
        this.showing === "mine" && part
          ? html`<ha-button
              appearance="plain"
              title="Open the tangram of this card, at this part"
              @click=${() => this.toTangram(picked, part)}
              >Edit tangram</ha-button
            >`
          : nothing
      }
      <ha-button appearance="plain" @click=${() => (this.picked = undefined)}>All values</ha-button>
    </div>`;
  }

  /** To the tangram that draws a piece; the page is as it was left on the way back. */
  private toTangram({ at, names, nth }: Picked & { at: number }, piece: Path): void {
    const to = this.mine.source(at, piece);
    if (!to) return;
    const { dark, over, onTop, chosen } = this;
    const name = this.heading(this.shown ?? { theme: chosen ?? DEFAULT_LOOK });
    const left = { dark, over, onTop, chosen, piece: { at, names, nth } };
    setOut(name, left, to.tangram, to.part);
    navigate(`/tangram-studio/${to.tangram}`);
  }

  /** Puts back what was open when the page was left for a card's tangram. */
  private backAt({ dark, over, onTop, chosen, piece }: Left): void {
    Object.assign(this, { dark, over, onTop, tab: "values" });
    if (chosen !== undefined && this.themes[chosen]) this.chosen = chosen;
    this.showing = "mine";
    this.inspecting = true;
    void this.updateComplete.then(async () => {
      this.mine.makeYours(piece.at);
      await this.updateComplete;
      await this.pickerOf(piece.at)?.find(piece);
    });
  }

  /** The settings of the piece picked, with those that their values refer to. */
  private get only(): SettingsList["only"] {
    const { picked } = this;
    if (!picked) return undefined;
    const { theme, card } = picked.shaping;
    const { style } = this.drawnWith;
    return {
      names: withReferred(
        [...theme, ...Object.keys(card), ...this.changed],
        (name) => style[`--tangram-${name}`],
      ),
      card,
      of: this.changed,
    };
  }

  /** Every value of the theme shown, to look at or to change. */
  private values(theme: Theme) {
    return html`<tgs-settings
      .theme=${theme}
      .under=${this.under(theme)}
      .underName=${this.over ? this.label(this.over) : ""}
      .follows=${this.isNew && !(this.from && isAddOn(this.themes[this.from]))}
      .over=${this.onTopOf(theme)}
      .editable=${this.draft !== undefined}
      .only=${this.only}
      @setting-point=${(event: CustomEvent<string | undefined>) => this.point(event.detail)}
      @setting-set=${(event: CustomEvent<{ name: string; column: Column; text: string }>) => {
        const { name, column, text } = event.detail;
        this.stopInspecting();
        this.changed.add(name);
        this.draft = withValueOver(this.draft!, this.under(this.draft!), column, name, text);
      }}
      @setting-change=${(event: CustomEvent<{ name: string; mode: string }>) =>
        void this.change(event.detail.name, event.detail.mode)}
    ></tgs-settings>`;
  }

  /** What the heading names: the theme, by the name it is being given. */
  private heading(theme: Theme): string {
    if (this.draft) return theme.name?.trim() || "No name yet";
    return this.chosen ? this.label(this.chosen) : theme.theme;
  }

  /** The line under it: how many changes, or what the theme is. */
  private about(theme: Theme): string {
    if (this.draft) {
      const { draft, base } = this;
      const count = base
        ? changes(draft, base.theme) +
          Number(draft.name !== base.theme.name) +
          Number(draft.description !== base.theme.description)
        : 0;
      const what = this.isNew && this.from ? ` to ${this.label(this.from)}` : "";
      if (!count) return what ? `Changes${what}: none yet` : "Nothing changed yet";
      return `${count} ${count === 1 ? "change" : "changes"}${what}`;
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
      ${iconButton("mdi:export", "Export", () => void this.share(), this.busy || !this.shown)}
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

  /** The theme as it is shown, as text to share: with the changes that are not saved, if any. */
  private async share(): Promise<void> {
    const shown = this.shown;
    if (!shown) return;
    const [wrong] = this.draft ? valueProblems(this.draft) : [];
    if (wrong) return this.goTo(wrong.name, wrong.column === "values" ? "" : modeOf(wrong.column));
    // Nothing changed yet: it is the one the changes would be to.
    const id = this.chosen ?? (this.touched ? undefined : this.from);
    const saved = id !== undefined && !this.touched ? this.themes[id] : undefined;
    const theme = saved && id ? (readTheme(this.snapshot, id).theme ?? shown) : shown;
    const under = this.under(theme);
    const look = this.over ? this.label(this.over) : "";
    const name = `${look} with ${id ? this.label(id) : "my changes"}`;
    this.shared = {
      title: id ? this.label(id) : `your changes${look && ` to ${look}`}`,
      definition: saved?.definition ?? theme,
      ...(under && {
        joined: {
          look,
          definition: {
            ...joined(theme, under),
            theme: unique(slug(name) || "my_theme", Object.keys(this.themes)),
            name,
          },
        },
      }),
    };
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement & { open(): void }>("tgs-export-dialog")?.open();
  }

  /** What is seldom done with a theme of one's own. */
  private actions(id: string): MenuItem[] {
    const { theme } = readTheme(this.snapshot, id);
    const remove = { value: "delete", label: "Delete", icon: "mdi:delete-outline", danger: true };
    const copy = {
      value: "copy",
      label: `Copy the id for YAML: ${id}`,
      icon: "mdi:content-copy",
    };
    // One from a file is changed, and deleted, in its file.
    const items =
      this.themes[id]!.origin === "file"
        ? [copy]
        : !theme
          ? [remove]
          : [
              { value: "edit", label: "Edit", icon: "mdi:pencil-outline" },
              { value: "rename", label: "Rename", icon: "mdi:rename-outline" },
              theme.add_on
                ? { value: "turn", label: "Make it a look of its own", icon: "mdi:palette-outline" }
                : { value: "turn", label: "Put it on top of any look", icon: "mdi:layers-outline" },
              copy,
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
    // Renaming is changing it, with the name ready.
    this.open(id);
    this.edit();
    await this.goToText("name");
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
    const active = everyonesThemes(this.snapshot);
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
    // As on a card, the add-ons in use are over any look, and the selected ones with them.
    const { look, addOns } = globalThemes(this.snapshot);
    // The one whose values are shown goes last, as they are being edited.
    // A copy of an add-on is in the place of what it is a copy of.
    const others = [...new Set([...addOns, ...this.onTop])].filter(
      (id) => id !== this.chosen && id !== this.from,
    );
    const over = this.over && this.themes[this.over] ? this.over : look;
    const beside = theme.add_on
      ? `, on top of ${this.together(over, others)}`
      : others.length
        ? `, with ${others.map((id) => this.label(id)).join(" and ")} on top`
        : "";
    const drawnWith = themeLook(this.hass, this.snapshot, theme, over, others, dark);
    if (!same(drawnWith, this.drawnWith)) this.drawnWith = drawnWith;
    const mine = this.showing === "mine";
    const drawn = [this.drawnWith, ...(mine ? this.mine.drawn : [this.states])];
    const around = (part: unknown, title: string, at: number) =>
      html`<tgs-pieces
        data-at=${at}
        .label=${title}
        ?inspecting=${this.inspecting}
        ?picking=${this.picked?.at === at}
        .drawn=${this.drawnAs(drawn)}
        @piece-picked=${(event: CustomEvent<Picked | undefined>) => this.pick(at, event.detail)}
        @piece-entered=${() => this.toPiece()}
        >${part}</tgs-pieces
      >`;
    return previewPane({
      said: `In ${dark ? "dark" : "light"} mode${beside}`,
      first: html`<ha-icon-button
        class="inspect ${this.inspecting ? "on" : ""}"
        .label=${this.inspecting ? "Stop inspecting" : "Inspect"}
        title=${
          this.inspecting
            ? "Stop inspecting (Escape)"
            : "Inspect: pick a piece of a card to see the values that shape it (Alt+I)"
        }
        @pointerdown=${this.keepMenus}
        @click=${() => void this.inspect(!this.inspecting)}
        ><ha-icon icon="mdi:button-cursor"></ha-icon
      ></ha-icon-button>`,
      dark,
      setDark: (to) => (this.dark = to),
      look: this.drawnWith,
      drawn: html`${segments(
        "Preview",
        [
          { value: "all", label: "All parts" },
          { value: "mine", label: "My cards" },
        ],
        this.showing,
        (showing) => {
          this.showing = showing;
          this.picked = undefined;
          remember(SHOWING, showing);
        },
      )}
      ${this.hint()}
      ${
        mine
          ? this.mine.view(around)
          : galleryView(
              this.hass,
              this.snapshot,
              this.states,
              (action) => this.play(action),
              around,
            )
      }`,
    });
  }

  /** What the previews are drawn in. */
  private drawnWith: ReturnType<typeof themeLook> = { style: {}, picture: false };
  private drawnMemo: readonly unknown[] = [];
  /** The same list while what is in it is the same. */
  private drawnAs(drawn: readonly unknown[]): readonly unknown[] {
    if (!drawn.every((one, index) => one === this.drawnMemo[index])) this.drawnMemo = drawn;
    return this.drawnMemo;
  }

  /** Settings changed since the piece was picked: they stay listed, whatever they made of it. */
  private changed = new Set<string>();

  private pick(at: number, picked: Picked | undefined): void {
    if (!picked?.again) this.changed = new Set();
    if (!picked) {
      if (this.picked?.at === at) this.picked = undefined;
      return;
    }
    this.picked = { ...picked, at };
    // Measured again, as after another theme is chosen, it leaves the list one is in.
    if (!picked.again) this.tab = "values";
  }

  private async toPiece(): Promise<void> {
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>(".piece h3")?.focus();
  }

  /** A press in a preview changes its made-up state, as in the editor's demo. */
  private play({ entity, after: change }: MockAction): void {
    if (!entity || !change) return;
    this.states = { ...this.states, [entity]: after(this.states[entity], change) };
  }

  private async save(): Promise<void> {
    const { base } = this;
    if (!this.draft) return;
    const draft = trimmed(this.draft);
    if (base && same(draft, base.theme)) return this.stop(this.chosen ?? this.from);
    if (this.nameProblem(draft.name)) return this.goToText("name");
    const [wrong] = valueProblems(draft);
    if (wrong) return this.goTo(wrong.name, wrong.column === "values" ? "" : modeOf(wrong.column));
    if (!this.isNew) {
      if (!base || !(await this.sure(draft, base))) return;
      this.problem = await this.store(draft, base.revision);
      return;
    }
    const { from, over } = this;
    const { look } = everyonesThemes(this.snapshot);
    const copied = from !== undefined && isAddOn(this.themes[from]) ? from : undefined;
    const has = copied === undefined ? [] : this.has(copied);
    // A copy of what some people have is for them.
    const some = has.length > 0 && !has.includes(EVERYONE);
    const switches = draft.add_on && over !== look && !some;
    // Not named yet: it cannot have the name of what it was made from.
    const own = draft.name !== base?.theme.name || from === undefined ? draft.name : undefined;
    const free = from && copyName(from, this.label(from), Object.keys(this.themes)).name;
    await askTheme({
      name: own ?? this.unusedName(free ?? draft.theme),
      ...(draft.add_on && over && { look: this.label(over) }),
      use: [
        some ? `On every tangram card for ${this.people(has)}.` : "For all your tangram cards.",
        switches && over ? `They switch to ${this.label(over)} too.` : "",
        copied && has.length ? `It takes the place of ${this.label(copied)}.` : "",
      ]
        .filter(Boolean)
        .join(" "),
      save: (answer) => this.saveNew(draft, answer, copied),
    });
  }

  /**
   * Whether to save changes to a theme of one's own, having said what they are and whose cards they
   * are on. One that was changed elsewhere is not asked about: saving says why it cannot be.
   */
  private async sure(draft: Theme, { revision, theme }: Base): Promise<boolean> {
    const id = draft.theme;
    if (this.themes[id]?.revision !== revision) return true;
    const values = changes(draft, theme);
    const { look } = everyonesThemes(this.snapshot);
    const has = look === id ? [EVERYONE] : this.has(id);
    const cards = has.includes(EVERYONE)
      ? "all your tangram cards have it"
      : has.length
        ? `it is on every tangram card for ${this.people(has)}`
        : "";
    return ask({
      title: `Save changes to ${this.label(id)}?`,
      text: [
        draft.name !== theme.name && `It will be called ${draft.name}.`,
        draft.description !== theme.description &&
          (draft.description ? "It gets a new description." : "Its description goes."),
        values &&
          `${values} ${values === 1 ? "value changes" : "values change"}${cards && `, and ${cards}`}.`,
      ]
        .filter(Boolean)
        .join(" "),
      yes: "Save",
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
    const taken = this.nameProblem(name, true);
    if (taken) return taken;
    const under = this.under(draft);
    const id = unique(slug(name) || "my_theme", Object.keys(this.themes));
    const made = { ...(whole && under ? joined(draft, under) : draft), theme: id, name };
    // What is said of a look is not said of a few changes on top of it.
    const { from } = this;
    if (!whole && draft.add_on && from !== undefined && !isAddOn(this.themes[from]))
      if (made.description === this.base?.theme.description) delete made.description;
    const problem = await this.store(made);
    if (problem) return problem;
    // It is shown in the place of what it was made from.
    this.onTop = this.onTop.filter((one) => one !== copied);
    if (!use) return undefined;
    const has = copied === undefined ? [] : this.has(copied);
    if (copied !== undefined && made.add_on && has.length && !has.includes(EVERYONE)) {
      await this.setPeople(copied, []);
      await this.setPeople(id, has);
      return undefined;
    }
    const others = everyonesThemes(this.snapshot).addOns.filter((one) => one !== copied);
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
    const { look, addOns } = everyonesThemes(this.snapshot);
    const used = look === id || addOns.includes(id);
    const some = used ? [] : this.has(id);
    const sure = await ask({
      title: `Delete ${this.label(id)}?`,
      text: `${
        used
          ? `It is in use: your cards go without it${look === id ? ", in the Tile look" : ""}. `
          : some.length
            ? `It is on every tangram card for ${this.people(some)}. `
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
    const was = this.snapshot;
    const before = everyonesThemes(was);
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
          () => void this.undo(was),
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
const SHOWING = "tangram-studio:theme-preview";

/** A theme with its name and description as they are kept: without spaces around them. */
const trimmed = ({ name, description, ...rest }: Theme): Theme => ({
  ...rest,
  ...(name !== undefined && { name: name.trim() }),
  ...(description?.trim() && { description: description.trim() }),
});
define("tgs-themes-page", ThemesPage);
