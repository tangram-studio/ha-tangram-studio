import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import { live } from "lit/directives/live.js";
import { labelFor } from "../editor/forms";
import { THEME_DEFAULTS } from "../tangram/theme-defaults";
import { THEME_GROUPS, THEME_VARIABLES, styleKey, type Theme } from "../tangram/themes";
import "./css-value";
import { recall, remember } from "./remembered";
import { COLUMNS, namesSet, valueAt, valueProblem, type Column } from "./theme-draft";
import { styleProblem } from "./style-values";
import { iconButton, linkStyles, searchBox, ui } from "./ui";

export type Listed = "none" | "all" | "set";
/** Which settings are listed. */
const LISTINGS: readonly { value: Listed; label: string }[] = [
  { value: "none", label: "Collapse all" },
  { value: "all", label: "Expand all" },
  { value: "set", label: "Only what is set" },
];
const LISTED = "tangram-studio:theme-settings";

/** A variable's name in words. */
export const labelOf = (name: string): string =>
  labelFor(styleKey(name)).replace(/^Sub (?=[a-z])/, "Sub-button ");

const wantedIn = (search: string): string =>
  search
    .trim()
    .toLowerCase()
    .replace(/^--tangram-/, "");

const matches = (wanted: string, name: string, group: string): boolean =>
  name.includes(wanted.replaceAll(" ", "-")) ||
  `${group} ${labelOf(name)}`.toLowerCase().includes(wanted);

/** Whether a part's style takes a value: a list offers no others. */
const accepted = (name: string, text: string): boolean => styleProblem(name, text) === undefined;

/** Whether any setting has this in its name, of these groups or of all. */
export const hasSetting = (search: string, among?: readonly string[]): boolean =>
  THEME_GROUPS.some(
    ({ label, variables }) =>
      (!among || among.includes(label)) &&
      variables.some((name) => matches(wantedIn(search), name, label)),
  );

/** What the Studio puts on the lines of a part's style: what gives a value, and its buttons. */
export interface LineParts {
  /** Whether something else gives the value: a parameter, or an item of a repeat. */
  given(name: string): boolean;
  /** In place of the value, where something else gives it. */
  instead(name: string): TemplateResult | undefined;
  /** At the end of the line. */
  end(name: string): TemplateResult | typeof nothing;
  /** Why the value cannot be used. */
  problem(name: string): string | undefined;
}

/**
 * Every theme variable with its value, in groups that open: the settings of a theme on the Themes
 * page, and of one part's style in the editor. Says `setting-set` with a value that was changed, and
 * `setting-change` when one that is only read is pressed.
 */
export class SettingsList extends LitElement {
  static override properties = {
    theme: { attribute: false },
    under: { attribute: false },
    underName: {},
    follows: { type: Boolean },
    over: { attribute: false },
    editable: { type: Boolean },
    first: { attribute: false },
    holds: { type: Boolean },
    parts: { attribute: false },
    search: {},
    listed: { state: true },
    cards: { attribute: false },
    apart: { state: true },
    rest: { state: true },
  };
  /** The values shown. */
  declare theme: Theme;
  /** What stands in the fields that have no value: what is under these. */
  declare under: Theme | undefined;
  declare underName: string;
  /** What is under it is listed as if it were set: changes that are new start from its lines. */
  declare follows: boolean;
  /** The add-ons on top of these, in order: what they set is what the cards have. */
  declare over: readonly { name: string; theme: Theme }[];
  declare editable: boolean;
  /** The groups that matter most here; the rest are behind a button. All of them without it. */
  declare first: readonly string[] | undefined;
  /** Whether it holds other parts, so that the rest matter too. */
  declare holds: boolean;
  /** For a part's style, which has one value for both modes, and is searched from outside. */
  declare parts: LineParts | undefined;
  /** What the settings listed are narrowed to. */
  declare search: string;
  /** Which settings the groups list: remembered, and the same when looking and when editing. */
  declare listed: Listed;
  /** The groups that list other ones than the rest. */
  declare cards: Readonly<Record<string, Listed>>;
  /** The variables shown with fields for light and dark of their own, beside those that have some. */
  declare apart: Readonly<Record<string, readonly Column[]>>;
  /** Whether the groups behind the button are shown. */
  declare rest: boolean;
  /** Settings that had a value while they could be changed: one emptied stays in the list. */
  private kept = new Set<string>();

