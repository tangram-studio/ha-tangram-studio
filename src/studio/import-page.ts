import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import { Document } from "yaml";
import type { Hass } from "../ha/types";
import { likely } from "../ha/likely";
import { isNode, type Node } from "../schema/check";
import { issues } from "../schema/components";
import { definitionSchema, type Definition } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import { complete, isStandard } from "../tangram/extend";
import { HISTORY } from "../tangram/history";
import { ALIASES, idOf, resolveInstance, type Tangrams } from "../tangram/resolve";
import {
  globalThemes,
  themeLabel,
  themeLayer,
  variablesOf,
  type Theme,
  type ThemeEntry,
} from "../tangram/themes";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { backFrom, messageOf, navigate, saveTangram, saveTheme } from "./backend";
import { loadUsers, type User } from "../editor/conditions-editor";
import { lacking, sampleInstance, slug, unique } from "./draft";
import {
  parseBundle,
  prepare,
  saveOrder,
  statusOf,
  unfilled,
  type Imported,
  type Parsed,
  type Status,
} from "./share";
import { readShared, themeStatus, withThemes } from "./share-themes";
import { after, mocksOf, type MockAction, type Mocks } from "./mock";
import { panes } from "./panes";
import { GALLERY_STATES } from "./theme-gallery";
import { galleryView, previewPane, surroundings, themeLook } from "./theme-sample";
import { themesOf } from "./themes";
import { namesWithVariants } from "./named";
import { reachOf } from "./reach";
import { namesIn } from "./usage";
import { diffStyles, diffView } from "./diff";
import { PACKED, unpacked } from "./from-link";
import { menuButton, note, panel, toggle, ui } from "./ui";

const yamlOf = (value: unknown): string =>
  new Document(value, { version: "1.1" }).toString({ lineWidth: 0 });

/**
 * What to do with a tangram or a theme: replace the different one here that has its id, or call it
 * something else. `name` is as typed: a tangram's id is made from it, and a theme's beside it.
 */
type Choice = { replace: true } | { replace: false; id: string; name?: string };

/** A theme's key among the choices: a tangram may have the same id. */
const themeKey = (id: string): string => `theme:${id}`;

/** A tangram or a theme of the text, with what is to be said of it. */
interface Item {
  kind: "tangram" | "theme";
  key: string;
  /** What it will be called. */
  label: string;
  final: Node;
  status: Status;
  choice: Choice | undefined;
  problems: string[];
  warnings: string[];
  /** Why the one here cannot be replaced, if it cannot. */
  stays: string | undefined;
  /** An id beside the one here. */
  free: () => string;
  /** The id that goes with a name. */
  idFor: (name: string) => string;
  /** The definition here with the same id. */
  here: unknown;
}

const STATUS: Record<Status, string> = {
  new: "New",
  same: "You have it already",
  different: "Yours is different",
};

/** Something of the text the preview can show: a theme on the parts of the gallery, or a tangram. */
interface Shown {
  key: string;
  label: string;
  theme?: Theme;
  /** Each variant of a tangram, or how it is without one. */
  shots?: { title: string; instance: Node; mocks: Mocks; missing: string[] }[];
  /** What it would load or read here: it is drawn only once someone has said so. */
  reaches: string | undefined;
  /** Why it cannot be drawn. */
  wrong: boolean;
}

