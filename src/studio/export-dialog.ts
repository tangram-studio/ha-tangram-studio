import { define } from "../define";
import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { themeLabel, type ThemeEntry } from "../tangram/themes";
import { loadUsers, type User } from "../editor/conditions-editor";
import type { Path } from "./draft";
import {
  bundleOf,
  canBeParam,
  defaultChoices,
  exportBundle,
  findIds,
  keyOf,
  userKey,
  usersIn,
  type Choice,
  type Found,
} from "./share";
import { themesNamed, themesText } from "./share-themes";
import { choose, segments, ui } from "./ui";

/** Where in a tangram a value is, for people: `sub_buttons 1 › entity`. */
export const placeOf = (path: Path): string =>
  path
    .slice(path[0] === "render" ? 1 : 0)
    .map((part) => (typeof part === "number" ? String(part + 1) : part))
    .join(" › ") || "render";

/** A theme as it is on the page, saved or not. */
export interface ThemeToShare {
  title: string;
  definition: unknown;
  /** An add-on's other way to go: joined with the look it is shown on. */
  joined?: { look: string; definition: unknown };
}

/**
 * Shows a tangram as text to share, with every tangram it uses, and no entity ids of this house:
 * each one written into it becomes a parameter or a placeholder, as the person picks here.
 */
