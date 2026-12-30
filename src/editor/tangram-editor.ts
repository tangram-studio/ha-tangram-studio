import { transfer, type DropDetail } from "./drag";
import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import {
  acceptedTypes,
  definitionSchema,
  impliedType,
  rootPart,
  type Definition,
} from "../schema/tangram";
import { COMPONENT_LEVEL } from "../schema/components";
import { helpText } from "../schema/help";
import { TABS, TAB_LABELS, optionGroups, type Tab } from "./component-form";
import { linkStyles, note, segments, ui, type Listed } from "../studio/ui";
import { loadDashboards, messageOf, saveTangram } from "../studio/backend";
import { slug } from "../studio/draft";
import { cardsWith, namesIn, rootsOf, type Root } from "../studio/usage";
import { isOriginal, offeredIn, plainName } from "../tangram/extend";
import { isNode } from "../schema/check";
import { byNewNames, oldNames, retiredIn } from "../tangram/history";
import { levelOf } from "../tangram/level";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { themeChoices } from "../tangram/themes";
import "./conditions-editor";
import { choiceControl, optionRow } from "./rows";
import { labelFor, type Field } from "./forms";
import type { Links } from "./form-element";
import type { Path } from "../studio/draft";
import { CHANGES, SHOWN } from "./option-layout";
import { drawBox, type Box, type Listing } from "./options-panel";
import "./params-editor";
import "./part-editor";
import "./part-look";
import { givenTo, takerOf, takers } from "./filter-model";
import { renamedIn, renamedNotice } from "./renamed";
import { valueEditor } from "./values";

type Config = Record<string, unknown>;
type Change = CustomEvent<{ value: Config }>;

/** What this is the editor of, by its type on a dashboard; inside another card it is a part. */
const KINDS: Readonly<Record<string, string>> = {
  "custom:tangram-card": "card",
  "custom:tangram-badge": "badge",
  "custom:tangram": "section",
};
const kindOf = ({ type }: Config): string => KINDS[String(type)] ?? "part";

const label = (field: Field): string => field.title ?? labelFor(field.name);

