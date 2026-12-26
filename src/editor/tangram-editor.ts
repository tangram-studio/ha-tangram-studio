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
import { optionGroups } from "./component-form";
import { isNode } from "../schema/check";
import { linkStyles, iconButton, note, panel, ui } from "../studio/ui";
import { offeredIn } from "../tangram/extend";
import { levelOf } from "../tangram/level";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { splitTheme, themeChoices, withAddOns, withLook } from "../tangram/themes";
import "./conditions-editor";
import { choiceControl, optionRow } from "./rows";
import { labelFor, lookForm, type Field } from "./forms";
import type { Links } from "./form-element";
import type { Path } from "../studio/draft";
import "./params-editor";
import "./part-editor";
import { givenTo, takerOf, takers } from "./filter-model";
import { renamedIn, renamedNotice } from "./renamed";
import { valueEditor } from "./values";

type Config = Record<string, unknown>;
type Change = CustomEvent<{ value: Config }>;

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
        margin-bottom: 16px;
      }
      .pick > ha-form {
        flex: 1;
        min-width: 0;
      }
      /* In the middle of the field beside it, whatever is said under that. */
      .pick > ha-icon-button {
        margin-top: 8px;
      }
      .folds {
        margin-top: 24px;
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
    if (!this.hass || !this.isConnected || this.unsubscribe) return;
    this.unsubscribe = registry.subscribe(this.hass, (snapshot) => (this.snapshot = snapshot));
  }

  override render() {
    const { hass, config, snapshot } = this;
    if (!hass || !config || !snapshot) return nothing;
    // By its present name, also where an old one is used; an edit then writes that.
    const named = String(config.tangram ?? "");
    const id = idOf(named, snapshot.tangrams) ?? named;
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
    return html`${renamedNotice(renamedIn(parts))}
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
        ${
          entry && hass.user?.is_admin
            ? iconButton(
                "mdi:puzzle-edit-outline",
                "Open in the Studio",
                () => window.open(`/tangram-studio/${id}`, "_blank"),
                false,
                `Open ${id} in the Studio`,
              )
            : nothing
        }
      </div>
      ${
        !named
          ? html`<p class="dim">Its options appear here once you pick one.</p>`
          : !entry
            ? note("error", `There is no tangram called ${named}. Pick another one.`)
            : !parsed?.success
              ? note("error", "This tangram has an error. Its options appear once it is fixed.")
              : html`${this.options(config, parsed.data)}
                  <div class="folds">
                    ${this.look(config, snapshot)} ${this.when(config, parsed.data, snapshot)}
                    ${this.nested ? this.shown(config) : nothing}
                  </div>`
      }`;
  }

  /** Its theme and style, laid over the tangram's own. */
  private look(config: Config, snapshot: Snapshot) {
    const { theme, style } = config;
    const choices = themeChoices(this.hass, snapshot);
    const ids = choices.filter(({ addOn }) => addOn).map(({ value }) => value);
    const { look, addOns } = splitTheme(theme, ids);
    const labels = choices
      .filter(({ value }) => value === look || addOns.includes(value))
      .map((choice) => choice.label);
    const styled = isNode(style) ? Object.keys(style).length : 0;
    return panel(
      "Appearance",
      html`<ha-form
        .hass=${this.hass}
        .data=${{ theme: look, add_ons: addOns, style: style ?? {} }}
        .schema=${lookForm(choices)}
        .computeLabel=${label}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const value = event.detail.value as {
            theme?: unknown;
            add_ons?: string[];
            style?: Config;
          };
          const next: Config = {
            ...config,
            theme: withAddOns(withLook(theme, value.theme, ids), value.add_ons ?? [], ids),
          };
          const kept = Object.entries(value.style ?? {}).filter(
            ([, given]) => given !== undefined && given !== "" && given !== null,
          );
          next.style = kept.length ? Object.fromEntries(kept) : undefined;
          for (const key of ["theme", "style"]) if (next[key] === undefined) delete next[key];
          this.save(next);
        }}
      ></ha-form>`,
      {
        icon: "mdi:palette-outline",
        said: [...labels, styled ? `${styled} of its style set` : ""].filter(Boolean).join(", "),
      },
    );
  }

  /** Options of the tangram's outer part that change here while conditions hold. */
  private when(config: Config, definition: Definition, snapshot: Snapshot) {
    const root = rootPart(definition.render);
    const { type } = root;
    if (typeof type !== "string" || !Object.hasOwn(COMPONENT_LEVEL, type)) return nothing;
    const entity = Object.values(config.params ?? {}).find(
      (value): value is string => typeof value === "string" && value.includes("."),
    );
    const rules = Array.isArray(config.when) ? config.when.length : 0;
    return panel(
      "Change when",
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
      {
        icon: "mdi:swap-horizontal",
        said: rules ? `${rules} ${rules === 1 ? "rule" : "rules"}` : undefined,
      },
    );
  }

  /** When it is shown: for a card on a dashboard, Home Assistant asks that itself. */
  private shown(config: Config) {
    const now = Array.isArray(config.visibility) ? config.visibility.length : 0;
    const put = (key: string, value: unknown) => {
      const next: Config = { ...config, [key]: value };
      if (!value || (Array.isArray(value) && !value.length)) delete next[key];
      this.save(next);
    };
    const context = { hass: this.hass, entity: this.entity, links: this.links };
    const at = this.path ?? [];
    return panel(
      "Show when",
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
      {
        icon: "mdi:eye-check-outline",
        said: config.hidden
          ? "Hidden"
          : now
            ? `${now} ${now === 1 ? "condition" : "conditions"}`
            : undefined,
      },
    );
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

  private options(config: Config, definition: Definition) {
    const params = (config.params ?? {}) as Config;
    const slots = (config.slots ?? {}) as Config;
    const taker = this.finds ? takerOf(params, this.finds) : undefined;
    const at = this.path ?? [];
    return html`${this.finds ? this.taker(config, taker, takers(definition.params)) : nothing}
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
      )}`;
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