class ExportDialog extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangrams: { attribute: false },
    tangram: {},
    themes: { attribute: false },
    theme: { attribute: false },
    whole: { state: true },
    choices: { state: true },
    copied: { state: true },
    users: { state: true },
    opened: { state: true },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  declare tangram: string | undefined;
  /** The themes here: those of its own that a tangram names go with it. */
  declare themes: Readonly<Record<string, ThemeEntry>> | undefined;
  /** A theme to share, in place of a tangram: null on a page that has none to share yet. */
  declare theme: ThemeToShare | null | undefined;
  /** An add-on is shared as a look, with what is under it. */
  declare whole: boolean;
  declare choices: Record<string, Choice>;
  declare copied: boolean | string;
  /** This house's users, to name the ones its conditions show to. */
  declare users: User[] | undefined;
  declare opened: boolean;

  static override styles = [
    ui,
    css`
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        padding: 8px 8px 8px 0;
        text-align: start;
        vertical-align: middle;
      }
      th {
        font-weight: 500;
        color: var(--secondary-text-color);
      }
      code {
        font-family: var(--ha-font-family-code, monospace);
        overflow-wrap: anywhere;
      }
      pre {
        /* As much of the text as the window has room for; the rest scrolls. */
        max-height: max(320px, 100vh - 360px);
        overflow: auto;
        margin: 8px 0;
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-background-color);
        font-size: 12px;
      }
      td ha-select {
        width: 100%;
      }
      .copied {
        min-height: 20px;
      }
    `,
  ];

  constructor() {
    super();
    this.choices = {};
    this.copied = false;
    this.whole = false;
    this.opened = false;
  }

  /** Opens it afresh. */
  open(): void {
    this.choices = {};
    this.copied = false;
    this.whole = false;
    void loadUsers(this.hass).then((users) => (this.users = users));
    this.opened = true;
  }

  override updated(changed: PropertyValues<this>): void {
    if (
      changed.has("tangrams") ||
      changed.has("themes") ||
      changed.has("theme") ||
      changed.has("whole")
    )
      this.copied = false;
  }

  override render() {
    if (this.theme === null) return nothing;
    if (this.theme) return this.themeDialog(this.theme);
    const { tangram = "", tangrams, themes = {} } = this;
    const bundle = tangrams[tangram] ? bundleOf(tangram, tangrams) : [];
    const found = bundle.flatMap((definition) => findIds(definition));
    const fixed = found.filter((one) => one.kind !== "default");
    const defaults = found.filter((one) => one.kind === "default");
    const { text: made, fills } = exportBundle(
      bundle,
      this.choicesWithDefaults(bundle),
      this.hass.states,
    );
    const named = themesNamed(bundle, themes);
    const text = [made, ...(named.length ? [this.themeText(named)] : [])].join("---\n");
    const others = [
      ...bundle.slice(1).map((one) => String(one.tangram)),
      ...named.map((id) => `the theme ${themeLabel(themes, id)}`),
    ];
    const hasVariants = bundle.some((one) => one.variants !== undefined);
    const users = usersIn(bundle);
    return this.dialog(
      tangram,
      text,
      html`<p class="dim">
          The text below is the tangram to share, without the entity ids of this house. Whoever
          imports it in their Studio picks their own entities, and users.
        </p>
        ${
          others.length
            ? html`<p>
                It uses ${others.join(", ")}, so ${others.length === 1 ? "it goes" : "they go"} with
                it.
              </p>`
            : nothing
        }
        ${
          fixed.length
            ? html`<h3>Entities written into it</h3>
                <table>
                  <tr>
                    <th>Where</th>
                    <th>Entity</th>
                    <th><span class="dim">How it is shared</span></th>
                  </tr>
                  ${fixed.map((one) => this.row(one, bundle))}
                </table>`
            : nothing
        }
        ${
          users.length
            ? html`<h3>Users its conditions show it to</h3>
                <table>
                  <tr>
                    <th>User</th>
                    <th><span class="dim">How it is shared</span></th>
                  </tr>
                  ${users.map((id) => this.userRow(id))}
                </table>`
            : nothing
        }
        ${
          defaults.length || hasVariants
            ? html`<ul class="dim">
                ${
                  defaults.length
                    ? html`<li>
                        Defaults that name an entity are left out:
                        ${[...new Set(defaults.map((one) => `${one.tangram} › ${one.path[1]}`))].join(", ")}.
                      </li>`
                    : nothing
                }
                ${
                  hasVariants
                    ? html`<li>
                        Variants keep their made-up states, with ids such as light.example_1 and the
                        states of real entities copied without their names.
                      </li>`
                    : nothing
                }
              </ul>`
            : nothing
        }
        ${
          Object.keys(fills).length
            ? html`<p class="dim">
                To fill in on import:
                ${Object.entries(fills)
                  .map(
                    ([name, fill]) =>
                      `${name} (${fill.kind === "user" ? "a user" : fill.domain || "an entity"})`,
                  )
                  .join(", ")}.
              </p>`
            : nothing
        }`,
    );
  }

  private themeText(ids: readonly string[]): string {
    return themesText(ids.map((id) => this.themes?.[id]?.definition ?? { theme: id }));
  }

  private themeDialog({ title, definition, joined }: ThemeToShare) {
    return this.dialog(
      title,
      themesText([this.whole && joined ? joined.definition : definition]),
      html`<p class="dim">
          The text below is the theme to share, as it is shown now. Whoever gets it pastes it, or
          opens its file, under Import on their Themes page.
          ${
            joined
              ? `An add-on has only what it changes, for any look; a full look has the rest of ${joined.look} too.`
              : nothing
          }
        </p>
        ${
          joined
            ? segments(
                "What is shared",
                [
                  { value: "alone", label: "As an add-on" },
                  { value: "joined", label: "As a full look" },
                ],
                this.whole ? "joined" : "alone",
                (value) => (this.whole = value === "joined"),
              )
            : nothing
        }`,
    );
  }

  /** The text to share, with what is to be said about it, and the ways to take it along. */
  private dialog(title: string, text: string, about: unknown) {
    return html`<ha-dialog
      .open=${this.opened}
      .headerTitle=${`Export ${title}`}
      width="large"
      @closed=${() => {
        this.opened = false;
        this.copied = false;
      }}
    >
      ${about}
      <pre dir="ltr" tabindex="0" aria-label="The text to share">${text}</pre>
      <p class="copied ${typeof this.copied === "string" ? "" : "dim"}" role="status">
        ${typeof this.copied === "string" ? this.copied : this.copied ? "Copied" : ""}
      </p>
      <ha-dialog-footer slot="footer">
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => (this.opened = false)}
          >Close</ha-button
        >
        <ha-button slot="secondaryAction" appearance="plain" @click=${() => this.download(text)}>
          <ha-icon slot="start" icon="mdi:download"></ha-icon>Download
        </ha-button>
        <ha-button slot="primaryAction" @click=${() => void this.copy(text)}>
          <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>Copy
        </ha-button>
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  private row(one: Found, bundle: readonly Node[]) {
    const key = keyOf(one);
    const param = canBeParam(one, bundle);
    const choice = param ? (this.choices[key] ?? "param") : "fill";
    const where = `${bundle.length > 1 ? `${one.tangram} › ` : ""}${placeOf(one.path)}`;
    return html`<tr>
      <td>${where}</td>
      <td><code>${one.id}</code></td>
      <td>
        ${
          param
            ? choose(
                `Share ${where} as`,
                choice,
                [
                  { value: "param", label: "An input" },
                  { value: "fill", label: "To fill in on import" },
                ],
                (value) => (this.choices = { ...this.choices, [key]: value as Choice }),
              )
            : html`<span
                title=${
                  one.kind === "text"
                    ? "It is inside a text, such as a template"
                    : "Another tangram here uses this one, and does not pass a value for it"
                }
                >To fill in on import</span
              >`
        }
      </td>
    </tr>`;
  }

  private userRow(id: string) {
    const key = userKey(id);
    const choice = this.choices[key] ?? "fill";
    const name = this.users?.find((user) => user.id === id)?.name;
    return html`<tr>
      <td>${name ?? html`<code>${id}</code>`}</td>
      <td>
        ${choose(
          `Share ${name ?? id} as`,
          choice,
          [
            { value: "fill", label: "To fill in on import" },
            { value: "keep", label: "Keep the id" },
          ],
          (value) => (this.choices = { ...this.choices, [key]: value as Choice }),
        )}
      </td>
    </tr>`;
  }

  private choicesWithDefaults(bundle: readonly Node[]): Record<string, Choice> {
    const out = defaultChoices(bundle);
    for (const key of Object.keys(out)) out[key] = this.choices[key] ?? out[key]!;
    return out;
  }

  private async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied = true;
    } catch {
      this.copied = "The browser did not allow copying. Select the text and copy it instead.";
    }
  }

  private download(text: string): void {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "application/yaml" }));
    link.download = `${this.theme ?? this.tangram}.yaml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
define("tgs-export-dialog", ExportDialog);
