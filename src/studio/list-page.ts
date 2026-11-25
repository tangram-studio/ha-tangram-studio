import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import type { RegistryEntry } from "../tangram/resolve";
import { deleteTangram, messageOf, navigate } from "./backend";
import { sampleInstance } from "./draft";
import "./preview";
import { ui } from "./ui";
import { usagesOf, type Root } from "./usage";

/** Every tangram there is, drawn. */
class ListPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    search: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  declare search: string;
  declare problem: string | undefined;
  /** The same instance for as long as the tangrams are the same. */
  private samples = new WeakMap<RegistryEntry, Record<string, unknown>>();

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 1400px;
        margin: 0 auto;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
        gap: 16px;
        margin-top: 16px;
      }
      .card {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 14px;
        border-radius: 12px;
        border: 1px solid var(--divider-color);
        background: var(--card-background-color);
        cursor: pointer;
        color: inherit;
        text-decoration: none;
      }
      .card:hover {
        border-color: var(--primary-color);
      }
      .stage {
        display: grid;
        align-items: center;
        height: 170px;
        padding: 12px;
        border-radius: 8px;
        overflow: hidden;
        background: var(--primary-background-color);
        pointer-events: none;
        /* A long section fades out instead of being cut. */
        mask-image: linear-gradient(#000 85%, transparent);
      }
      .stage.tall {
        align-items: start;
      }
      input {
        flex: 1;
        min-width: 140px;
        max-width: 420px;
      }
      .note {
        margin-top: 12px;
      }
      strong {
        font-weight: 500;
        overflow-wrap: anywhere;
      }
    `,
  ];

  constructor() {
    super();
    this.search = "";
  }

  override render() {
    const { tangrams, errors, shadowed = {} } = this.snapshot;
    const wanted = this.search.trim().toLowerCase();
    const ids = Object.keys(tangrams).sort();
    const shown = ids.filter((id) => !wanted || this.text(id).includes(wanted));
    return html`<div class="bar">
        <input
          type="search"
          placeholder="Search ${ids.length} tangrams"
          aria-label="Search"
          .value=${this.search}
          @input=${(event: Event) => (this.search = (event.target as HTMLInputElement).value)}
        />
        <button class="primary" @click=${() => navigate("/tangram-studio/_new")}>
          <ha-icon icon="mdi:plus"></ha-icon>New tangram
        </button>
        <button @click=${() => this.reload()}>Reload files</button>
      </div>
      ${
        errors.length
          ? html`<div class="note error" role="alert">
              <ul>
                ${errors.map(
                  ({ file, message }) => html`<li><strong>${file}</strong>: ${message}</li>`,
                )}
              </ul>
              ${Object.entries(shadowed).map(
                ([id, entry]) =>
                  html`<button class="danger" @click=${() => this.drop(id, entry)}>
                    Delete the Studio's copy of ${id}
                  </button>`,
              )}
            </div>`
          : nothing
      }
      ${this.problem ? html`<div class="note error" role="alert">${this.problem}</div>` : nothing}
      ${
        shown.length
          ? html`<div class="grid">${shown.map((id) => this.card(id, tangrams[id]!))}</div>`
          : html`<p class="dim">
              ${
                ids.length
                  ? "Nothing matches."
                  : "A tangram is a blueprint for components: make one, use it in many places, and change them all by changing it."
              }
            </p>`
      }`;
  }

  private async reload(): Promise<void> {
    try {
      await this.hass.callService("tangram_studio", "reload", {});
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }

  private text(id: string): string {
    const { file, definition } = this.snapshot.tangrams[id]!;
    const about = isNode(definition) ? String(definition.description ?? "") : "";
    return `${id} ${id.replaceAll("_", " ")} ${file} ${about}`.toLowerCase();
  }

  private card(id: string, entry: RegistryEntry) {
    const parsed = definitionSchema.safeParse(entry.definition);
    const uses = this.roots && usagesOf(id, this.roots, this.snapshot.tangrams).length;
    const url = `/tangram-studio/${id}`;
    return html`<a
      class="card"
      href=${url}
      @click=${(event: MouseEvent) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        navigate(url);
      }}
    >
      <div class="stage ${parsed.success && parsed.data.level === "section" ? "tall" : ""}" inert>
        ${
          parsed.success
            ? html`<tgs-studio-preview
                quiet
                .hass=${this.hass}
                .tangrams=${this.snapshot.tangrams}
                .instance=${this.sample(id, entry, parsed.data)}
              ></tgs-studio-preview>`
            : html`<p class="dim">This tangram has an error.</p>`
        }
      </div>
      <strong>${id}</strong>
      ${
        parsed.success && parsed.data.description
          ? html`<span class="dim">${parsed.data.description}</span>`
          : nothing
      }
      <span class="bar">
        ${parsed.success ? html`<span class="tag">${parsed.data.level}</span>` : nothing}
        <span class="tag">${entry.origin === "studio" ? "Studio" : entry.file}</span>
        ${
          uses === undefined
            ? nothing
            : html`<span class="tag">${uses === 1 ? "1 use" : `${uses} uses`}</span>`
        }
      </span>
    </a>`;
  }

  private sample(
    id: string,
    entry: RegistryEntry,
    definition: Parameters<typeof sampleInstance>[0],
  ): Record<string, unknown> {
    let instance = this.samples.get(entry);
    if (!instance) {
      instance = sampleInstance(
        definition,
        id,
        givenIn(id, this.roots),
        Object.keys(this.hass.states),
      );
      if (this.roots) this.samples.set(entry, instance);
    }
    return instance;
  }

  private async drop(id: string, entry: RegistryEntry): Promise<void> {
    if (!window.confirm(`Delete the Studio's copy of ${id}? The file is not touched.`)) return;
    try {
      await deleteTangram(this.hass, id, entry.revision ?? "");
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }
}
customElements.define("tgs-list-page", ListPage);

/** Real parameters to preview with, from the first place the tangram is used. */
export function givenIn(id: string, roots: readonly Root[] | undefined): Record<string, unknown> {
  const root = roots?.find(({ config }) => config.tangram === id && isNode(config.params));
  return (root?.config.params as Record<string, unknown> | undefined) ?? {};
}