/** The options of a `custom:tangram-card`: which tangram, and what that one declares. */
class TangramCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    finds: { attribute: false },
    nested: { attribute: false },
    entity: { attribute: false },
    links: { attribute: false },
    path: { attribute: false },
    snapshot: { state: true },
    boxes: { state: true },
    tab: { state: true },
    roots: { state: true },
    name: { state: true },
    problem: { state: true },
    busy: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  /** It is made once per entity that fits a filter: one of its parameters takes that entity. */
  declare finds: string | undefined;
  /** It is inside another card, which has no Visibility tab for it. */
  declare nested: boolean | undefined;
  /** Of what it is in. */
  declare entity: string | undefined;
  /** In the Studio, what lets a parameter set an option, and where this is. */
  declare links: Links | undefined;
  declare path: Path | undefined;
  declare snapshot: Snapshot | undefined;
  declare tab: Tab;
  /** Which boxes were opened or closed. */
  declare boxes: Readonly<Record<string, Listed>>;
  /** What is on the dashboards, once it is read. */
  declare private roots: readonly Root[] | undefined;
  /** Of the tangram being made from this one. */
  declare private name: string | undefined;
  declare private problem: string | undefined;
  declare private busy: boolean;
  private reading = false;
  private unsubscribe: (() => void) | undefined;

  static override styles = [
    ui,
    linkStyles,
    css`
      ha-form {
        display: block;
      }
      .pick {
        display: flex;
        align-items: flex-start;
        gap: 4px;
        margin-bottom: 8px;
      }
      .pick > ha-form {
        flex: 1;
        min-width: 0;
      }
      .whole {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      /* The text of each line's first is in line with the fields around it. */
      .whole:not(:has(ha-input)) {
        margin-inline-start: -8px;
      }
      .whole ha-input {
        flex: 1;
        min-width: 160px;
      }
      .whole + p {
        margin: 8px 0 0;
      }
      p.problem {
        color: var(--error-color);
      }
      h3 {
        margin: 16px 0 8px;
        font-size: var(--ha-font-size-m, 14px);
        font-weight: var(--ha-font-weight-medium, 500);
      }
      ha-alert {
        margin-bottom: 16px;
      }
    `,
  ];

  /** Parts are moved by drag between its slots in one change. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.boxes = {};
    this.tab = "general";
    this.busy = false;
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      event.stopPropagation();
      if (!this.config) return;
      const depth = this.path?.length ?? 0;
      const moved = transfer(this.config, from.slice(depth), to.slice(depth));
      const slots = { ...(moved.slots as Record<string, unknown[]> | undefined) };
      for (const [name, items] of Object.entries(slots)) if (!items.length) delete slots[name];
      const saved: Config = { ...moved, slots };
      if (Object.keys(slots).length === 0) delete saved.slots;
      this.save(saved);
    });
  }

  setConfig(config: Config): void {
    this.config = config;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.requestUpdate();
  }

  override updated(): void {
    if (this.wholes && !this.reading) {
      this.reading = true;
      // Without them no number is said.
      loadDashboards(this.hass).then(
        (dashboards) => (this.roots = rootsOf(dashboards)),
        () => undefined,
      );
    }
    if (!this.hass || !this.isConnected || this.unsubscribe) return;
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => (this.snapshot = snapshot));
  }

  /** Whether the tangram itself can be changed from here; in the Studio its page does that. */
  private get wholes(): boolean {
    return this.hass?.user?.is_admin === true && !this.links;
  }

  override render() {
    const { hass, config: written, snapshot } = this;
    if (!hass || !written || !snapshot) return nothing;
    // By its present name, also where an old one is used; an edit then writes that.
    const named = String(written.tangram ?? "");
    const id = idOf(named, snapshot.tangrams) ?? named;
    // Its inputs and slots by their present names too.
    const renames: string[] = [];
    const old = oldNames(id, snapshot.tangrams);
    const config = { ...written };
    for (const kind of ["params", "slots"] as const)
      if (isNode(config[kind]))
        config[kind] = byNewNames(config[kind], old[kind], (from, to) =>
          renames.push(`${from} is now ${to}`),
        );
    const retired = retiredIn(id, snapshot.tangrams);
    // An original that this card names stays in the list, so that it shows.
    const offered = offeredIn(snapshot.tangrams);
    const options = named && !offered.includes(id) ? [...offered, id] : offered;
    const picker: Field[] = [
      {
        name: "tangram",
        required: true,
        selector: { select: { mode: "dropdown", options } },
      },
    ];
    const entry = Object.hasOwn(snapshot.tangrams, id) ? snapshot.tangrams[id] : undefined;
    const parsed = entry && definitionSchema.safeParse(entry.definition);
    const parts = Object.values((config.slots ?? {}) as Config).flatMap((items) =>
      Array.isArray(items) ? items : [],
    );
    const about = parsed?.success ? parsed.data.description : undefined;
    return html`${renamedNotice([...renames, ...renamedIn(parts)])}
      ${
        retired
          ? note(
              "info",
              `${retired.name} works until the next major version, and is offered no more.${
                retired.instead ? ` ${retired.instead} is there in its place.` : ""
              }`,
            )
          : nothing
      }
      <div class="pick">
        <ha-form
          .hass=${hass}
          .data=${{ tangram: id }}
          .schema=${picker}
          .computeLabel=${label}
          .computeHelper=${() => about}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            if (event.detail.value.tangram === id) return;
            // Another tangram declares other parameters and slots.
            const rest = { ...config };
            delete rest.params;
            delete rest.slots;
            const next = { ...rest, ...event.detail.value };
            const chosen = definitionSchema.safeParse(
              snapshot.tangrams[String(next.tangram)]?.definition,
            );
            this.save(
              this.finds && chosen.success
                ? givenTo(next, takers(chosen.data.params)[0], this.finds)
                : next,
            );
          }}
        ></ha-form>
      </div>
      ${
        entry && !retired && this.wholes
          ? html`${this.whole(config, id, snapshot)}
              <h3>This ${kindOf(config)} only</h3>`
          : nothing
      }
      ${
        !named
          ? html`<p class="dim">Its options appear here once you pick one.</p>`
          : !entry
            ? note("error", `There is no tangram called ${named}. Pick another one.`)
            : !parsed?.success
              ? note("error", "This tangram has an error. Its options appear once it is fixed.")
              : html`${segments(
                  "Options",
                  TABS.map((one) => ({ value: one, label: TAB_LABELS[one] })),
                  this.tab,
                  (one) => (this.tab = one),
                )}
                ${
                  this.tab === "look"
                    ? this.look(config, parsed.data)
                    : [
                        this.options(config, parsed.data),
                        ...(this.nested ? [this.shown(config)] : []),
                        ...this.when(config, parsed.data, snapshot),
                      ].map((box) => drawBox(this.lists, box))
                }`
      }`;
  }

  /** To change the tangram for every card that has it, or make another for some of them. */
  private whole(config: Config, id: string, { tangrams }: Snapshot) {
    const plain = plainName(id);
    if (this.name !== undefined) {
      const made = slug(this.name);
      const taken = namesIn(tangrams).includes(made);
      const create = () => {
        if (made && !taken && !this.busy) void this.another(config, id, made);
      };
      const said =
        this.problem ??
        (taken
          ? `There already is a tangram called ${made}.`
          : `It follows ${plain} until you change it. This ${kindOf(config)} takes it at once; choose it in the others you want it in.`);
      return html`<div class="whole">
          <ha-input
            label="Name of the new tangram"
            .value=${this.name}
            @input=${(event: Event) => {
              this.name = (event.target as HTMLInputElement).value;
              this.problem = undefined;
            }}
            @keydown=${(event: KeyboardEvent) => {
              if (event.key === "Enter") create();
            }}
          ></ha-input>
          <ha-button appearance="plain" @click=${() => this.naming(undefined)}>Cancel</ha-button>
          <ha-button ?disabled=${!made || taken || this.busy} @click=${create}>Create</ha-button>
        </div>
        <p class=${this.problem || taken ? "problem" : "dim"} role="status">${said}</p>`;
    }
    const cards = this.roots ? cardsWith(id, this.roots, tangrams) : 0;
    // The library's original never changes: a card that names it can follow the one that does.
    const original = tangrams[id]?.origin === "shipped";
    return html`<div class="whole">
      ${
        original
          ? isOriginal(id, tangrams)
            ? html`<ha-button
                size="s"
                appearance="plain"
                title="This one is the library's original, which never changes"
                @click=${() => this.save({ ...config, tangram: plain })}
                >Use ${plain}, which you can change</ha-button
              >`
            : nothing
          : html`<ha-button
              class="everywhere"
              size="s"
              appearance="plain"
              title="Opens ${id} in the Studio"
              @click=${() => window.open(`/tangram-studio/${id}`, "_blank")}
              >Change ${id}
              everywhere${cards ? ` (${cards} ${cards === 1 ? "card" : "cards"})` : ""}</ha-button
            >`
      }
      <ha-button class="another" size="s" appearance="plain" @click=${() => this.naming("")}
        >Make another from it</ha-button
      >
    </div>`;
  }

  /** Opens or closes the field for a new one's name, and keeps the keyboard's place. */
  private naming(name: string | undefined, then = ".another"): void {
    this.name = name;
    this.problem = undefined;
    void this.updateComplete.then(async () => {
      const next = this.renderRoot.querySelector<LitElement>(
        name === undefined ? then : ".whole ha-input",
      );
      // It takes the keyboard only once it has drawn its own field.
      await next?.updateComplete;
      requestAnimationFrame(() => next?.focus());
    });
  }

  /** Makes a tangram that extends this one, and gives it to this card. */
  private async another(config: Config, id: string, made: string): Promise<void> {
    this.busy = true;
    try {
      await saveTangram(this.hass, { tangram: made, extends: id });
      // The card can only show it once this page has it.
      await new Promise<void>((resolve) => {
        const stop = registry.subscribe(this.hass, ({ tangrams }) => {
          if (!Object.hasOwn(tangrams, made)) return;
          resolve();
          queueMicrotask(() => stop());
        });
      });
      this.save({ ...config, tangram: made });
      this.naming(undefined, ".everywhere");
    } catch (error) {
      this.problem = messageOf(error);
    } finally {
      this.busy = false;
    }
  }

  private get lists(): Listing {
    return {
      listedIn: (title) => this.boxes[title],
      list: (title, listed) => (this.boxes = { ...this.boxes, [title]: listed }),
      kept: new Set(),
    };
  }

  /** Its theme and style, laid over the tangram's own. */
  private look(config: Config, definition: Definition) {
    const { type } = rootPart(definition.render);
    return html`<tgs-part-look
      .hass=${this.hass}
      .links=${this.links}
      .value=${config}
      .type=${typeof type === "string" ? type : ""}
      .path=${this.path ?? []}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        this.save(event.detail.value);
      }}
    ></tgs-part-look>`;
  }

  /** Options of the tangram's outer part that change here while conditions hold. */
  private when(config: Config, definition: Definition, snapshot: Snapshot): Box[] {
    const root = rootPart(definition.render);
    const { type } = root;
    if (typeof type !== "string" || !Object.hasOwn(COMPONENT_LEVEL, type)) return [];
    const entity = Object.values(config.params ?? {}).find(
      (value): value is string => typeof value === "string" && value.includes("."),
    );
    const rules = Array.isArray(config.when) ? config.when.length : 0;
    return [
      {
        title: CHANGES,
        said: rules ? `${rules} ${rules === 1 ? "rule" : "rules"}` : "Never",
        content: () =>
          html`<tgs-when-editor
            .hass=${this.hass}
            .value=${config.when}
            .entity=${entity}
            .links=${this.links}
            .path=${[...(this.path ?? []), "when"]}
            .node=${root}
            .groups=${optionGroups(type, entity, themeChoices(this.hass, snapshot))}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              const next: Config = { ...config, when: event.detail.value };
              if (!Array.isArray(next.when) || !next.when.length) delete next.when;
              this.save(next);
            }}
          ></tgs-when-editor>`,
      },
    ];
  }

  /** When it is shown: for a card on a dashboard, Home Assistant asks that itself. */
  private shown(config: Config): Box {
    const now = Array.isArray(config.visibility) ? config.visibility.length : 0;
    const put = (key: string, value: unknown) => {
      const next: Config = { ...config, [key]: value };
      if (!value || (Array.isArray(value) && !value.length)) delete next[key];
      this.save(next);
    };
    const context = { hass: this.hass, entity: this.entity, links: this.links };
    const at = this.path ?? [];
    return {
      title: SHOWN,
      said: config.hidden
        ? "Hidden"
        : now
          ? `${now} ${now === 1 ? "condition" : "conditions"}`
          : "Always",
      content: () =>
        html`${valueEditor(
          { ...context, path: [...at, "visibility"] },
          { name: "visibility", title: "Conditions", as: "conditions" },
          config.visibility,
          (value) => put("visibility", value),
        )}
        ${valueEditor(
          { ...context, path: [...at, "hidden"] },
          { name: "hidden", selector: { boolean: {} } },
          config.hidden === true,
          (value) => put("hidden", value),
          helpText("tangram", "hidden"),
        )}`,
    };
  }

  /** Which parameter takes the entity found. */
  private taker(config: Config, taker: string | undefined, options: string[]) {
    if (!options.length) return html`<p>This tangram has no input for the entity found.</p>`;
    const name = "Input for the entity found";
    return optionRow({
      name,
      about: "The entity found goes to this input of the tangram.",
      control: choiceControl(
        name,
        options.map((value) => ({ value, label: labelFor(value) })),
        taker,
        (next) => {
          if (next !== taker)
            this.save(givenTo(config, (next as string | undefined) || undefined, this.finds!));
        },
      ),
    });
  }

  private options(config: Config, definition: Definition): Box {
    const params = (config.params ?? {}) as Config;
    const slots = (config.slots ?? {}) as Config;
    const taker = this.finds ? takerOf(params, this.finds) : undefined;
    const at = this.path ?? [];
    const names = Object.keys(definition.params ?? {}).filter((name) => name !== taker);
    const all = Object.keys(definition.slots ?? {});
    return {
      title: "Inputs",
      own:
        names.filter((name) => params[name] !== undefined).length +
        all.filter((name) => slots[name] !== undefined).length,
      total: names.length + all.length,
      open: true,
      content: () =>
        html`${this.finds ? this.taker(config, taker, takers(definition.params)) : nothing}
          <tgs-params-editor
            .hass=${this.hass}
            .params=${definition.params}
            .value=${params}
            .without=${taker}
            .links=${this.links}
            .path=${[...at, "params"]}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              this.save({ ...config, params: event.detail.value });
            }}
          ></tgs-params-editor>
          ${Object.entries(definition.slots ?? {}).map(
            ([name, slot]) =>
              html`<tgs-parts-editor
                .hass=${this.hass}
                .heading=${labelFor(name)}
                .about=${slot.description}
                .value=${slots[name]}
                .entity=${typeof params.entity === "string" ? params.entity : undefined}
                .accepts=${acceptedTypes(slot.accepts)}
                .implied=${impliedType(slot.accepts)}
                .sized=${levelOf(definition, this.snapshot?.tangrams ?? {}) === "section"}
                .links=${this.links}
                .path=${[...at, "slots", name]}
                @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
                  event.stopPropagation();
                  const { value } = event.detail;
                  const next = { ...slots, [name]: value };
                  if (value == null || (Array.isArray(value) && value.length === 0)) {
                    delete next[name];
                  }
                  const saved: Config = { ...config, slots: next };
                  if (Object.keys(next).length === 0) delete saved.slots;
                  this.save(saved);
                }}
              ></tgs-parts-editor>`,
          )}`,
    };
  }

  private save(edited: Config): void {
    const { tangram } = edited;
    const id =
      typeof tangram === "string" && this.snapshot
        ? (idOf(tangram, this.snapshot.tangrams) ?? tangram)
        : tangram;
    const config = { ...edited, tangram: id };
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}

customElements.define("tangram-card-editor", TangramCardEditor);