  static override styles = [
    ui,
    linkStyles,
    css`
      :host {
        display: block;
        container-type: inline-size;
      }
      /* How much of a group is set, in the colours of the bars before its settings. */
      summary > .said {
        display: flex;
        align-items: center;
        justify-content: end;
        gap: 12px;
      }
      .meter {
        display: flex;
        flex: none;
        width: 72px;
        height: 4px;
        border-radius: 999px;
        overflow: hidden;
      }
      .meter > i {
        flex: 0 1 0;
        min-width: 4px;
        background: var(--primary-color);
      }
      .meter > .under {
        background: color-mix(in srgb, var(--primary-color) 35%, transparent);
      }
      .meter > .left {
        min-width: 0;
        background: var(--divider-color);
      }
      .count {
        flex: none;
        width: 48px;
        font-variant-numeric: tabular-nums;
      }
      @media (forced-colors: active) {
        .meter > i {
          background: Highlight;
          forced-color-adjust: none;
        }
        .meter > .under {
          background: GrayText;
        }
        .meter > .left {
          background: Canvas;
        }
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
        grid-template-columns: minmax(130px, 3fr) minmax(0, 5fr) 40px;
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
      @container (max-width: 480px) {
        .meter {
          width: 40px;
        }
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
      /* The icon in the room of a colour's dot, its text under the values. */
      .wins {
        display: flex;
        align-items: center;
        gap: 12px;
        font-size: 12px;
        --mdc-icon-size: 16px;
      }
      .wins ha-icon {
        flex: none;
        width: 20px;
        text-align: center;
      }
      .rest {
        margin-top: 12px;
      }
      .row > .end {
        display: flex;
        justify-content: end;
        min-width: 40px;
      }
      .row .bound {
        flex: 1;
        min-height: 40px;
        /* Its text under the values, past the room of their dots. */
        margin-inline-start: 16px;
        padding: 4px 16px;
      }
      /* As the other buttons of a line. */
      @media (hover: hover) {
        .row ha-icon-button.link:not(.on) {
          opacity: var(--tgs-line-buttons);
        }
      }
    `,
  ];

  constructor() {
    super();
    this.underName = "";
    this.follows = false;
    this.over = [];
    this.editable = false;
    this.search = "";
    const listed = recall(LISTED);
    this.listed = LISTINGS.find(({ value }) => value === listed)?.value ?? "set";
    this.cards = {};
    this.apart = {};
    this.rest = false;
  }

  /** Another theme is shown, or the changing ended: what was kept in the list for it goes. */
  forget(search: boolean): void {
    if (search) this.search = "";
    this.apart = {};
    this.kept = new Set();
  }

  protected override willUpdate(changed: PropertyValues): void {
    // A part's style is folded until it is asked for, whatever the Themes page lists.
    if (!this.hasUpdated && this.parts) this.listed = "none";
    if ((changed.has("theme") || changed.has("editable")) && this.editable)
      for (const name of namesSet(this.theme)) this.kept.add(name);
  }

