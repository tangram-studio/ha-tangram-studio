import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import { offeredIn, without } from "../tangram/extend";
import type { Snapshot } from "../tangram/registry-client";
import { messageOf, navigate, saveTangram } from "./backend";
import { expose, levelOf, setParam, slug, starter } from "./draft";
import "./preview";
import { GALLERY_STATES } from "./theme-gallery";
import { GROUPS, groupOf, type Group } from "./levels";
import { choose, Fitter, note, ui } from "./ui";

const KINDS: { type: string; label: string; about: string; group: Group }[] = [
  {
    type: "button",
    label: "Button",
    about: "An entity with actions, sub-buttons and a slider",
    group: "card",
  },
  { type: "list", label: "List", about: "Rows of readouts", group: "card" },
  { type: "badges", label: "Badges", about: "A row of small badges", group: "card" },
  {
    type: "picture",
    label: "Picture",
    about: "A camera, artwork or image, with parts over it",
    group: "card",
  },
  {
    type: "group",
    label: "Group",
    about: "Cards under a title, such as a room",
    group: "card",
  },
  {
    type: "tabs",
    label: "Tabs",
    about: "Cards in tabs, one tab's at a time",
    group: "card",
  },
  {
    type: "popup",
    label: "Pop-up",
    about: "Cards that open over the dashboard",
    group: "card",
  },
  {
    type: "nav_bar",
    label: "Nav bar",
    about: "Badges at the bottom of the view",
    group: "card",
  },
  { type: "section", label: "Section", about: "A whole section of cards", group: "section" },
  { type: "badge", label: "Badge", about: "For the top of a view", group: "part" },
  {
    type: "sub_button",
    label: "Sub-button",
    about: "To use inside buttons and rows",
    group: "part",
  },
  { type: "row", label: "Row", about: "To use inside lists", group: "part" },
  { type: "slider", label: "Slider", about: "A slider on its own", group: "part" },
  { type: "stepper", label: "Plus and minus", about: "To use as a control", group: "part" },
  { type: "heading", label: "Heading", about: "A title over cards", group: "card" },
  {
    type: "stack",
    label: "Stack",
    about: "Parts in one card, such as a list with a footer",
    group: "card",
  },
  {
    type: "divider",
    label: "Divider",
    about: "A line between parts of a stack",
    group: "part",
  },
  {
    type: "spacer",
    label: "Spacer",
    about: "Room that pushes what follows to the far end of a row",
    group: "part",
  },
  {
    type: "graph",
    label: "Graph",
    about: "A history line edge to edge, under a list or a button in a stack",
    group: "part",
  },
  {
    type: "forecast",
    label: "Forecast",
    about: "The coming days or hours of the weather, side by side",
    group: "part",
  },
  {
    type: "ha_card",
    label: "Any other card",
    about: "Home Assistant's own, or a custom one",
    group: "card",
  },
];

/** A start's level, as its tile names it. */
const LEVEL: Record<Group, string> = {
  section: "Section",
  card: "Card",
  part: "Part",
  broken: "",
};

