import { define } from "../define";
import { transfer, type DropDetail } from "./drag";
import { LitElement, css, html, nothing } from "lit";
import { likely } from "../ha/likely";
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
import { cardStub, idle, sectionStub, typeInside, unique } from "../studio/draft";
import { replaced } from "../studio/grow";
import "../studio/part-picker";
import type { PartPicker } from "../studio/part-picker";
import { cardsWith, firstUse, namesIn, rootsOf, type Root } from "../studio/usage";
import { isOriginal, isChoosable, plainName, without } from "../tangram/extend";
import { isNode } from "../schema/check";
import { byNewNames, oldNames, retiredIn } from "../tangram/history";
import { levelOf } from "../tangram/level";
import { idOf, type Tangrams } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { themeChoices } from "../tangram/themes";
import "./conditions-editor";
import { choiceControl, optionRow } from "./rows";
import { labelFor } from "./forms";
import type { Links } from "./form-element";
import type { Path } from "../studio/draft";
import { CHANGES, SHOWN } from "./option-layout";
import { drawBox, type Box, type Listing } from "./options-panel";
import "./params-editor";
import "./part-editor";
import "./part-look";
import { ICONS, kindName } from "./parts-model";
import { givenTo, takerOf, takers } from "./filter-model";
import { renamedIn, renamedNotice } from "./renamed";
import { nameDialog, type Naming } from "./name-dialog";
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

