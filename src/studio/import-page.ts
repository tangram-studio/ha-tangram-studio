import { LitElement, css, html, nothing } from "lit";
import { Document } from "yaml";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { definitionSchema, type Definition } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import { complete, isStandard } from "../tangram/extend";
import { ALIASES, idOf, resolveInstance, type Tangrams } from "../tangram/resolve";
import { messageOf, navigate, saveTangram } from "./backend";
import { loadUsers, type User } from "../editor/conditions-editor";
import { lacking, sampleInstance, slug, unique } from "./draft";
import { parseBundle, prepare, saveOrder, statusOf, unfilled, type Parsed } from "./share";
import { namesWithVariants } from "./named";
import { reachOf } from "./reach";
import { namesIn } from "./usage";
import { diffLines } from "./yaml-text";
import { PACKED, unpacked } from "./from-link";
import { note, panel, toggle, ui } from "./ui";

const MARK = { same: "  ", added: "+ ", removed: "- " };
const yamlOf = (value: unknown): string =>
  new Document(value, { version: "1.1" }).toString({ lineWidth: 0 });

/** For a tangram whose id is taken here by a different one: replace that, or take another id. */
type Choice = { replace: true } | { replace: false; id: string };

/** Reads tangrams shared as text, as the Studio's export writes them, and stores them. */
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

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 900px;
        margin: 0 auto;
      }
      ha-code-editor {
        display: block;
        margin: 8px 0;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        overflow: hidden;
        --code-mirror-height: clamp(200px, 100vh - 240px, 720px);
      }
      /* Once there is something to import, what it holds is what matters. */
      .read ha-code-editor {
        --code-mirror-height: 240px;
      }
      .over ha-code-editor {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      .tangram {
        padding: 12px 0;
        border-bottom: 1px solid var(--divider-color);
      }
      .tangram ha-input {
        width: 240px;
      }
      .diff {
        max-height: 40vh;
        overflow: auto;
        margin: 8px 0;
        font-size: 12px;
        line-height: 1.5;
      }
      .diff .added {
        background: color-mix(in srgb, var(--success-color, #43a047) 25%, transparent);
      }
      .diff .removed {
        background: color-mix(in srgb, var(--error-color) 22%, transparent);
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
      .actions {
        justify-content: flex-end;
        margin-top: 24px;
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

  override render() {
    const parsed = this.text.trim() ? parseBundle(this.text) : undefined;
    const read = parsed !== undefined && !("error" in parsed);
    const holds = (event: DragEvent) => event.dataTransfer?.types.includes("Files") === true;
    return html`<div
        class="${read ? "read" : ""} ${this.over ? "over" : ""}"
        @dragover=${(event: DragEvent) => {
          if (!holds(event)) return;
          event.preventDefault();
          this.over = true;
        }}
        @dragleave=${() => (this.over = false)}
        @drop=${this.dropped}
      >
        <div class="bar">
          <p class="dim grow">
            Paste a tangram someone shared, or drop its file here. It may hold several, each after a
            line of ---.
          </p>
          <ha-button
            appearance="plain"
            @click=${() => this.renderRoot.querySelector<HTMLInputElement>("input[type=file]")?.click()}
          >
            <ha-icon slot="start" icon="mdi:file-upload"></ha-icon>Open a file
          </ha-button>
          <input
            type="file"
            accept=".yaml,.yml,text/yaml,application/yaml,text/plain"
            @change=${(event: Event) => void this.open(event.target as HTMLInputElement)}
          />
        </div>
        <ha-code-editor
          mode="yaml"
          dir="ltr"
          aria-label="Tangrams to import"
          .hass=${this.hass}
          .value=${this.text}
          @value-changed=${(event: CustomEvent<{ value: string }>) => {
            event.stopPropagation();
            if (event.detail.value !== this.text) this.read(event.detail.value);
          }}
        ></ha-code-editor>
      </div>
      ${
        parsed === undefined
          ? this.problem
            ? note("error", this.problem)
            : nothing
          : "error" in parsed
            ? note("error", parsed.error)
            : this.plan(parsed)
      }`;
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
  }

  /** Before the text editor sees it, which would put a file's text among what is there. */
  private readonly dropped = {
    capture: true,
    handleEvent: (event: DragEvent) => {
      this.over = false;
      const file = event.dataTransfer?.files[0];
      if (!file) return;
      event.preventDefault();
      event.stopPropagation();
      void file.text().then((text) => this.read(text));
    },
  };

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
    if (this.statusOf(definition) !== "different") return undefined;
    if (tangrams[id]?.origin === "file") {
      const picked = this.choices[id];
      return picked && !picked.replace ? picked : { replace: false, id: this.newId(id) };
    }
    // A standard tangram is on dashboards already: beside it, unless someone says to replace it.
    const own = tangrams[id];
    if (own && (own.origin === "standard" || isStandard(id, own.definition)))
      return this.choices[id] ?? { replace: false, id: this.newId(id) };
    return this.choices[id] ?? { replace: true };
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

  private plan(parsed: Parsed) {
    const { tangrams } = this.snapshot;
    const renames = this.renames(parsed);
    const ids = new Set(parsed.tangrams.map(({ id }) => renames[id] ?? id));
    const bundle = parsed.tangrams.map(({ definition }) => definition);
    const finals = parsed.tangrams.map(({ definition }) =>
      prepare(definition, this.values, renames, bundle),
    );
    const own = Object.fromEntries(
      finals.map((final) => {
        const id = String(final.tangram);
        return [id, { file: id, definition: final }];
      }),
    );
    // One that extends another, here or beside it, is checked and drawn whole.
    const together = complete({ ...tangrams, ...own }, tangrams[ALIASES]);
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
        problems.push(
          ...checked.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
        );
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
        if (!/^[a-z][a-z0-9_]*$/.test(wanted)) problems.push("The new id needs letters first.");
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
    const ready = !this.busy && rows.every((row) => row.status === "same" || !row.problems.length);
    const toSave = rows.filter((row) => row.status !== "same");
    return html`<h2 class="small">
        ${rows.length === 1 ? "The tangram" : `${rows.length} tangrams`}
      </h2>
      ${said.map((row) => this.row(row))}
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
      }
      ${this.problem ? note("error", this.problem) : nothing}
      <div class="bar actions">
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio")}>Cancel</ha-button>
        <ha-button
          ?disabled=${!ready || toSave.length === 0}
          @click=${() =>
            this.store(
              toSave.map((row) => row.final),
              renames[rows[0]!.id] ?? rows[0]!.id,
            )}
        >
          ${toSave.length === 0 ? "Nothing new to import" : `Import ${toSave.length === 1 ? "it" : toSave.length}${doubtful ? " anyway" : ""}`}
        </ha-button>
      </div>`;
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

  private row({
    id,
    final,
    status,
    choice,
    problems,
    warnings,
  }: {
    id: string;
    final: Node;
    status: string;
    choice: Choice | undefined;
    problems: string[];
    warnings: string[];
  }) {
    const here = this.snapshot.tangrams[id];
    // A tangram from a file is changed in its file; an import only adds.
    const fromFile = here?.origin === "file";
    const replacing = choice?.replace === true;
    const set = (next: Choice) => (this.choices = { ...this.choices, [id]: next });
    return html`<div class="tangram">
      <div class="bar">
        <strong class="grow">${id}</strong>
        <span class="tag">
          ${status === "new" ? "New" : status === "same" ? "You have it already" : "Yours is different"}
        </span>
      </div>
      ${
        status === "different"
          ? html`<div class="bar" role="radiogroup" aria-label="What to do with ${id}">
                ${
                  fromFile
                    ? html`<span class="dim"
                        >Yours is in ${here?.file}, so this one takes another id:</span
                      >`
                    : html`${toggle("Replace yours", replacing, () => set({ replace: true }))}
                      ${toggle("Import as", !replacing, () =>
                        set({ replace: false, id: this.newId(id) }),
                      )}`
                }
                ${
                  choice && !choice.replace
                    ? html`<ha-input
                        label="New id"
                        .value=${choice.id}
                        @input=${(event: Event) =>
                          set({
                            replace: false,
                            id: slug((event.target as HTMLInputElement).value),
                          })}
                      ></ha-input>`
                    : nothing
                }
                ${
                  replacing
                    ? html`<ha-button
                        appearance="plain"
                        aria-expanded=${this.showing === id}
                        @click=${() => (this.showing = this.showing === id ? undefined : id)}
                      >
                        What changes
                      </ha-button>`
                    : nothing
                }
              </div>
              ${replacing && this.showing === id ? this.diff(here?.definition, final) : nothing}`
          : nothing
      }
      ${status === "same" ? nothing : this.reach(final)}
      ${
        status !== "same" && problems.length
          ? note(
              "error",
              html`<ul>
                ${problems.map((text) => html`<li>${text}</li>`)}
              </ul>`,
            )
          : nothing
      }
      ${
        status !== "same" && warnings.length
          ? note(
              "warning",
              html`Cards that use it would show an error:
                <ul>
                  ${warnings.map((text) => html`<li>${text}</li>`)}
                </ul>`,
            )
          : nothing
      }
    </div>`;
  }

  /** What it does besides showing entities. Nothing of it is drawn, or runs, before it is imported. */
  private reach(definition: Node) {
    const { actions, addresses, templates, cards } = reachOf(definition);
    const list = (label: string, items: string[]) =>
      items.length
        ? html`<li>
            ${label}: ${items.map((item, i) => html`${i ? ", " : ""}<code>${item}</code>`)}
          </li>`
        : nothing;
    if (!actions.length && !addresses.length && !templates.length && !cards.length)
      return html`<p class="dim">
        It calls no action by name, has no address elsewhere, and no template or other card.
      </p>`;
    return html`<div class="reach">
      <p class="dim">Look at this first, unless you trust whoever made it:</p>
      <ul>
        ${list("Actions it calls", actions)}
        ${list("Addresses elsewhere that it loads or opens", addresses)}
        ${list("Cards of others", cards)}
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

  private diff(from: unknown, to: Node) {
    const lines = diffLines(yamlOf(from), yamlOf(to));
    return html`<pre class="diff" dir="ltr">
${lines.map((line) =>
        line === "gap"
          ? html`<span class="dim"> …</span> `
          : html`<span class=${line.kind}>${MARK[line.kind]}${line.text}</span> `,
      )}</pre>`;
  }

  private async store(definitions: Node[], first: string): Promise<void> {
    this.busy = true;
    this.problem = undefined;
    const saved: string[] = [];
    try {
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
customElements.define("tgs-import-page", ImportPage);