/** Names a tangram, and picks what it starts from. */
class NewPage extends LitElement {
  static override properties = {
    hass: { attribute: false },
    snapshot: { attribute: false },
    name: { state: true },
    from: { state: true },
    problem: { state: true },
    busy: { state: true },
  };
  declare hass: Hass;
  declare snapshot: Snapshot;
  declare name: string;
  /** A component's type, or `tangram:<id>`. */
  declare from: string;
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
      ha-input,
      ha-select {
        display: block;
        width: 100%;
      }
      .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
        gap: 12px;
      }
      .kind {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        padding: 12px;
        gap: 8px;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        background: var(--card-background-color);
      }
      .kind:hover {
        background: color-mix(in srgb, var(--primary-text-color) 4%, var(--card-background-color));
      }
      /* Chosen: the outline is drawn outside the border, so nothing moves. */
      .kind[aria-pressed="true"] {
        border-color: var(--primary-color);
        box-shadow: 0 0 0 1px var(--primary-color);
      }
      .kind strong {
        font-weight: 500;
      }
      .kind .check {
        position: absolute;
        top: 4px;
        inset-inline-end: 4px;
        z-index: 1;
        color: var(--primary-color);
        background: var(--card-background-color);
        border-radius: 50%;
      }
      .name {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
      }
      .level {
        font-size: 12px;
        color: var(--secondary-text-color);
      }
      /* The start at a tile's width, made smaller to fit when it is taller, and centred. */
      .stage {
        position: relative;
        height: 120px;
        overflow: hidden;
        border-radius: 8px;
        background: var(--primary-background-color);
        pointer-events: none;
        color: var(--primary-text-color);
      }
      .fit {
        position: absolute;
        top: 50%;
        left: 50%;
        width: calc(100% - 24px);
        transform: translate(-50%, -50%) scale(var(--fit, 1));
      }
      .actions {
        justify-content: flex-end;
        margin-top: 24px;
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
    const ready = id !== "" && !taken && !this.busy;
    return html`<ha-input
        label="Name"
        placeholder="Reading lamp"
        .value=${this.name}
        @input=${(event: Event) => (this.name = (event.target as HTMLInputElement).value)}
        @keydown=${(event: KeyboardEvent) => {
          if (event.key === "Enter" && ready) void this.create();
        }}
      ></ha-input>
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
      <div class="grid">
        ${GROUPS.flatMap(({ group }) => KINDS.filter((kind) => kind.group === group)).map((kind) =>
          this.kind(kind),
        )}
      </div>
      <h3>Or from one you have</h3>
      ${choose(
        "Copy a tangram",
        this.from.startsWith("tangram:") ? this.from : "",
        GROUPS.flatMap(({ group, title }) =>
          offeredIn(this.snapshot.tangrams)
            .filter((other) => groupOf(this.snapshot.tangrams[other]!.definition) === group)
            .map((other) => ({ value: `tangram:${other}`, label: `${other} · ${title}` })),
        ),
        (value) => (this.from = value),
      )}
      <p class="dim">
        To bring in a tangram someone shared, use
        <a
          href="/tangram-studio/_import"
          @click=${(event: Event) => {
            event.preventDefault();
            navigate("/tangram-studio/_import");
          }}
          >Import</a
        >.
      </p>
      ${this.problem ? note("error", this.problem) : nothing}
      <div class="bar actions">
        <ha-button appearance="plain" @click=${() => navigate("/tangram-studio")}>Cancel</ha-button>
        <ha-button ?disabled=${!ready} @click=${() => this.create()}>Create</ha-button>
      </div>`;
  }

  private kind({ type, label, about, group }: (typeof KINDS)[number]) {
    const picked = this.from === type;
    return html`<button class="kind" aria-pressed=${picked} @click=${() => (this.from = type)}>
      ${picked ? html`<ha-icon class="check" icon="mdi:check-circle"></ha-icon>` : nothing}
      <div class="stage" inert>
        <div class="fit">
          <tgs-studio-preview
            quiet
            demo
            .hass=${this.hass}
            .tangrams=${this.previews(type)}
            .instance=${PREVIEW}
            .mocks=${GALLERY_STATES}
          ></tgs-studio-preview>
        </div>
      </div>
      <span class="name"><strong>${label}</strong><span class="level">${LEVEL[group]}</span></span>
      <span class="dim">${about}</span>
    </button>`;
  }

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

  private readonly cache = new Map<string, Snapshot["tangrams"]>();
  private previews(type: string): Snapshot["tangrams"] {
    let tangrams = this.cache.get(type);
    if (!tangrams) {
      // On made-up entities, so that a start looks like itself whatever this house has. A graph and
      // a forecast draw what Home Assistant recorded or was told, which nothing made up has.
      const made = NARROW.has(type)
        ? undefined
        : DOMAINS[type] === "sensor"
          ? "sensor.preview_temperature"
          : "light.preview_lamp";
      const render = made ? starter(type, made) : this.starter(type);
      const definition = { tangram: "preview", level: levelOf(render, {}), render };
      tangrams = { preview: { file: "preview", definition } };
      this.cache.set(type, tangrams);
    }
    return tangrams;
  }

  private starter(type: string): Node {
    this.starters ??= Object.fromEntries(
      KINDS.map((kind) => {
        const wanted = `${DOMAINS[kind.type] ?? "light"}.`;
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
    // Anything that part can show; narrowing it more is up to whoever makes the tangram.
    const domain = NARROW.has(type) ? DOMAINS[type] : undefined;
    return setParam(exposed, "entity", {
      type: "entity",
      ...(domain && { domain }),
      required: true,
    });
  }

  private async create(): Promise<void> {
    const { from, wanted: id } = this;
    let definition: Node;
    if (from.startsWith("tangram:")) {
      const entry = this.snapshot.tangrams[from.slice("tangram:".length)];
      definition = { ...without((entry?.definition ?? {}) as Node, "extends"), tangram: id };
    } else definition = this.definition(from, id);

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
/** The domain each kind starts with, where a light is not the best example. */
const DOMAINS: Record<string, string> = {
  row: "sensor",
  badge: "sensor",
  list: "sensor",
  badges: "sensor",
  graph: "sensor",
  forecast: "weather",
};
/** Kinds that show only their domain. */
const NARROW = new Set(["graph", "forecast"]);
customElements.define("tgs-new-page", NewPage);