/** The parts that are a card by themselves, so that a card can be one in place of a tangram. */
const ALONE = Object.entries(COMPONENT_LEVEL).flatMap(([type, level]) =>
  level === "card" && type !== "ha_card" ? [type] : [],
);
const elementOf = (type: string): string => `tangram-${type.replace("_", "-")}`;
type CardClass = CustomElementConstructor & {
  getStubConfig?: (hass: Hass) => Config | Promise<Config>;
};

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
    accepts: { attribute: false },
    snapshot: { state: true },
    boxes: { state: true },
    tab: { state: true },
    roots: { state: true },
    naming: { state: true },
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
  /** Inside another card, the types of part that can stand where it is. */
  declare accepts: readonly string[] | undefined;
  declare snapshot: Snapshot | undefined;
  declare tab: Tab;
  /** Which boxes were opened or closed. */
  declare boxes: Readonly<Record<string, Listed>>;
  /** What is on the dashboards, once it is read. */
  declare private roots: readonly Root[] | undefined;
  /** Of the tangram being made from this one. */
  declare private naming: Naming | undefined;
  private reading = false;
  /** Whether it asked by itself which tangram this is. */
  private asked = false;
  private unsubscribe: (() => void) | undefined;

  static override styles = [
    ui,
    linkStyles,
    css`
      /* Which one it is: a press anywhere on it opens the list to choose another from. */
      .chosen {
        display: flex;
        align-items: center;
        gap: 12px;
        box-sizing: border-box;
        width: 100%;
        min-height: 56px;
        margin-bottom: 8px;
        padding: 8px 12px;
        border: 1px solid var(--divider-color);
        border-radius: 12px;
        background: none;
        color: var(--primary-text-color);
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .chosen:hover {
        border-color: var(--primary-color);
      }
      .chosen:focus-visible {
        outline: 2px solid var(--primary-color);
        outline-offset: 2px;
      }
      .chosen ha-icon {
        flex: none;
        color: var(--secondary-text-color);
      }
      .chosen .words {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      .chosen .words > span {
        display: block;
      }
      .chosen .change {
        flex: none;
        color: var(--tgs-link-color);
        font-weight: 500;
      }
      .whole {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
      }
      /* The text of each line's first is in line with the fields around it. */
      .whole {
        margin-inline-start: -8px;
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
    if (this.wholes) this.read();
    // One that was just added is chosen first of all.
    if (this.snapshot && this.config && !this.config.tangram && !this.asked && !this.links) {
      this.asked = true;
      this.ask(this.config, "");
    }
    if (!this.hass || !this.isConnected || this.unsubscribe) return;
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => (this.snapshot = snapshot));
  }

  /** Reads the dashboards, once: without them no number is said, and fewer are said to be yours. */
  private read(): void {
    if (this.reading || !this.hass) return;
    this.reading = true;
    loadDashboards(this.hass).then(
      (dashboards) => (this.roots = rootsOf(dashboards)),
      () => undefined,
    );
  }

  /** The tangrams that can stand where this is. */
  private choices(config: Config, tangrams: Tangrams): string[] {
    const { accepts } = this;
    const kind = accepts ? undefined : kindOf(config);
    return Object.keys(tangrams)
      .sort()
      .filter((id) => {
        if (!isChoosable(id, tangrams)) return false;
        const { problem, definition } = tangrams[id]!;
        if (problem) return false;
        if (kind === "section") return levelOf(definition, tangrams) === "section";
        const type = typeInside(id, tangrams);
        if (accepts) return type !== undefined && accepts.includes(type);
        return kind === "badge" ? type === "badge" : type !== "tab";
      });
  }

  /** Opens the list of tangrams, and for a card on a dashboard of parts, to choose this one from. */
  private ask(config: Config, id: string): void {
    const { snapshot } = this;
    if (!snapshot) return;
    this.read();
    const kind = kindOf(config);
    this.renderRoot.querySelector<PartPicker>("tgs-part-picker")?.ask({
      title: "Choose a tangram",
      tangrams: this.choices(config, snapshot.tangrams),
      parts:
        kind === "card"
          ? ALONE.map((type) => ({
              value: `new:${type}`,
              label: kindName(type),
              icon: ICONS[type],
            }))
          : [],
      // A tangram is what most come for.
      show: "all",
      partsLast: true,
      pick: (picked) => {
        const [what, value = ""] = picked.split(":");
        if (what === "new") void this.become(config, value);
        else if (value !== id) this.choose(config, value);
      },
    });
  }

  /** Another tangram, with what it can keep of what this one is given. */
  private choose(config: Config, id: string): void {
    const { hass, snapshot, finds } = this;
    if (!snapshot) return;
    const { tangrams } = snapshot;
    const next = { ...without(without(config, "params"), "slots"), tangram: id };
    const chosen = definitionSchema.safeParse(tangrams[id]?.definition);
    if (finds) {
      this.save(chosen.success ? givenTo(next, takers(chosen.data.params)[0], finds) : next);
      return;
    }
    const { params, slots } = config.tangram
      ? replaced({ ...config, type: "tangram" }, { type: "tangram", tangram: id }, tangrams)
      : this.nested || this.links
        ? ({} as Config)
        : (kindOf(config) === "section" ? sectionStub : cardStub)(
            tangrams,
            likely(hass.states),
            id,
            firstUse(id, this.roots ?? [], tangrams),
          );
    this.save({
      ...next,
      ...(params !== undefined && { params }),
      ...(slots !== undefined && { slots }),
    });
  }

  /** A plain part in place of a tangram: another type of card, whose editor Home Assistant opens. */
  private async become(config: Config, type: string): Promise<void> {
    const rest = ["tangram", "params", "slots"].reduce(without, config);
    const element = customElements.get(elementOf(type)) as CardClass | undefined;
    this.save({
      ...rest,
      ...(await element?.getStubConfig?.(this.hass)),
      type: `custom:${elementOf(type)}`,
    });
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
      <button class="chosen" @click=${() => this.ask(config, id)}>
        <ha-icon icon="mdi:puzzle-outline"></ha-icon>
        <span class="words"
          ><span>${named ? id : "No tangram yet"}</span
          >${about ? html`<span class="dim">${about}</span>` : nothing}</span
        >
        <span class="change">${named ? "Change" : "Choose"}</span>
      </button>
      <tgs-part-picker
        .hass=${hass}
        .tangrams=${snapshot.tangrams}
        .roots=${this.roots}
      ></tgs-part-picker>
      ${
        entry && !retired && this.wholes
          ? html`${this.whole(config, id, snapshot)}
              <h3>This ${kindOf(config)} only</h3>`
          : nothing
      }
      ${
        !named
          ? nothing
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
        <ha-button
          class="another"
          size="s"
          appearance="plain"
          @click=${() => {
            this.naming = { name: unique(plain, namesIn(tangrams)) };
          }}
          >Make another from it</ha-button
        >
      </div>
      ${nameDialog({
        title: `Make another from ${plain}`,
        about: `It follows ${plain} until you change it. Only this ${kindOf(config)} takes it; choose it in the others you want it in.`,
        taken: namesIn(tangrams),
        naming: this.naming,
        change: (naming) => (this.naming = naming),
        create: (made) => void this.another(config, id, made),
      })}`;
  }

  /** Makes a tangram that extends this one, and gives it to this card. */
  private async another(config: Config, id: string, made: string): Promise<void> {
    this.naming = { name: made, busy: true };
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
      this.naming = undefined;
    } catch (error) {
      this.naming = { name: made, problem: messageOf(error) };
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
    // One that a tangram got from the one it extends, and wrote over, would change nothing.
    const { params: noInputs, slots: noSlots } = idle(definition);
    const names = Object.keys(definition.params ?? {}).filter(
      (name) => name !== taker && !noInputs.includes(name),
    );
    const slotted = Object.entries(definition.slots ?? {}).filter(
      ([name]) => !noSlots.includes(name),
    );
    return {
      title: "Inputs",
      own:
        names.filter((name) => params[name] !== undefined).length +
        slotted.filter(([name]) => slots[name] !== undefined).length,
      total: names.length + slotted.length,
      open: true,
      content: () =>
        html`${this.finds ? this.taker(config, taker, takers(definition.params)) : nothing}
          <tgs-params-editor
            .hass=${this.hass}
            .params=${definition.params}
            .value=${params}
            .without=${taker}
            .idle=${noInputs}
            .links=${this.links}
            .path=${[...at, "params"]}
            @value-changed=${(event: Change) => {
              event.stopPropagation();
              this.save({ ...config, params: event.detail.value });
            }}
          ></tgs-params-editor>
          ${slotted.map(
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
    const config = id === undefined ? edited : { ...edited, tangram: id };
    this.config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { bubbles: true, composed: true, detail: { config } }),
    );
  }
}

define("tangram-card-editor", TangramCardEditor);