  /** Shows a variable's field, whatever hides it, and puts the focus in it. */
  async goTo(name: string, mode: string): Promise<void> {
    const group = THEME_GROUPS.find(({ variables }) => variables.includes(name));
    this.kept.add(name);
    if (group && this.listedIn(group.label) === "none") this.fold(group.label, "set");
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

  /** Says it too: where this list comes and goes, what is open is kept outside of it. */
  private fold(label: string, listed: Listed): void {
    this.cards = { ...this.cards, [label]: listed };
    this.say("setting-folds", this.cards);
  }

  private say(type: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail }));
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
    this.fold(label, listed);
    for (const name of variables) this.kept.delete(name);
  }

  /** The groups by themselves, or with what lists and finds them over them. */
  override render() {
    const { theme, editable, first } = this;
    const wanted = wantedIn(this.search);
    const set = new Set([
      ...namesSet(theme),
      ...(this.parts ? [...THEME_VARIABLES].filter(this.parts.given) : []),
    ]);
    const under = this.follows && this.under ? namesSet(this.under) : new Set<string>();
    const found = (name: string, label: string) => matches(wanted, name, label);
    // Those that matter most first, the others after them as the Themes page has them.
    const place = (label: string) =>
      first?.includes(label) ? first.indexOf(label) : THEME_GROUPS.length;
    const groups = THEME_GROUPS.filter(({ label, variables }) =>
      wanted
        ? (!first || this.holds || first.includes(label)) &&
          variables.some((name) => found(name, label))
        : !first || this.rest || first.includes(label) || variables.some((name) => set.has(name)),
    ).sort((a, b) => place(a.label) - place(b.label));
    const behind = wanted || !this.holds ? 0 : THEME_GROUPS.length - groups.length;
    const alike =
      !wanted && THEME_GROUPS.every(({ label }) => this.listedIn(label) === this.listed);
    const listing = html`<div class="bar listing">
      ${searchBox("Find a setting", this.search, (text) => (this.search = text))}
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
    </div>`;
    return html`${this.parts ? nothing : listing}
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
      const says = `${own} of ${variables.length} set${rests ? `, ${rests} from ${this.underName}` : ""}`;
      const rest = variables.length - names.length;
      const open = names.length > 0;
      return html`<details
        class="fold"
        .open=${live(open)}
        @toggle=${(event: Event) => {
          const now = (event.target as HTMLDetailsElement).open;
          if (wanted || now === open) return;
          const opened = this.listed === "all" || !given.length ? "all" : "set";
          // Closed and opened again, it has what it had.
          this.fold(label, now ? opened : "none");
        }}
      >
        <summary>
          <span>${label}</span>
          <span class="said" title=${says}>
            <span class="meter" aria-hidden="true"
              >${own ? html`<i style="flex-grow: ${own}"></i>` : nothing}${
                rests ? html`<i class="under" style="flex-grow: ${rests}"></i>` : nothing
              }<i class="left" style="flex-grow: ${variables.length - own - rests}"></i
            ></span>
            <span class="count" aria-hidden="true">${own} / ${variables.length}</span>
            <span class="spoken">${says}</span>
          </span>
        </summary>
        ${names.map((name) => this.row(name))}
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
    })}
    ${
      behind
        ? html`<ha-button
            class="rest"
            size="s"
            appearance="plain"
            @click=${() => (this.rest = true)}
          >
            <ha-icon slot="start" icon="mdi:chevron-down"></ha-icon>More, for what is inside it
          </ha-button>`
        : nothing
    }`;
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

  /**
   * A setting with its values: one for both modes, and those of a mode that has its own. The same
   * lines whether they can be changed here or not, so nothing moves when a change is started.
   */
  private row(name: string) {
    if (this.parts) return this.line(this.parts, name);
    const { theme, editable, under: look } = this;
    const problem = editable
      ? COLUMNS.map(({ column }) => valueProblem(name, valueAt(theme, column, name))).find(Boolean)
      : undefined;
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
          this.say("setting-set", { name, column, text: event.detail });
        }}
      ></tgs-css-value>`;
    });
    const [kind, says] = namesSet(theme).has(name)
      ? ["set", "set"]
      : look && namesSet(look).has(name)
        ? ["under", `from ${this.underName}`]
        : ["usual", "default"];
    const modes = lines.filter(({ column }) => column !== "values").length === 2;
    return html`<div
      class="row ${kind} ${editable ? "" : "fixed"}"
      @click=${
        editable
          ? this.intoLine
          : (event: Event) => {
              const { mode } = event.target as { mode?: string };
              this.say("setting-change", { name, mode: mode ?? "" });
            }
      }
    >
      ${this.named(name, says, problem)}
      <span class="cells">${cells}${this.wins(name)}</span>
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
              () => this.say("setting-change", { name, mode: "" }),
              false,
              `Change ${labelOf(name)}`,
            )
      }
    </div>`;
  }

  /** What an add-on on top makes of a setting, in place of what is on its line. */
  private wins(name: string) {
    const top = this.over.findLast(({ theme }) => namesSet(theme).has(name));
    if (!top) return nothing;
    const at = (column: Column) => valueAt(top.theme, column, name);
    const both = at("values");
    const [light, dark] = [at("light") || both, at("dark") || both];
    const value = [...new Set([light, dark])].filter(Boolean).join(" and ");
    return html`<span class="dim wins"
      ><ha-icon icon="mdi:layers-outline"></ha-icon>${value}, from ${top.name}</span
    >`;
  }

  /**
   * A setting of a part's style: one value for both modes, in place of all that is under it. Where
   * that differs in light and dark, both are said.
   */
  private line({ instead, end, problem }: LineParts, name: string) {
    const { under } = this;
    const value = valueAt(this.theme, "values", name);
    const usual = THEME_DEFAULTS[name]!;
    const [usualLight, usualDark] = typeof usual === "string" ? [usual, usual] : usual;
    const from = (column: Column) =>
      under && (valueAt(under, column, name) || valueAt(under, "values", name));
    const [light, dark] = [from("light"), from("dark")];
    const apart = (light || usualLight) !== (dark || usualDark);
    const given = instead(name);
    const wrong = problem(name);
    const [kind, says] =
      value || given
        ? ["set", "set"]
        : light || dark
          ? ["under", `from ${this.underName}`]
          : ["usual", "default"];
    return html`<div class="row ${kind}" @click=${this.intoLine}>
      ${this.named(name, says, wrong)}
      <span class="cells"
        >${
          given ??
          html`<tgs-css-value
            .name=${name}
            .label=${labelOf(name)}
            .value=${value}
            .given=${apart ? "" : light || ""}
            .usual=${usualLight}
            .modes=${apart ? [light || usualLight, dark || usualDark] : undefined}
            .accepts=${accepted}
            .invalid=${wrong !== undefined}
            @value-set=${(event: CustomEvent<string>) =>
              this.say("setting-set", { name, column: "values", text: event.detail })}
          ></tgs-css-value>`
        }</span
      >
      <span class="end">${end(name)}</span>
    </div>`;
  }

  /** A press on a line, beside its field, is one on the field. */
  private intoLine(event: Event): void {
    const line = event.currentTarget as HTMLElement;
    // Not one on a button or a link of the line.
    if (!(event.target as HTMLElement).closest("tgs-css-value, .end, .bound"))
      line.querySelector<HTMLElement>("tgs-css-value")?.focus();
  }
}
customElements.define("tgs-settings", SettingsList);
