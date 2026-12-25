import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { likely } from "../ha/likely";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import { isStandard, offeredIn } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import { resolveInstance, type RegistryEntry } from "../tangram/resolve";
import { deleteTangram, messageOf, navigate } from "./backend";
import { lacking, unusable, sampleInstance } from "./draft";
import { entitiesIn, mocksOf, type Mocks } from "./mock";
import "./preview";
import "./export-dialog";
import "./use-dialog";
import { openAsking } from "./pending";
import { ask } from "./dialog";
import { openFresh } from "./fresh";
import { Fitter, moreMenu, note, searchBox, toggle, ui, type MenuEntry } from "./ui";
import { finds, KIND_WORDS } from "./words";
import { levelOf } from "../tangram/level";
import { GROUPS, groupOf, originOf, type Group } from "./levels";
import type { Advice } from "./reuse";
import { firstUse, instancesOf, namesIn, type Root } from "./usage";
import { recall, remember } from "./remembered";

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
    picked: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare roots: Root[] | undefined;
  /** What repeats on the dashboards and among the tangrams; undefined until they are read. */
  declare advice: Advice[] | undefined;
  declare search: string;
  /** The one group shown, or all of them. */
  declare only: Group | "";
  /** Whether the standard tangrams are shown. */
  declare standard: boolean;
  /** Whether what repeats is listed. */
  declare tidying: boolean;
  declare problem: string | undefined;
  /** The tangram whose menu opened a dialog. */
  declare picked: string | undefined;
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

  /** The same instance for as long as the tangrams and where they are used are the same. */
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
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 256px), 1fr));
        gap: 16px;
        margin-top: 8px;
      }
      section {
        margin-top: 24px;
      }
      section > h2 {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }
      h2 > .open {
        display: flex;
        align-items: center;
        gap: 4px;
        margin-inline-start: -4px;
        --mdc-icon-size: 20px;
      }
      .repeat {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 12px 0;
        border-bottom: 1px solid var(--divider-color);
      }
      .levels {
        flex: 1;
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
      /* The menu lies over its tile, beside the link and not in it. */
      .tile {
        position: relative;
        display: grid;
        min-width: 0;
      }
      .tile > .menu {
        position: absolute;
        bottom: 8px;
        inset-inline-end: 8px;
      }
      .meta {
        min-height: 20px;
        padding-inline-end: 32px;
      }
      .empty {
        display: grid;
        justify-items: center;
        gap: 12px;
        max-width: 420px;
        margin: 32px auto;
        text-align: center;
      }
      .empty > ha-icon {
        --mdc-icon-size: 48px;
        color: var(--secondary-text-color);
      }
      .empty > p {
        margin: 0;
      }
      .stage {
        position: relative;
        height: 144px;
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
        font-size: 14px;
        line-height: 20px;
      }
      .meta {
        margin-top: auto;
        font-size: 12px;
      }
      .bar > .find {
        flex: 0 1 280px;
        min-width: 160px;
      }
      /* On a phone the levels have a line of their own, under the search and what makes a new one. */
      @media (max-width: 700px) {
        .bar > .find {
          flex: 1;
          min-width: 0;
        }
        @media (max-width: 500px) {
          .bar > .find {
            flex-basis: 100%;
          }
        }
        .levels {
          order: 1;
          flex: 1 1 100%;
        }
      }
      ha-alert {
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
    this.only = remembered();
    this.standard = recall(STANDARD) !== "hidden";
    this.tidying = false;
  }

  /** Cards and tangrams that one tangram with inputs would do for, each a press away from it. */
  private repeats() {
    const advice = this.advice ?? [];
    return html`<ha-dialog
      .open=${this.tidying}
      .headerTitle=${"Repeated cards"}
      width="medium"
      @closed=${(event: Event) => {
        if (event.target === event.currentTarget) this.tidying = false;
      }}
    >
      ${advice.map(
        ({ message, places, joined }) =>
          html`<div class="repeat">
            <div class="grow">
              ${message}
              <div class="dim">${places.join(" · ")}</div>
            </div>
            <ha-button
              appearance="plain"
              @click=${() => {
                this.tidying = false;
                openFresh(namesIn(this.snapshot.tangrams), {
                  ...joined,
                  touched: true,
                  message: "One tangram for all of them. Save it, and use it in their place.",
                });
              }}
              >Make it one tangram</ha-button
            >
          </div>`,
      )}
      <ha-dialog-footer slot="footer">
        <ha-button slot="primaryAction" appearance="plain" @click=${() => (this.tidying = false)}
          >Close</ha-button
        >
      </ha-dialog-footer>
    </ha-dialog>`;
  }

  override render() {
    const { tangrams, errors, shadowed = {} } = this.snapshot;
    const wanted = this.search.trim();
    const ids = offeredIn(tangrams);
    const found = ids.filter((id) => !wanted || finds(wanted, this.text(id), KIND_WORDS));
    const levels = new Map(ids.map((id) => [id, groupOf(tangrams[id]!.definition, tangrams)]));
    const count = (group: Group) => found.filter((id) => levels.get(id) === group).length;
    const groups = GROUPS.filter(({ group }) => count(group) > 0);
    const only = groups.some(({ group }) => group === this.only) ? this.only : "";
    const shown = found.filter((id) => !only || levels.get(id) === only);
    const standard = (id: string) => isStandard(id, tangrams[id]!.definition);
    const owners = [
      { title: "Yours", ids: shown.filter((id) => !standard(id)), open: true },
      // Looked for, the standard ones are shown too.
      { title: "Standard", ids: shown.filter(standard), open: this.standard || wanted !== "" },
    ].filter((one) => one.ids.length);
    const advice = this.advice ?? [];
    return html`<div class="bar">
        ${searchBox("Search", this.search, (text) => (this.search = text))}
        <span role="group" aria-label="Show" class="bar levels">
          ${[
            { group: "" as const, title: "All", many: found.length },
            ...groups.map(({ group, title }) => ({ group, title, many: count(group) })),
          ].map(({ group, title, many }) =>
            toggle(`${title} ${many}`, only === group, () => this.choose(group)),
          )}
        </span>
        <ha-button @click=${() => navigate("/tangram-studio/_new")}>
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>New tangram
        </ha-button>
        ${moreMenu(
          [
            { value: "import", label: "Import", icon: "mdi:import" },
            { value: "reload", label: "Reload files", icon: "mdi:refresh" },
            ...(advice.length
              ? [
                  {
                    value: "repeats",
                    label: `Repeated cards: ${advice.length}`,
                    icon: "mdi:content-duplicate",
                  },
                ]
              : []),
            { value: "compatibility", label: "Check compatibility", icon: "mdi:stethoscope" },
          ],
          (value) => {
            if (value === "reload") void this.reload();
            else if (value === "repeats") this.tidying = true;
            else navigate(`/tangram-studio/_${value}`);
          },
        )}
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
        owners.length
          ? owners.map(
              ({ title, ids: of, open }) =>
                html`<section aria-label=${title}>
                  <h2>
                    ${
                      title === "Standard"
                        ? html`<button
                            class="open"
                            aria-expanded=${open ? "true" : "false"}
                            @click=${() => this.show(!this.standard)}
                          >
                            <ha-icon
                              icon=${open ? "mdi:chevron-down" : "mdi:chevron-right"}
                            ></ha-icon
                            >${title}
                          </button>`
                        : title
                    }
                    <span class="count">${of.length}</span>
                  </h2>
                  ${
                    open
                      ? html`<div class="grid">
                          ${of.map((id) => this.card(id, tangrams[id]!, levels.get(id)!))}
                        </div>`
                      : nothing
                  }
                </section>`,
            )
          : ids.length
            ? html`<div class="empty">
                <ha-icon icon="mdi:magnify-close"></ha-icon>
                <p>Nothing matches "${wanted}".</p>
                <ha-button appearance="plain" @click=${() => (this.search = "")}
                  >Clear search</ha-button
                >
              </div>`
            : html`<div class="empty">
                <ha-icon icon="mdi:puzzle-outline"></ha-icon>
                <p>
                  A tangram is a blueprint for components: make one, use it in many places, and
                  change them all by changing it.
                </p>
                <ha-button @click=${() => navigate("/tangram-studio/_new")}>New tangram</ha-button>
              </div>`
      }
      ${this.dialogs()}`;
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

  private readonly texts = new WeakMap<RegistryEntry, { roots: unknown; text: string }>();
  /** What a tangram is found by: its name, what it says it is, its parts, and its entities. */
  private text(id: string): string {
    const entry = this.snapshot.tangrams[id]!;
    const kept = this.texts.get(entry);
    if (kept && kept.roots === this.roots) return kept.text;
    const { file, definition } = entry;
    const parsed = definitionSchema.safeParse(definition);
    const texts = [id.replaceAll("_", " "), file];
    if (parsed.success) {
      const { instance, mocks } = this.sample(id, entry, parsed.data);
      const drawn = resolveInstance(instance, this.snapshot.tangrams);
      texts.push(parsed.data.description ?? "", ...(drawn.ok ? typesIn(drawn.config) : []));
      for (const one of drawn.ok ? entitiesIn(drawn.config) : []) {
        const name = mocks[one]?.attributes?.friendly_name ?? this.hass.states[one]?.attributes;
        texts.push(
          one.split(".")[0]!.replaceAll("_", " "),
          typeof name === "string" ? name : String((name as Node | undefined)?.friendly_name ?? ""),
        );
      }
    }
    const text = texts.join(" ");
    this.texts.set(entry, { roots: this.roots, text });
    return text;
  }

  private card(id: string, entry: RegistryEntry, level: Group) {
    const parsed = definitionSchema.safeParse(entry.definition);
    // Every instance counts, so two cards in one section are two uses, as in the About panel.
    const uses = this.roots && instancesOf(id, this.roots, this.snapshot.tangrams).length;
    const url = `/tangram-studio/${id}`;
    return html`<div class="tile">
      <a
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
          >${[LEVEL_WORDS[level], placeOf(id, entry)].filter(Boolean).join(" · ")}${
            uses === undefined
              ? ""
              : uses === 0
                ? " · Not used"
                : uses === 1
                  ? " · 1 use"
                  : ` · ${uses} uses`
          }</span
        >
      </a>
      <span class="menu"
        >${moreMenu(this.actions(id, entry), (what) => void this.act(id, what), `More for ${id}`)}</span
      >
    </div>`;
  }

  /** What can be done with a tangram without opening it, as its editor offers it. */
  private actions(id: string, { origin, definition }: RegistryEntry): MenuEntry[] {
    const own = origin === "studio" && !isStandard(id, definition);
    return [
      ...(groupOf(definition, this.snapshot.tangrams) === "broken"
        ? []
        : [
            {
              value: "use",
              label: "Use on a dashboard",
              icon: "mdi:view-dashboard-edit-outline",
            },
            { value: "copy", label: "Duplicate", icon: "mdi:content-copy" },
            { value: "export", label: "Export", icon: "mdi:export" },
          ]),
      ...(own
        ? [
            { value: "rename", label: "Rename", icon: "mdi:rename-outline" },
            { value: "delete", label: "Delete", icon: "mdi:delete-outline", danger: true },
          ]
        : []),
    ];
  }

  private async act(id: string, what: string): Promise<void> {
    if (what === "copy" || what === "rename" || what === "delete") return openAsking(id, what);
    this.picked = id;
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement & { open(): void }>(`tgs-${what}-dialog`)?.open();
  }

  private dialogs() {
    const { tangrams } = this.snapshot;
    const id = this.picked;
    const parsed =
      id === undefined ? undefined : definitionSchema.safeParse(tangrams[id]?.definition);
    if (id === undefined || !parsed?.success) return nothing;
    const use = firstUse(id, this.roots, tangrams);
    const entities = likely(this.hass.states);
    const instance = sampleInstance(parsed.data, id, use?.params ?? {}, entities, use?.slots);
    const drawn = resolveInstance(instance, tangrams);
    return html`<tgs-export-dialog
        .hass=${this.hass}
        .tangrams=${tangrams}
        .tangram=${id}
      ></tgs-export-dialog>
      <tgs-use-dialog
        .hass=${this.hass}
        .tangram=${id}
        .level=${levelOf(parsed.data, tangrams)}
        .instance=${instance}
        .made=${drawn.ok ? entitiesIn(drawn.config).filter((one) => !this.hass.states[one]) : []}
      ></tgs-use-dialog>`;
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
    // One picked before the dashboards were read could not be of a use on them.
    if (!sample || sample.roots !== this.roots) {
      const use = firstUse(id, this.roots, this.snapshot.tangrams);
      const instance = sampleInstance(
        definition,
        id,
        use?.params ?? {},
        likely(this.hass.states),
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
              roots: this.roots,
            }
          : { instance, mocks: {}, missing, roots: this.roots };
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
  roots: Root[] | undefined;
}

const LEVEL_WORDS: Record<Group, string> = {
  section: "Section",
  card: "Card",
  part: "Part",
  broken: "",
};
/** Where it is kept, where that is not the Studio, nor as it came with the integration. */
const placeOf = (id: string, entry: RegistryEntry): string => {
  const origin = originOf(id, entry);
  return ["Studio", "Standard"].includes(origin)
    ? ""
    : origin.replace(/^Standard, (.)/, (_, first: string) => first.toUpperCase());
};

/** The types of the parts in something drawn. */
function typesIn(config: unknown): string[] {
  const found = new Set<string>();
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk);
    else if (isNode(value)) {
      if (typeof value.type === "string") found.add(value.type.replaceAll("_", " "));
      for (const key of ["slider", "menu", "stepper"]) if (value[key]) found.add(key);
      Object.values(value).forEach(walk);
    }
  };
  walk(config);
  return [...found];
}

const SHOWN = "tangram-studio:list-shown";
const STANDARD = "tangram-studio:list-standard";
function remembered(): Group | "" {
  const group = recall(SHOWN) as Group | null;
  return GROUPS.some((known) => known.group === group) ? group! : "";
}
