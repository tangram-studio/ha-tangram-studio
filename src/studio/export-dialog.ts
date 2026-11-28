import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import type { Tangrams } from "../tangram/resolve";
import { loadUsers, type User } from "../editor/conditions-editor";
import type { Path } from "./draft";
import {
  bundleOf,
  canBeParam,
  exportBundle,
  findIds,
  keyOf,
  userKey,
  usersIn,
  type Choice,
  type Found,
} from "./share";
import { ui } from "./ui";

/** Where in a tangram a value is, for people: `sub_buttons 1 › entity`. */
export const placeOf = (path: Path): string =>
  path
    .slice(path[0] === "render" ? 1 : 0)
    .map((part) => (typeof part === "number" ? String(part + 1) : part))
    .join(" › ") || "render";

/**
 * Shows a tangram as text to share, with every tangram it uses, and no entity ids of this house:
 * each one written into it becomes a parameter or a placeholder, as the person picks here.
 */
class ExportDialog extends LitElement {
  static override properties = {
    hass: { attribute: false },
    tangrams: { attribute: false },
    tangram: {},
    choices: { state: true },
    copied: { state: true },
    users: { state: true },
  };
  declare hass: Hass;
  declare tangrams: Tangrams;
  declare tangram: string;
  declare choices: Record<string, Choice>;
  declare copied: boolean | string;
  /** This house's users, to name the ones its conditions show to. */
  declare users: User[] | undefined;

  static override styles = [
    ui,
    css`
      dialog {
        width: min(760px, calc(100vw - 32px));
        max-height: calc(100vh - 32px);
        padding: 20px;
        border: none;
        border-radius: 12px;
        background: var(--card-background-color);
        color: var(--primary-text-color);
        box-shadow: 0 8px 32px rgb(0 0 0 / 35%);
      }
      dialog::backdrop {
        background: rgb(0 0 0 / 40%);
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th,
      td {
        padding: 6px 8px 6px 0;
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
        max-height: 320px;
        overflow: auto;
        margin: 8px 0;
        padding: 10px;
        border-radius: 8px;
        background: var(--primary-background-color);
        font-size: 12px;
      }
      .end {
        justify-content: flex-end;
        margin-top: 12px;
      }
    `,
  ];

  constructor() {
    super();
    this.choices = {};
    this.copied = false;
  }

  /** Opens it afresh. */
  open(): void {
    this.choices = {};
    this.copied = false;
    void loadUsers(this.hass).then((users) => (this.users = users));
    void this.updateComplete.then(() => this.renderRoot.querySelector("dialog")?.showModal());
  }

  override updated(changed: PropertyValues<this>): void {
    if (changed.has("tangrams")) this.copied = false;
  }

  override render() {
    const bundle = this.tangrams[this.tangram] ? bundleOf(this.tangram, this.tangrams) : [];
    const found = bundle.flatMap((definition) => findIds(definition));
    const fixed = found.filter((one) => one.kind !== "default");
    const defaults = found.filter((one) => one.kind === "default");
    const { text, fills } = exportBundle(
      bundle,
      this.choicesWithDefaults(bundle),
      this.hass.states,
    );
    const others = bundle.slice(1).map((one) => String(one.tangram));
    const hasVariants = bundle.some((one) => one.variants !== undefined);
    const users = usersIn(bundle);
    return html`<dialog aria-labelledby="title" @close=${() => (this.copied = false)}>
      <h2 id="title">Export ${this.tangram}</h2>
      <p class="dim">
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
                  <th>Shared as</th>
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
                  <th>Shared as</th>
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
      }
      <pre dir="ltr" tabindex="0" aria-label="The text to share">${text}</pre>
      <div class="bar end">
        ${
          typeof this.copied === "string"
            ? html`<span class="grow" role="alert">${this.copied}</span>`
            : this.copied
              ? html`<span class="grow dim" role="status">Copied</span>`
              : nothing
        }
        <button @click=${() => this.copy(text)}>
          <ha-icon icon="mdi:content-copy"></ha-icon>Copy
        </button>
        <button @click=${() => this.download(text)}>
          <ha-icon icon="mdi:download"></ha-icon>Download
        </button>
        <button @click=${() => this.renderRoot.querySelector("dialog")?.close()}>Close</button>
      </div>
    </dialog>`;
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
            ? html`<select
                aria-label="Share ${where} as"
                @change=${(event: Event) => {
                  const value = (event.target as HTMLSelectElement).value as Choice;
                  this.choices = { ...this.choices, [key]: value };
                }}
              >
                <option value="param" ?selected=${choice === "param"}>A parameter</option>
                <option value="fill" ?selected=${choice === "fill"}>To fill in on import</option>
              </select>`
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
        <select
          aria-label="Share ${name ?? id} as"
          @change=${(event: Event) => {
            const value = (event.target as HTMLSelectElement).value as Choice;
            this.choices = { ...this.choices, [key]: value };
          }}
        >
          <option value="fill" ?selected=${choice === "fill"}>To fill in on import</option>
          <option value="keep" ?selected=${choice === "keep"}>Keep the id</option>
        </select>
      </td>
    </tr>`;
  }

  private choicesWithDefaults(bundle: readonly Node[]): Record<string, Choice> {
    const out: Record<string, Choice> = {};
    for (const id of usersIn(bundle)) out[userKey(id)] = this.choices[userKey(id)] ?? "fill";
    for (const one of bundle.flatMap((definition) => findIds(definition))) {
      if (canBeParam(one, bundle)) out[keyOf(one)] = this.choices[keyOf(one)] ?? "param";
    }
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
    link.download = `${this.tangram}.yaml`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
}
customElements.define("tgs-export-dialog", ExportDialog);