/** Reads tangrams and themes shared as text, as the Studio's export writes them, and stores them. */
class ImportPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    text: { state: true },
    values: { state: true },
    choices: { state: true },
    showing: { state: true },
    problem: { state: true },
    busy: { state: true },
    users: { state: true },
    over: { state: true },
    dark: { state: true },
    seen: { state: true },
    allowed: { state: true },
    states: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare text: string;
  declare values: Record<string, string>;
  declare choices: Record<string, Choice>;
  /** The tangram whose changes are shown. */
  declare showing: string | undefined;
  declare problem: string | undefined;
  declare busy: boolean;
  /** This house's users, for placeholders of a user. */
  declare users: User[] | undefined;
  /** Whether a file is held over the page. */
  declare over: boolean;
  /** The preview's mode; undefined follows the page. */
  declare dark: boolean | undefined;
  /** Which of several the preview shows; the first until another is picked. */
  declare seen: string | undefined;
  /** Whether something that reaches out may be drawn: said by a press, for this text. */
  declare allowed: boolean;
  /** The preview's made-up states as presses have changed them, by what they are of. */
  declare states: Record<string, Mocks>;
  /** What the text holds, worked out when it or a choice changes. */
  private made: ReturnType<typeof this.plan> | { error: string } | undefined;

  static override styles = [
    ui,
    diffStyles,
    panes,
    css`
      ha-code-editor {
        display: block;
        margin: 8px 0;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        overflow: hidden;
        /* All the height that what is said of it leaves. */
        flex: 1 0 240px;
        --code-mirror-height: 100%;
      }
      .scroll:not(.previews) {
        display: flex;
        flex-direction: column;
        padding-bottom: 16px;
      }
      .scroll:not(.previews) > :not(ha-code-editor) {
        flex: none;
        box-sizing: border-box;
        width: 100%;
      }
      /* A name that can be changed where it stands. */
      .named {
        display: flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        --mdc-icon-size: 16px;
        color: var(--secondary-text-color);
      }
      .named input {
        field-sizing: content;
        min-width: 32px;
        max-width: 100%;
        padding: 0;
        border: none;
        border-bottom: 1px dashed var(--secondary-text-color);
        background: none;
        font: inherit;
        color: var(--primary-text-color);
        text-overflow: ellipsis;
      }
      .named input:focus {
        outline: none;
        border-bottom: 1px solid var(--primary-color);
        box-shadow: 0 1px 0 var(--primary-color);
      }
      :host([over]) ha-code-editor {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      .tangram {
        padding: 12px 0;
        border-bottom: 1px solid var(--divider-color);
      }
      .reach {
        overflow-wrap: anywhere;
      }
      .reach p {
        margin: 8px 0 0;
      }
      .reach ul {
        margin: 4px 0 8px;
        padding-inline-start: 24px;
      }
      .reach pre {
        margin: 4px 0;
        white-space: pre-wrap;
        font-size: 12px;
      }
      input[type="file"] {
        display: none;
      }
    `,
  ];

  constructor() {
    super();
    this.text = "";
    this.values = {};
    this.choices = {};
    this.busy = false;
    this.over = false;
    this.allowed = false;
    this.states = {};
    // A file can be dropped anywhere on the page.
    const holds = (event: DragEvent) => event.dataTransfer?.types.includes("Files") === true;
    this.addEventListener("dragover", (event) => {
      if (!holds(event)) return;
      event.preventDefault();
      this.over = true;
    });
    this.addEventListener("dragleave", () => (this.over = false));
    // Before the text editor sees it, which would put a file's text among what is there.
    this.addEventListener("drop", (event) => this.dropped(event), { capture: true });
  }

  /** Opened from a link that holds a tangram, such as the documentation's: as if it were pasted. */
  protected override firstUpdated(): void {
    const packed = new URLSearchParams(location.search).get(PACKED);
    if (packed === null) return;
    // Out of the address, so that going back or reloading does not fill it in again.
    history.replaceState(history.state, "", location.pathname);
    unpacked(packed).then(
      (text) => this.read(text),
      () => (this.problem = "The link holds no tangram that can be read. Copy its YAML instead."),
    );
  }

  protected override willUpdate(changed: PropertyValues): void {
    this.toggleAttribute("over", this.over);
    if (!["text", "values", "choices", "snapshot"].some((name) => changed.has(name))) return;
    const parsed = this.text.trim() ? parseBundle(this.text) : undefined;
    this.made = parsed && ("error" in parsed ? parsed : this.plan(parsed));
  }

  override render() {
    const { made } = this;
    const plan = made && !("error" in made) ? made : undefined;
    const back = backFrom("_import").path;
    // One on its own is named in the heading, and nothing is said of it twice.
    const only = plan?.items.length === 1 ? plan.items[0] : undefined;
    const about = !plan
      ? "Nothing to import yet"
      : only
        ? only.status === "new"
          ? `New ${only.kind}`
          : STATUS[only.status]
        : plan.count
          ? `${plan.count} of ${plan.items.length} to import`
          : "You have all of it already";
    return html`${this.preview(plan?.shown ?? [])}
      <aside aria-label="What to import">
        <div class="top">
          <div class="grow">
            <h2>${only ? this.name(only) : "Import"}</h2>
            <div class="dim about">${about}</div>
          </div>
          <ha-button appearance="plain" ?disabled=${this.busy} @click=${() => navigate(back)}
            >Cancel</ha-button
          >
          <ha-button
            ?disabled=${!plan?.ready || !plan.count || this.busy}
            @click=${() => plan && this.store(plan.newThemes, plan.toSave, plan.opens)}
          >
            ${`Import ${!plan || plan.count < 2 ? "it" : plan.count}${plan?.doubtful ? " anyway" : ""}`}
          </ha-button>
        </div>
        <div class="scroll">
          <div class="bar">
            <p class="dim grow">
              Paste a tangram or a theme someone shared, or drop its file here. It may hold several,
              each after a line of ---.
            </p>
            <ha-button
              appearance="plain"
              @click=${() =>
                this.renderRoot.querySelector<HTMLInputElement>("input[type=file]")?.click()}
            >
              <ha-icon slot="start" icon="mdi:file-upload"></ha-icon>Open a file
            </ha-button>
            <input
              type="file"
              accept=".yaml,.yml,text/yaml,application/yaml,text/plain"
              @change=${(event: Event) => void this.open(event.target as HTMLInputElement)}
            />
          </div>
          ${this.problem ? note("error", this.problem) : nothing}
          <ha-code-editor
            mode="yaml"
            dir="ltr"
            aria-label="Tangrams and themes to import"
            .hass=${this.hass}
            .value=${this.text}
            @value-changed=${(event: CustomEvent<{ value: string }>) => {
              event.stopPropagation();
              if (event.detail.value !== this.text) this.read(event.detail.value);
            }}
          ></ha-code-editor>
          ${made && "error" in made ? note("error", made.error) : nothing}
          ${plan ? this.found(plan) : nothing}
        </div>
      </aside>`;
  }

  /** What the text holds, as it will look here: a theme on every kind of part, a tangram's variants. */
  private preview(all: readonly Shown[]) {
    const dark = this.dark ?? themesOf(this.hass).darkMode === true;
    const one = all.find(({ key }) => key === this.seen) ?? all[0];
    const { look, addOns } = globalThemes(this.snapshot);
    const themes = this.themes;
    const label = (id: string) => themeLabel(themes, id);
    const theme = one?.theme;
    const others = addOns.filter((id) => id !== theme?.theme);
    const drawn = [theme && !theme.add_on ? undefined : label(look), ...others.map(label)]
      .filter(Boolean)
      .join(" + ");
    const mode = `In ${dark ? "dark" : "light"} mode`;
    const said = !one
      ? mode
      : theme?.add_on
        ? `${mode}, on top of ${drawn}`
        : drawn
          ? `${mode}, ${theme ? "with" : "in"} ${drawn}${theme ? " on top" : ""}`
          : mode;
    const layers = {
      ...themeLayer({ theme: DEFAULT_LOOK }, dark),
      ...variablesOf(this.snapshot, [look, ...addOns], dark),
    };
    const allowed = one && !one.wrong && (!one.reaches || this.allowed);
    return previewPane({
      said,
      dark,
      setDark: (to) => (this.dark = to),
      more:
        all.length > 1
          ? menuButton(
              "Shown",
              one!.label,
              160,
              all.map(({ key, label }) => ({ value: key, label, checked: key === one!.key })),
              (key) => (this.seen = key),
            )
          : nothing,
      look:
        theme && allowed
          ? themeLook(this.hass, this.snapshot, theme, look, others, dark)
          : {
              style: surroundings(this.hass, layers, dark),
              picture:
                variablesOf(this.snapshot, look, dark)["--tangram-backdrop-filter"] !== undefined,
            },
      drawn: !one
        ? html`<p class="dim">What you paste is shown here before you import it.</p>`
        : one.wrong
          ? html`<p class="dim">It cannot be shown: what is wrong with it is under its name.</p>`
          : !allowed
            ? html`<p class="dim">
                  Not shown yet, because it ${one.reaches}. Look at what it does first.
                </p>
                <div>
                  <ha-button appearance="plain" @click=${() => (this.allowed = true)}
                    >Show it</ha-button
                  >
                </div>`
            : theme
              ? galleryView(
                  this.hass,
                  this.snapshot,
                  this.states[one.key] ?? GALLERY_STATES,
                  (action) => this.play(one.key, GALLERY_STATES, action),
                )
              : this.shots(one),
    });
  }

  /** A tangram's variants, one under another. */
  private shots(one: Shown) {
    const tangrams = this.drawnTangrams;
    return one.shots!.map(({ title, instance, mocks, missing }, index) => {
      const key = `${one.key}/${index}`;
      return html`<figure>
        <figcaption class="dim">${title}</figcaption>
        ${
          missing.length
            ? html`<p class="dim">Nothing in this house fits ${missing.join(", ")}.</p>`
            : html`<tgs-studio-preview
                quiet
                demo
                .hass=${this.hass}
                .tangrams=${tangrams}
                .instance=${instance}
                .mocks=${this.states[key] ?? mocks}
                @mock-action=${(event: CustomEvent<MockAction>) =>
                  this.play(key, mocks, event.detail)}
              ></tgs-studio-preview>`
        }
      </figure>`;
    });
  }

  /** The registry with what the text holds, for the previews. */
  private drawnTangrams: Tangrams = {};

  /** A press in a preview changes its made-up state, as in the editor's demo. */
  private play(key: string, from: Mocks, { entity, after: change }: MockAction): void {
    if (!entity || !change) return;
    const now = this.states[key] ?? from;
    this.states = { ...this.states, [key]: { ...now, [entity]: after(now[entity], change) } };
  }

  private userOptions(): { value: string; label: string }[] {
    if (!this.users) void loadUsers(this.hass).then((users) => (this.users = users));
    return (this.users ?? [])
      .filter((user) => user.system_generated !== true)
      .map((user) => ({ value: user.id, label: user.name }));
  }

  private read(text: string): void {
    this.text = text;
    this.choices = {};
    this.showing = undefined;
    this.problem = undefined;
    this.seen = undefined;
    this.allowed = false;
    this.states = {};
  }

  /** Reads a file dropped on the page. */
  private dropped(event: DragEvent): void {
    this.over = false;
    const file = event.dataTransfer?.files[0];
    if (!file) return;
    event.preventDefault();
    event.stopPropagation();
    void file.text().then((text) => this.read(text));
  }

  private async open(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (file) this.read(await file.text());
    input.value = "";
  }

  /**
   * What happens to an imported tangram whose id is taken by a different one: what was picked, or
   * else it replaces a Studio tangram and takes another id beside one from a file.
   */
  private choiceOf(id: string, definition: Node): Choice | undefined {
    const { tangrams } = this.snapshot;
    const picked = this.choices[id];
    if (this.statusOf(definition) !== "different")
      return picked && !picked.replace ? picked : undefined;
    if (tangrams[id]?.origin === "file") {
      return picked && !picked.replace ? picked : { replace: false, id: this.newId(id) };
    }
    // A standard tangram is on dashboards already: beside it, unless someone says to replace it.
    const own = tangrams[id];
    if (own && (own.origin === "standard" || isStandard(id, own.definition)))
      return picked ?? { replace: false, id: this.newId(id) };
    return picked ?? { replace: true };
  }

  private statusOf(definition: Node) {
    return statusOf(prepare(definition, this.values, {}), this.snapshot.tangrams, {
      raw: definition,
      real: this.hass.states,
    });
  }

  private newId(id: string): string {
    return unique(id, namesIn(this.snapshot.tangrams));
  }

  /** The new id of each imported tangram that takes another one. */
  private renames(parsed: Parsed): Record<string, string> {
    const out: Record<string, string> = {};
    for (const { id, definition } of parsed.tangrams) {
      const choice = this.choiceOf(id, definition);
      if (choice && !choice.replace) out[id] = choice.id;
    }
    return out;
  }

  private get themes(): Record<string, ThemeEntry> {
    return this.snapshot.themes ?? {};
  }

  /** As `choiceOf`, for a theme. One that ships, or is in a file, stays: the new one goes beside it. */
  private themeChoice(theme: Imported): Choice | undefined {
    const picked = this.choices[themeKey(theme.id)];
    if (themeStatus(theme, this.themes) !== "different")
      return picked && !picked.replace ? picked : undefined;
    if (this.themes[theme.id]?.origin === "studio") return picked ?? { replace: true };
    return picked && !picked.replace ? picked : { replace: false, id: this.newThemeId(theme.id) };
  }

  private newThemeId(id: string): string {
    return unique(id, Object.keys(this.themes));
  }

  /** The themes of the text as they would be stored, with what is wrong with each. */
  private themeRows(parsed: Parsed) {
    const labels = Object.keys(this.themes).map((id) => themeLabel(this.themes, id));
    const ids = parsed.themes.map((one) => {
      const choice = this.themeChoice(one);
      return choice && !choice.replace ? choice.id : one.id;
    });
    return parsed.themes.map((one, index) => {
      const choice = this.themeChoice(one);
      const id = ids[index]!;
      const final: Node = { ...one.definition, theme: id };
      const typed = choice && !choice.replace ? choice.name : undefined;
      // Beside one of the same name, it could not be told from it.
      if (typed !== undefined) final.name = typed;
      else if (id !== one.id) {
        const name = typeof final.name === "string" ? final.name : one.id;
        let free = name;
        for (let i = 2; labels.includes(free); i++) free = `${name} ${i}`;
        final.name = free;
      }
      const read = readShared(final);
      const problems =
        typed?.trim() === "" ? ["Give it a name."] : "problems" in read ? read.problems : [];
      if (
        choice &&
        !choice.replace &&
        (this.themes[id] ||
          ids.indexOf(id) !== ids.lastIndexOf(id) ||
          (typed !== undefined && labels.includes(typed.trim())))
      )
        problems.push(`There already is a theme called ${typed?.trim() ?? id}.`);
      return { ...one, final, choice, problems, status: themeStatus(one, this.themes) };
    });
  }

  private plan(parsed: Parsed) {
    const { tangrams } = this.snapshot;
    const themes = this.themeRows(parsed);
    const themeRenames = Object.fromEntries(
      themes.flatMap(({ id, final }) => (final.theme === id ? [] : [[id, String(final.theme)]])),
    );
    const renames = this.renames(parsed);
    const ids = new Set(parsed.tangrams.map(({ id }) => renames[id] ?? id));
    const bundle = parsed.tangrams.map(({ definition }) => definition);
    const finals = parsed.tangrams.map(({ definition }) =>
      withThemes(prepare(definition, this.values, renames, bundle), themeRenames),
    );
    const own = Object.fromEntries(
      finals.map((final) => {
        const id = String(final.tangram);
        return [id, { file: id, definition: final }];
      }),
    );
    // One that extends another, here or beside it, is checked and drawn whole.
    const together = complete({ ...tangrams, ...own }, tangrams[ALIASES], [], tangrams[HISTORY]);
    const rows = parsed.tangrams.map(({ id, definition }, index) => {
      const status = this.statusOf(definition);
      const final = finals[index]!;
      const whole = together[String(final.tangram)]!;
      const problems: string[] = [];
      const left = unfilled(final);
      if (left.length) problems.push(`Pick yours for ${left.join(", ")} below.`);
      const checked = definitionSchema.safeParse(whole.definition);
      if (whole.problem) problems.push(`${id}: ${whole.problem}.`);
      else if (!checked.success && !left.length) {
        problems.push(...issues(checked.error, "", undefined, whole.definition));
      }
      const missing = [...namesWithVariants(String(final.tangram), together)].filter(
        (used) => !ids.has(used) && idOf(used, tangrams) === undefined,
      );
      if (missing.length) problems.push(`It uses ${missing.join(", ")}, which is not here.`);
      const choice = this.choiceOf(id, definition);
      if (choice && !choice.replace) {
        const wanted = choice.id;
        const taken = namesIn(tangrams).includes(wanted);
        const twice = parsed.tangrams.some(
          (other) => other.id !== id && (renames[other.id] ?? other.id) === wanted,
        );
        if (!/^[a-z][a-z0-9_]*$/.test(wanted))
          problems.push("Give it a name, with a letter in it.");
        else if (taken || twice) problems.push(`There already is a tangram called ${wanted}.`);
      }
      const parts = checked.success && !problems.length ? checked.data : undefined;
      return { id, final, status, choice, problems, parts };
    });
    const said = rows.map((row) => ({
      ...row,
      warnings: row.parts ? this.drawnWrong(String(row.final.tangram), row.parts, together) : [],
    }));
    const doubtful = said.some((row) => row.status !== "same" && row.warnings.length);
    const fills = Object.entries(parsed.fills);
    const ready = [...rows, ...themes].every(
      (row) => row.status === "same" || !row.problems.length,
    );
    const toSave = rows.filter((row) => row.status !== "same");
    const newThemes = themes.filter((row) => row.status !== "same");
    const count = toSave.length + newThemes.length;
    const [first] = rows;
    this.drawnTangrams = together;
    return {
      items: [
        ...said.map((row) => this.tangramItem(row)),
        ...themes.map((row) => this.themeItem(row)),
      ],
      fills,
      ready,
      doubtful,
      count,
      newThemes: newThemes.map((row) => row.final),
      toSave: toSave.map((row) => row.final),
      opens: first
        ? (renames[first.id] ?? first.id)
        : `_themes?theme=${String(themes[0]!.final.theme)}`,
      shown: this.shownOf(said, themes),
    };
  }

  /** What the preview can show of the text: its tangrams, then its themes. */
  private shownOf(
    rows: readonly { id: string; final: Node; parts: Definition | undefined }[],
    themes: ReturnType<typeof this.themeRows>,
  ): Shown[] {
    const reaches = (definitions: readonly Node[]): string | undefined => {
      const all = definitions.map(reachOf);
      const does = [
        all.some(({ addresses }) => addresses.length) && "loads or opens something elsewhere",
        all.some(({ templates }) => templates.length) && "has templates, which read your entities",
        all.some(({ cards }) => cards.length) && "has cards of others",
      ].filter((one) => one !== false);
      return does.length ? does.join(" and ") : undefined;
    };
    // They use one another, so what one does, any may.
    const together = reaches(rows.map(({ final }) => final));
    return [
      ...rows.map(({ id, final, parts }) => ({
        key: id,
        label: String(final.tangram),
        shots: parts ? this.shotsOf(String(final.tangram), parts) : [],
        reaches: together,
        wrong: !parts,
      })),
      ...themes.map(({ id, final, problems }) => {
        const read = readShared(final);
        return {
          key: themeKey(id),
          label: typeof final.name === "string" ? final.name : id,
          ...("theme" in read && { theme: read.theme }),
          reaches: reaches([final]),
          wrong: problems.length > 0 || !("theme" in read),
        };
      }),
    ];
  }

  /** A tangram's variants, or how it is with what this house has. */
  private shotsOf(id: string, definition: Definition): NonNullable<Shown["shots"]> {
    const entities = likely(this.hass.states);
    const shot = (title: string, variant: Node) => {
      const part = (name: string) => (isNode(variant[name]) ? variant[name] : {});
      const instance = sampleInstance(definition, id, part("params"), entities, part("slots"));
      return {
        title,
        instance,
        mocks: mocksOf(part("states"), this.hass.states),
        missing: lacking(definition, instance),
      };
    };
    const variants = Object.entries(definition.variants ?? {}).flatMap(([name, variant]) =>
      isNode(variant) ? [shot(name, variant)] : [],
    );
    return variants.length ? variants : [shot("In your home", {})];
  }

  /** What is to be said or filled in for what the text holds. One with nothing to say has no row. */
  private found({ items, fills }: ReturnType<typeof this.plan>) {
    const several = items.length > 1;
    return html`${items.map((item) => {
      const about = this.about(item);
      if (!several && !about.length) return nothing;
      return html`<div class="tangram">
        ${
          several
            ? html`<div class="bar">
                <strong class="grow">${this.name(item)}</strong>
                <span class="tag">${STATUS[item.status]}</span>
              </div>`
            : nothing
        }
        ${about}
      </div>`;
    })}
    ${
      fills.length
        ? html`<h2 class="small">Yours to fill in</h2>
            <p class="dim">
              Where it names an entity or a user of the house it was made in, pick one of yours.
            </p>
            <ha-form
              .hass=${this.hass}
              .data=${this.values}
              .schema=${fills.map(([name, fill]) => ({
                name,
                required: true,
                selector:
                  fill.kind === "user"
                    ? { select: { mode: "dropdown", options: this.userOptions() } }
                    : { entity: fill.domain ? { domain: fill.domain } : {} },
              }))}
              .computeLabel=${(item: { name: string }) => item.name}
              @value-changed=${(event: CustomEvent<{ value: Record<string, string> }>) => {
                event.stopPropagation();
                this.values = { ...event.detail.value };
              }}
            ></ha-form>`
        : nothing
    }`;
  }

  /** The errors its cards would show, as the editor's preview does: with its first variant, or samples. */
  private drawnWrong(id: string, definition: Definition, tangrams: Tangrams): string[] {
    const variant = Object.values(definition.variants ?? {}).find(isNode) as Node | undefined;
    const instance = sampleInstance(
      definition,
      id,
      isNode(variant?.params) ? variant.params : {},
      Object.keys(this.hass.states),
      isNode(variant?.slots) ? variant.slots : {},
    );
    if (lacking(definition, instance).length) return [];
    const result = resolveInstance(instance, tangrams);
    return result.ok ? [] : result.errors;
  }

  private tangramItem(row: {
    id: string;
    final: Node;
    status: Status;
    choice: Choice | undefined;
    problems: string[];
    warnings: string[];
  }): Item {
    const here = this.snapshot.tangrams[row.id];
    return {
      ...row,
      kind: "tangram",
      key: row.id,
      label: String(row.final.tangram),
      // A tangram from a file is changed in its file; an import only adds.
      stays: here?.origin === "file" ? `Yours is in ${here.file}` : undefined,
      free: () => this.newId(row.id),
      idFor: slug,
      here: here?.definition,
    };
  }

  private themeItem(row: ReturnType<typeof this.themeRows>[number]): Item {
    const { id, final } = row;
    const here = this.themes[id];
    return {
      ...row,
      kind: "theme",
      key: themeKey(id),
      label: typeof final.name === "string" ? final.name : String(final.theme),
      warnings: [],
      stays:
        here?.origin === "shipped"
          ? "One that ships with Tangram Studio has its id"
          : here?.origin === "file"
            ? `Yours is in ${here.file}`
            : undefined,
      free: () => this.newThemeId(id),
      idFor: (name) => this.newThemeId(slug(name) || id),
      here: here?.definition,
    };
  }

  /** Its name, changed where it stands; one that replaces yours, or is yours, keeps its name. */
  private name({ key, kind, label, status, choice, idFor }: Item) {
    if (status === "same" || choice?.replace) return label;
    const set = (name: string | undefined, id: string) =>
      (this.choices = {
        ...this.choices,
        [key]: { replace: false, id, ...(name !== undefined && { name }) },
      });
    const typed = choice && !choice.replace ? choice.name : undefined;
    return html`<label class="named">
      <input
        aria-label="Name of the ${kind}"
        title="Change its name"
        spellcheck="false"
        .value=${typed ?? label}
        @input=${({ target }: Event) => {
          const { value } = target as HTMLInputElement;
          set(value, idFor(value));
        }}
        @change=${({ target }: Event) => {
          // A tangram is called by its id, so what was typed is shown as that.
          const { value } = target as HTMLInputElement;
          if (kind === "tangram") set(undefined, idFor(value));
          else set(value.trim(), idFor(value));
        }}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur();
        }}
      /><ha-icon icon="mdi:pencil-outline"></ha-icon>
    </label>`;
  }

  /** What is to be said of one: a different one here, what it does, and what is wrong with it. */
  private about(item: Item): unknown[] {
    const { kind, status, final, problems, warnings } = item;
    if (status === "same") return [];
    const { addresses } = reachOf(final);
    return [
      status === "different" && this.both(item),
      kind === "tangram"
        ? this.reach(final)
        : addresses.length > 0 &&
          html`<p class="reach">
            Look at this first, unless you trust whoever made it: it loads from
            ${addresses.map((one, i) => html`${i ? ", " : ""}<code>${one}</code>`)}.
          </p>`,
      problems.length > 0 && this.wrong(problems),
      warnings.length > 0 &&
        note(
          "warning",
          html`Cards that use it would show an error:
            <ul>
              ${warnings.map((text) => html`<li>${text}</li>`)}
            </ul>`,
        ),
    ].filter((one) => one !== false);
  }

  private wrong(problems: readonly string[]) {
    return note(
      "error",
      html`<ul>
        ${problems.map((text) => html`<li>${text}</li>`)}
      </ul>`,
    );
  }

  /** What to do when a different one is here. */
  private both({ key, label, choice, stays, free, here, final }: Item) {
    if (stays) return html`<p class="dim">${stays}, so both are kept: this one as ${label}.</p>`;
    const replacing = choice?.replace === true;
    const set = (next: Choice) => (this.choices = { ...this.choices, [key]: next });
    return html`<div class="bar" role="radiogroup" aria-label="What to do with ${label}">
        ${toggle("Replace yours", replacing, () => set({ replace: true }))}
        ${toggle("Keep both", !replacing, () => set({ replace: false, id: free() }))}
        ${
          replacing
            ? html`<ha-button
                appearance="plain"
                aria-expanded=${this.showing === key}
                @click=${() => (this.showing = this.showing === key ? undefined : key)}
              >
                What changes
              </ha-button>`
            : nothing
        }
      </div>
      ${replacing && this.showing === key ? diffView(yamlOf(here), yamlOf(final)) : nothing}`;
  }

  /** What it does besides showing entities. It is drawn with none of it before someone says so. */
  private reach(definition: Node) {
    const { actions, addresses, templates, cards } = reachOf(definition);
    const list = (label: string, items: string[]) =>
      items.length
        ? html`<li>
            ${label}: ${items.map((item, i) => html`${i ? ", " : ""}<code>${item}</code>`)}
          </li>`
        : nothing;
    if (!actions.length && !addresses.length && !templates.length && !cards.length) return false;
    return html`<div class="reach">
      <p class="dim">Look at this first, unless you trust whoever made it:</p>
      <ul>
        ${list("Actions it calls", actions)}
        ${list("Addresses elsewhere that it loads or opens", addresses)}
        ${list("Cards of others, which can run scripts with your access", cards)}
      </ul>
      ${
        templates.length
          ? panel(
              templates.length === 1
                ? "A template, which can read any of your entities"
                : `${templates.length} templates, which can read any of your entities`,
              templates.map((text) => html`<pre dir="ltr">${text}</pre>`),
              { icon: "mdi:code-braces" },
            )
          : nothing
      }
    </div>`;
  }

  /** Stores the themes, then the tangrams, which may name them, and opens the first. */
  private async store(themes: Node[], definitions: Node[], first: string): Promise<void> {
    this.busy = true;
    this.problem = undefined;
    const saved: string[] = [];
    try {
      for (const definition of themes) {
        const id = String(definition.theme);
        const revision = await saveTheme(this.hass, definition, this.themes[id]?.revision);
        saved.push(id);
        // The page that opens draws it from the snapshot, which follows a moment later.
        for (let i = 0; i < 60 && this.themes[id]?.revision !== revision; i++)
          await new Promise((resolve) => setTimeout(resolve, 50));
      }
      for (const definition of saveOrder(definitions)) {
        const id = String(definition.tangram);
        const here = this.snapshot.tangrams[id];
        await saveTangram(
          this.hass,
          definition,
          here?.origin === "studio" ? here.revision : undefined,
        );
        saved.push(id);
      }
      navigate(`/tangram-studio/${first}`);
    } catch (error) {
      this.problem = `${messageOf(error)}${saved.length ? ` Imported before this: ${saved.join(", ")}.` : ""}`;
    } finally {
      this.busy = false;
    }
  }
}
define("tgs-import-page", ImportPage);
