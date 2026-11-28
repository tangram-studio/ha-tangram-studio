import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { definitionSchema } from "../schema/tangram";
import type { Snapshot } from "../tangram/registry-client";
import { messageOf, navigate, saveTangram } from "./backend";
import { expose, levelOf, setParam, slug, starter } from "./draft";
import "./preview";
import { GROUPS, groupOf, type Group } from "./levels";
import { ui } from "./ui";

const KINDS: { type: string; label: string; about: string; group: Group }[] = [
  {
    type: "button",
    label: "Button",
    about: "An entity with actions, sub-buttons and a slider",
    group: "card",
  },
  { type: "list", label: "List", about: "Rows of readouts", group: "card" },
  { type: "badges", label: "Badges", about: "A row of small badges", group: "card" },
  { type: "section", label: "Section", about: "A whole section of cards", group: "section" },
  { type: "badge", label: "Badge", about: "For the top of a view", group: "primitive" },
  {
    type: "sub_button",
    label: "Sub-button",
    about: "To use inside buttons and rows",
    group: "primitive",
  },
  { type: "row", label: "Row", about: "To use inside lists", group: "primitive" },
  { type: "slider", label: "Slider", about: "A slider on its own", group: "primitive" },
  { type: "stepper", label: "Plus and minus", about: "To use as a control", group: "primitive" },
  {
    type: "ha_card",
    label: "Any other card",
    about: "Home Assistant's own, or a custom one",
    group: "card",
  },
];

