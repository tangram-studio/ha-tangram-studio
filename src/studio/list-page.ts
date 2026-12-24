import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { isNode } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { offeredIn } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import type { RegistryEntry } from "../tangram/resolve";
import { deleteTangram, messageOf, navigate } from "./backend";
import { lacking, unusable, sampleInstance } from "./draft";
import { mocksOf, type Mocks } from "./mock";
import "./preview";
import { ask } from "./dialog";
import { Fitter, moreMenu, note, toggle, ui } from "./ui";
import { GROUPS, groupOf, originOf, type Group } from "./levels";
import type { Advice } from "./reuse";
import { firstUse, instancesOf, type Root } from "./usage";

/** Every tangram there is, drawn. */
class ListPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    roots: { attribute: false },
    advice: { attribute: false },
    search: { state: true },
    only: { state: true },
    standard: { state: true },
    tidying: { state: true },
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
  /** Whether the standard tangrams are shown, each at its level. */
  declare standard: boolean;
  /** Whether what repeats is listed. */
  declare tidying: boolean;
  declare problem: string | undefined;
  /** Makes each preview small enough to fit its stage. */
  private readonly fitter = new Fitter();

  override updated(): void {
    this.fitter.watch(this.renderRoot);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.fitter.stop();
  }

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
        height: 112px;
      }
      .grid.of-section .stage {
        height: 264px;
      }
      section {
        margin-top: 24px;
      }
      section > h2 {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }
      .chips {
        margin-top: 16px;
      }
      .standard {
        display: flex;
        /* As tall as the button that comes beside it. */
        min-height: 32px;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        cursor: pointer;
      }
      .count {
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      .card {
        display: flex;
        flex-direction: column;
        gap: 4px;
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
        position: relative;
        height: 168px;
        margin-bottom: 8px;
        border-radius: 8px;
        overflow: hidden;
        background: var(--primary-background-color);
        pointer-events: none;
      }
      .stage > p {
        margin: 0;
        padding: 12px;
      }
      /* Until the dashboards are read, and with them what to draw it with: nothing for the moment that
         usually takes, then a card's faint outline, which stays as it is. */
      .waiting {
        position: absolute;
        inset: 50% 12px auto;
        height: 56px;
        transform: translateY(-50%);
        border-radius: 12px;
        background: var(--divider-color);
        opacity: 0.4;
        animation: appear 1s ease-out 1.2s backwards;
      }
      @keyframes appear {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .waiting {
          animation: none;
        }
      }
      /* The tangram at its own width, made smaller to fit the stage when it is taller, and centred. */
      .fit {
        position: absolute;
        top: 50%;
        left: 50%;
        width: calc(100% - 24px);
        transform: translate(-50%, -50%) scale(var(--fit, 1));
      }
      @media (prefers-reduced-motion: no-preference) {
        .fit {
          animation: appear 0.5s ease-out;
        }
      }
      .fit[cut] {
        top: 12px;
        transform: translate(-50%, 0) scale(var(--fit, 1));
        transform-origin: top;
      }
      .stage:has(> .fit[cut]) {
        mask-image: linear-gradient(#000 75%, transparent);
      }
      .about {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        overflow: hidden;
        height: calc(2 * 20px);
        font-size: 14px;
        line-height: 20px;
      }
      .meta {
        font-size: 12px;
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
    this.standard = recall(STANDARD) !== "hidden";
    this.tidying = false;
  }

  /** Settings and cards repeated where a theme, a tangram or a parameter would say it once. */
  private repeats() {
    const advice = this.advice ?? [];
    if (!advice.length || !this.tidying) return nothing;
    return note(
      "info",
      html`<p>Say each of these once, in a theme, a tangram or a parameter.</p>
        <ul>
          ${advice.map(
            ({ message, places }) =>
              html`<li>${message} <span class="dim">${places.join(" · ")}</span></li>`,
          )}
        </ul>`,
    );
  }

  override render() {
    const { tangrams, errors, shadowed = {} } = this.snapshot;
    const wanted = this.search.trim().toLowerCase();
    const ids = offeredIn(tangrams);
    const found = ids.filter(
      (id) =>
        (this.standard || !["shipped", "standard"].includes(tangrams[id]!.origin ?? "")) &&
        (!wanted || this.text(id).includes(wanted)),
    );
    const grouped = new Map<Group, string[]>(GROUPS.map(({ group }) => [group, []]));
    for (const id of found) grouped.get(groupOf(tangrams[id]!.definition))!.push(id);
    const groups = GROUPS.filter(({ group }) => grouped.get(group)!.length > 0);
    const only = groups.some(({ group }) => group === this.only) ? this.only : "";
    const shown = groups.filter(({ group }) => !only || group === only);
    const advice = this.advice ?? [];
    return html`<div class="bar">
        <ha-input
          type="search"
          placeholder="Search"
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
        ${moreMenu(
          [
            { value: "import", label: "Import", icon: "mdi:import" },
            { value: "reload", label: "Reload files", icon: "mdi:refresh" },
          ],
          (value) =>
            value === "import" ? navigate("/tangram-studio/_import") : void this.reload(),
        )}
      </div>
      <div class="bar chips">
        <span role="group" aria-label="Show" class="bar">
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
        </span>
        <label class="standard">
          <ha-switch
            .checked=${this.standard}
            @change=${(event: Event) => this.show((event.target as HTMLInputElement).checked)}
          ></ha-switch>
          Standard
        </label>
        ${
          advice.length
            ? html`<ha-button
                size="s"
                appearance="plain"
                variant="neutral"
                aria-expanded=${this.tidying ? "true" : "false"}
                @click=${() => (this.tidying = !this.tidying)}
              >
                <ha-icon slot="start" icon="mdi:content-duplicate"></ha-icon>
                ${advice.length === 1 ? "1 repeated part" : `${advice.length} repeated parts`}
              </ha-button>`
            : nothing
        }
      </div>
      ${this.repeats()}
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
      ${this.problem ? note("error", this.problem) : nothing}
      ${
        shown.length
          ? shown.map(
              ({ group, title }) =>
                html`<section aria-label=${title}>
                  <h2>${title} <span class="count">${grouped.get(group)!.length}</span></h2>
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
    remember(SHOWN, group);
  }

  private show(standard: boolean): void {
    this.standard = standard;
    remember(STANDARD, standard ? "shown" : "hidden");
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
      <div class="stage" inert aria-busy=${this.roots ? "false" : "true"}>
        ${
          !parsed.success
            ? html`<p class="dim">This tangram has an error.</p>`
            : !this.roots
              ? html`<div class="waiting"></div>`
              : this.sample(id, entry, parsed.data).missing.length
                ? html`<p class="dim">
                    Nothing in this house fits
                    ${this.sample(id, entry, parsed.data).missing.join(", ")}: pick one in its
                    editor to see it.
                  </p>`
                : html`<div class="fit">
                    <tgs-studio-preview
                      quiet
                      demo
                      .hass=${this.hass}
                      .tangrams=${this.snapshot.tangrams}
                      .instance=${this.sample(id, entry, parsed.data).instance}
                      .mocks=${this.sample(id, entry, parsed.data).mocks}
                    ></tgs-studio-preview>
                  </div>`
        }
      </div>
      <strong>${id}</strong>
      <span class="about dim">${parsed.success ? (parsed.data.description ?? "") : ""}</span>
      <span class="meta dim"
        >${originOf(id, entry)}${
          uses === undefined ? "" : uses === 1 ? ", 1 use" : `, ${uses} uses`
        }</span
      >
    </a>`;
  }

  /**
   * What the list draws a tangram with, once the dashboards are read, so it is drawn once: what its first use gives it; with no use, or one that leaves
   * out something it needs or names an entity that is not here, its first variant, made-up states and all; else values picked from this house. `missing` names the required
   * parameters nothing could fill.
   */
  private sample(
    id: string,
    entry: RegistryEntry,
    definition: Parameters<typeof sampleInstance>[0] & { variants?: Record<string, unknown> },
  ): Sample {
    let sample = this.samples.get(entry);
    if (!sample) {
      const use = firstUse(id, this.roots, this.snapshot.tangrams);
      const instance = sampleInstance(
        definition,
        id,
        use?.params ?? {},
        Object.keys(this.hass.states),
        use?.slots,
      );
      const variant = Object.values(definition.variants ?? {}).find(isNode);
      const missing = lacking(definition, instance);
      sample =
        variant && (!use || unusable(definition, use, this.hass.states))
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
      this.samples.set(entry, sample);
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
const STANDARD = "tangram-studio:list-standard";
function remembered(): Group | "" {
  const group = recall(SHOWN) as Group | null;
  return GROUPS.some((known) => known.group === group) ? group! : "";
}
function recall(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Not remembered, then.
  }
}
