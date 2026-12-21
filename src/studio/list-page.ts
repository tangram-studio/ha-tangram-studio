import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import type { RegistryEntry } from "../tangram/resolve";
import { deleteTangram, messageOf, navigate } from "./backend";
import { lacking, sampleInstance } from "./draft";
import { mocksOf, type Mocks } from "./mock";
import "./preview";
import { ask } from "./dialog";
import { note, toggle, ui } from "./ui";
import { GROUPS, groupOf, type Group } from "./levels";
import type { Advice } from "./reuse";
import { givenIn, instancesOf, type Root } from "./usage";

/** Every tangram there is, drawn. */
class ListPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    advice: { attribute: false },
    search: { state: true },
    only: { state: true },
    problem: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  /** What repeats on the dashboards and among the tangrams; undefined until they are read. */
  declare advice: Advice[] | undefined;
  declare search: string;
  /** The one group shown, or all of them. */
  declare only: Group | "";
  declare problem: string | undefined;
  /** The same instance for as long as the tangrams are the same. */
  private samples = new WeakMap<RegistryEntry, Sample>();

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
        margin-top: 8px;
      }
      .grid.of-section {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 440px), 1fr));
      }
      .grid.of-part {
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
      }
      .grid.of-part .stage {
        height: 110px;
      }
      .grid.of-section .stage {
        height: 260px;
      }
      section {
        margin-top: 24px;
      }
      section > h2 {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }
      .tabs {
        margin-top: 16px;
      }
      .count {
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .card {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 16px;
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
        /* As wide as the card, whatever the tangram inside would like. */
        grid-template-columns: minmax(0, 1fr);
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
      .bar > ha-input {
        flex: 1;
        min-width: 160px;
        max-width: 420px;
      }
      ha-alert {
        margin-top: 12px;
      }
      ha-alert summary {
        cursor: pointer;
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
    this.only = remembered();
  }

  /** Settings and cards repeated where a theme, a tangram or a parameter would say it once. */
  private repeats() {
    const advice = this.advice ?? [];
    if (!advice.length) return nothing;
    return note(
      "warning",
      html`<details class="repeats">
        <summary>
          ${advice.length === 1 ? "1 thing repeats" : `${advice.length} things repeat`}: say each
          once, in a theme, a tangram or a parameter
        </summary>
        <ul>
          ${advice.map(
            ({ message, places }) =>
              html`<li>${message} <span class="dim">${places.join(" · ")}</span></li>`,
          )}
        </ul>
      </details>`,
    );
  }

  override render() {
    const { tangrams, errors, shadowed = {} } = this.snapshot;
    const wanted = this.search.trim().toLowerCase();
    const ids = Object.keys(tangrams).sort();
    const found = ids.filter((id) => !wanted || this.text(id).includes(wanted));
    const grouped = new Map<Group, string[]>(GROUPS.map(({ group }) => [group, []]));
    for (const id of found) {
      const entry = tangrams[id]!;
      grouped.get(entry.origin === "shipped" ? "standard" : groupOf(entry.definition))!.push(id);
    }
    const groups = GROUPS.filter(({ group }) => grouped.get(group)!.length > 0);
    const only = groups.some(({ group }) => group === this.only) ? this.only : "";
    const shown = groups.filter(({ group }) => !only || group === only);
    return html`<div class="bar">
        <ha-input
          type="search"
          placeholder="Search ${ids.length} tangrams"
          .accessibleLabel=${"Search"}
          with-clear
          .value=${this.search}
          @input=${(event: Event) => (this.search = (event.target as HTMLInputElement).value)}
        >
          <ha-icon slot="start" icon="mdi:magnify"></ha-icon>
        </ha-input>
        <ha-button @click=${() => navigate("/tangram-studio/_new")}>
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>New tangram
        </ha-button>
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio/_import")}>
          <ha-icon slot="start" icon="mdi:import"></ha-icon>Import
        </ha-button>
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio/_themes")}>
          <ha-icon slot="start" icon="mdi:palette-outline"></ha-icon>Themes
        </ha-button>
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio/_compatibility")}>
          <ha-icon slot="start" icon="mdi:stethoscope"></ha-icon>Compatibility
        </ha-button>
        <ha-button appearance="plain" @click=${() => this.reload()}>
          <ha-icon slot="start" icon="mdi:refresh"></ha-icon>Reload files
        </ha-button>
      </div>
      ${
        groups.length > 1
          ? html`<div class="bar tabs" role="group" aria-label="Show">
              ${[
                { group: "" as const, title: "All", count: found.length },
                ...groups.map(({ group, title }) => ({
                  group,
                  title,
                  count: grouped.get(group)!.length,
                })),
              ].map(({ group, title, count }) =>
                toggle(`${title} ${count}`, only === group, () => this.choose(group)),
              )}
            </div>`
          : nothing
      }
      ${
        errors.length
          ? note(
              "error",
              html`<ul>
                  ${errors.map(
                    ({ file, message }) => html`<li><strong>${file}</strong>: ${message}</li>`,
                  )}
                </ul>
                ${Object.entries(shadowed).map(
                  ([id, entry]) =>
                    html`<ha-button
                      variant="danger"
                      appearance="plain"
                      @click=${() => this.drop(id, entry)}
                    >
                      Delete the Studio's copy of ${id}
                    </ha-button>`,
                )}`,
            )
          : nothing
      }
      ${this.problem ? note("error", this.problem) : nothing} ${this.repeats()}
      ${
        shown.length
          ? shown.map(
              ({ group, title, about }) =>
                html`<section aria-label=${title}>
                  <h2>${title} <span class="count">${grouped.get(group)!.length}</span></h2>
                  <p class="dim">${about}</p>
                  <div class="grid of-${group}">
                    ${grouped.get(group)!.map((id) => this.card(id, tangrams[id]!))}
                  </div>
                </section>`,
            )
          : html`<p class="dim">
              ${
                ids.length
                  ? "Nothing matches."
                  : "A tangram is a blueprint for components: make one, use it in many places, and change them all by changing it."
              }
            </p>`
      }`;
  }

  private choose(group: Group | ""): void {
    this.only = group;
    try {
      localStorage.setItem(SHOWN, group);
    } catch {
      // Not remembered, then.
    }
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
    // Every instance counts, so two cards in one section are two uses, as in the About panel.
    const uses = this.roots && instancesOf(id, this.roots, this.snapshot.tangrams).length;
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
          !parsed.success
            ? html`<p class="dim">This tangram has an error.</p>`
            : this.sample(id, entry, parsed.data).missing.length
              ? html`<p class="dim">
                  Nothing in this house fits
                  ${this.sample(id, entry, parsed.data).missing.join(", ")}: pick one in its editor
                  to see it.
                </p>`
              : html`<tgs-studio-preview
                  quiet
                  demo
                  .hass=${this.hass}
                  .tangrams=${this.snapshot.tangrams}
                  .instance=${this.sample(id, entry, parsed.data).instance}
                  .mocks=${this.sample(id, entry, parsed.data).mocks}
                ></tgs-studio-preview>`
        }
      </div>
      <strong>${id}</strong>
      ${
        parsed.success && parsed.data.description
          ? html`<span class="dim">${parsed.data.description}</span>`
          : nothing
      }
      <span class="bar">
        <span class="tag"
          >${entry.origin === "studio" ? "Studio" : entry.origin === "shipped" ? "Standard" : entry.file}</span
        >
        ${
          uses === undefined
            ? nothing
            : html`<span class="tag">${uses === 1 ? "1 use" : `${uses} uses`}</span>`
        }
      </span>
    </a>`;
  }

  /**
   * What the list draws a tangram with: its first use's parameters; with no use, its first variant,
   * made-up states and all; else values picked from this house. `missing` names the required
   * parameters nothing could fill.
   */
  private sample(
    id: string,
    entry: RegistryEntry,
    definition: Parameters<typeof sampleInstance>[0] & { variants?: Record<string, unknown> },
  ): Sample {
    let sample = this.samples.get(entry);
    if (!sample) {
      const given = givenIn(id, this.roots, this.snapshot.tangrams);
      const instance = sampleInstance(definition, id, given, Object.keys(this.hass.states));
      const variant = Object.values(definition.variants ?? {}).find(isNode);
      const missing = lacking(definition, instance);
      sample =
        variant && (missing.length || !Object.keys(given).length)
          ? {
              instance: {
                ...instance,
                params: isNode(variant.params) ? variant.params : {},
                slots: isNode(variant.slots) ? variant.slots : {},
              },
              mocks: isNode(variant.states) ? mocksOf(variant.states, this.hass.states) : {},
              missing: [],
            }
          : { instance, mocks: {}, missing };
      if (this.roots) this.samples.set(entry, sample);
    }
    return sample;
  }

  private async drop(id: string, entry: RegistryEntry): Promise<void> {
    const sure = await ask({
      title: `Delete ${id}?`,
      text: "This deletes the Studio's copy. The file is not touched.",
      yes: "Delete",
      danger: true,
    });
    if (!sure) return;
    try {
      await deleteTangram(this.hass, id, entry.revision ?? "");
      this.problem = undefined;
    } catch (error) {
      this.problem = messageOf(error);
    }
  }
}
customElements.define("tgs-list-page", ListPage);

interface Sample {
  instance: Record<string, unknown>;
  mocks: Mocks;
  missing: string[];
}

const SHOWN = "tangram-studio:list-shown";
function remembered(): Group | "" {
  try {
    const group = localStorage.getItem(SHOWN) as Group | null;
    return GROUPS.some((known) => known.group === group) ? group! : "";
  } catch {
    return "";
  }
}