/** Names a tangram, and picks what it starts from. */
class NewPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    name: { state: true },
    from: { state: true },
    pasted: { state: true },
    problem: { state: true },
    busy: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare name: string;
  /** A component's type, `tangram:<id>` or `yaml`. */
  declare from: string;
  declare pasted: unknown;
  declare problem: string | undefined;
  declare busy: boolean;
  private starters?: Record<string, Node>;

  static override styles = [
    ui,
    css`
      :host {
        display: block;
        padding: 16px;
        max-width: 900px;
        margin: 0 auto;
      }
      input,
      select {
        width: 100%;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
        gap: 12px;
      }
      .kinds {
        margin: 16px 0 8px;
      }
      .kinds strong {
        color: var(--primary-text-color);
        font-weight: 500;
      }
      .kind {
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        height: auto;
        padding: 12px;
        gap: 6px;
        text-align: start;
        white-space: normal;
      }
      .stage {
        display: grid;
        align-items: center;
        height: 90px;
        padding: 8px;
        overflow: hidden;
        border-radius: 8px;
        background: var(--primary-background-color);
        pointer-events: none;
        color: var(--primary-text-color);
      }
      .actions {
        margin-top: 20px;
      }
    `,
  ];

  constructor() {
    super();
    this.name = "";
    this.from = "button";
    this.busy = false;
  }

  private get wanted(): string {
    return slug(this.name);
  }

  override render() {
    const id = this.wanted;
    const taken = Object.hasOwn(this.snapshot.tangrams, id);
    const ready =
      id !== "" && !taken && !this.busy && (this.from !== "yaml" || isNode(this.pasted));
    return html`<h3>Name</h3>
      <input
        aria-label="Name"
        placeholder="Reading lamp"
        .value=${this.name}
        @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter" && ready) void this.create();
        }}
      />
      <p class="dim">
        ${
          taken
            ? `There already is a tangram called ${id}.`
            : id
              ? `Its id is ${id}; dashboards refer to it by that.`
              : "Dashboards refer to it by this name."
        }
      </p>
      <h3>Start from</h3>
      ${GROUPS.filter(({ group }) => KINDS.some((kind) => kind.group === group)).map(
        ({ group, title, about }) =>
          html`<p class="dim kinds"><strong>${title}</strong> · ${about}</p>
            <div class="grid">
              ${KINDS.filter((kind) => kind.group === group).map((kind) => this.kind(kind))}
            </div>`,
      )}
      <h3>Or from one you have</h3>
      <select
        aria-label="Start from a tangram"
        @change=${(event: Event) => {
          const { value } = event.target as HTMLSelectElement;
          if (value) this.from = value;
        }}
      >
        <option value="" ?selected=${!this.from.startsWith("tangram:")}>Copy a tangram…</option>
        ${GROUPS.map(({ group, title }) => {
          const ids = Object.keys(this.snapshot.tangrams)
            .filter((other) => groupOf(this.snapshot.tangrams[other]!.definition) === group)
            .sort();
          return ids.length
            ? html`<optgroup label=${title}>
                ${ids.map(
                  (other) =>
                    html`<option
                      value="tangram:${other}"
                      ?selected=${this.from === `tangram:${other}`}
                    >
                      ${other}
                    </option>`,
                )}
              </optgroup>`
            : nothing;
        })}
      </select>
      <h3>Or from YAML</h3>
      <button
        aria-pressed=${this.from === "yaml"}
        @click=${() => (this.from = this.from === "yaml" ? "button" : "yaml")}
      >
        Paste a tangram
      </button>
      ${
        this.from === "yaml"
          ? html`<ha-form
              .hass=${this.hass}
              .data=${{ yaml: this.pasted }}
              .schema=${[{ name: "yaml", selector: { object: {} } }]}
              .computeLabel=${() => ""}
              @value-changed=${(event: CustomEvent<{ value: { yaml?: unknown } }>) => {
                event.stopPropagation();
                this.pasted = event.detail.value.yaml;
              }}
            ></ha-form>`
          : nothing
      }
      ${this.problem ? html`<div class="note error" role="alert">${this.problem}</div>` : nothing}
      <div class="bar actions">
        <button class="primary" ?disabled=${!ready} @click=${() => this.create()}>Create</button>
        <button @click=${() => navigate("/tangram-studio")}>Cancel</button>
      </div>`;
  }

  private kind({ type, label, about }: (typeof KINDS)[number]) {
    return html`<button
      class="kind"
      aria-pressed=${this.from === type}
      @click=${() => (this.from = type)}
    >
      <div class="stage" inert>
        <tgs-studio-preview
          quiet
          .hass=${this.hass}
          .tangrams=${this.previews(type)}
          .instance=${PREVIEW}
        ></tgs-studio-preview>
      </div>
      <strong>${label}</strong>
      <span class="dim">${about}</span>
    </button>`;
  }

  private readonly cache = new Map<string, Snapshot["tangrams"]>();
  private previews(type: string): Snapshot["tangrams"] {
    let tangrams = this.cache.get(type);
    if (!tangrams) {
      const render = this.starter(type);
      const definition = { tangram: "preview", level: levelOf(render, {}), render };
      tangrams = { preview: { file: "preview", definition } };
      this.cache.set(type, tangrams);
    }
    return tangrams;
  }

  private starter(type: string): Node {
    this.starters ??= Object.fromEntries(
      KINDS.map((kind) => {
        const wanted =
          kind.type === "row" ||
          kind.type === "badge" ||
          kind.type === "list" ||
          kind.type === "badges"
            ? "sensor."
            : "light.";
        const found = Object.keys(this.hass.states).find((id) => id.startsWith(wanted));
        return [kind.type, starter(kind.type, found)];
      }),
    );
    return this.starters[type]!;
  }

  private definition(type: string, id: string): Node {
    const render = this.starter(type);
    const draft: Node = { tangram: id, level: levelOf(render, {}), render };
    if (typeof render.entity !== "string") return draft;
    // What differs from place to place is nearly always the entity.
    const { draft: exposed } = expose(draft, ["entity"], { type: "entity" });
    if (type === "slider" || type === "stepper") return exposed;
    // Anything at all; narrowing it is up to whoever makes the tangram.
    return setParam(exposed, "entity", { type: "entity", required: true });
  }

  private async create(): Promise<void> {
    const { from, wanted: id } = this;
    let definition: Node;
    if (from === "yaml") definition = { ...(this.pasted as Node), tangram: id };
    else if (from.startsWith("tangram:")) {
      const entry = this.snapshot.tangrams[from.slice("tangram:".length)];
      definition = { ...(entry?.definition as Node), tangram: id };
    } else definition = this.definition(from, id);

    const parsed = definitionSchema.safeParse(definition);
    if (from === "yaml" && !parsed.success) {
      this.problem = parsed.error.issues
        .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ");
      return;
    }
    this.busy = true;
    try {
      await saveTangram(this.hass, definition);
      navigate(`/tangram-studio/${id}`);
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }
}
const PREVIEW = { type: "custom:tangram-card", tangram: "preview" };
customElements.define("tgs-new-page", NewPage);
