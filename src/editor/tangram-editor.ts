import { transfer, type DropDetail } from "./drag";
import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import {
  acceptedTypes,
  definitionSchema,
  impliedType,
  rootPart,
  type Definition,
  type ListParam,
} from "../schema/tangram";
import { COMPONENT_LEVEL } from "../schema/components";
import { helpText } from "../schema/help";
import { optionGroups } from "./component-form";
import { offeredIn } from "../tangram/extend";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { splitTheme, themeChoices, withAddOns, withLook } from "../tangram/themes";
import "./conditions-editor";
import { changed, withDefaults } from "./defaults";
import {
  fromTemplateTexts,
  labelFor,
  lookForm,
  paramsForm,
  templateTexts,
  withTemplates,
  type Field,
} from "./forms";
import "./list-param-editor";
import "./part-editor";
import { givenTo, takerOf, takers } from "./rows-from-model";
import { MENU_ENTRIES } from "./menu-editor";
import { renamedIn, renamedNotice } from "./renamed";

const isMenuEntry = (name: string): boolean => (MENU_ENTRIES as readonly string[]).includes(name);

type Config = Record<string, unknown>;
type Change = CustomEvent<{ value: Config }>;

const label = (field: Field): string => field.title ?? labelFor(field.name);

/** The options of a `custom:tangram-card`: which tangram, and what that one declares. */
class TangramCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    finds: { attribute: false },
    snapshot: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
  /** It is made once per entity that fits a filter: one of its parameters takes that entity. */
  declare finds: boolean | undefined;
  declare snapshot: Snapshot | undefined;
  private unsubscribe: (() => void) | undefined;

  static override styles = css`
    details {
      margin-top: 16px;
    }
    summary {
      min-height: 36px;
      cursor: pointer;
    }
    ha-form {
      display: block;
      margin-bottom: 24px;
    }
    p {
      color: var(--secondary-text-color);
    }
    a {
      color: var(--primary-color);
    }
    h3 {
      font-size: 14px;
      margin: 16px 0 4px;
    }
  `;

  /** Parts are moved by drag between its slots in one change. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      event.stopPropagation();
      if (!this.config) return;
      const moved = transfer(this.config, from, to);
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
    return html`${renamedNotice(renamedIn(parts))}<ha-form
        .hass=${hass}
        .data=${{ tangram: id }}
        .schema=${picker}
        .computeLabel=${label}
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
            this.finds && chosen.success ? givenTo(next, takers(chosen.data.params)[0]) : next,
          );
        }}
      ></ha-form>
      ${
        entry && hass.user?.is_admin
          ? html`<p>
              <a href="/tangram-studio/${id}" target="_blank">Open ${id} in the Studio</a>
            </p>`
          : nothing
      }
      ${parsed?.success ? this.options(config, parsed.data) : nothing}
      ${parsed?.success ? this.look(config, snapshot) : nothing}
      ${parsed?.success ? this.when(config, parsed.data, snapshot) : nothing}
      ${
        parsed && !parsed.success
          ? html`<p>This tangram has an error; its options appear once it is fixed.</p>`
          : nothing
      }`;
  }

  /** Its theme and style, laid over the tangram's own. */
  private look(config: Config, snapshot: Snapshot) {
    const { theme, style } = config;
    const choices = themeChoices(this.hass, snapshot);
    const ids = choices.filter(({ addOn }) => addOn).map(({ value }) => value);
    const { look, addOns } = splitTheme(theme, ids);
    return html`<details>
      <summary>Appearance</summary>
      <ha-form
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
      ></ha-form>
    </details>`;
  }

  /** Options of the tangram's outer part that change here while conditions hold. */
  private when(config: Config, definition: Definition, snapshot: Snapshot) {
    const root = rootPart(definition.render);
    const { type } = root;
    if (typeof type !== "string" || !Object.hasOwn(COMPONENT_LEVEL, type)) return nothing;
    const entity = Object.values(config.params ?? {}).find(
      (value): value is string => typeof value === "string" && value.includes("."),
    );
    return html`<details ?open=${Array.isArray(config.when) && config.when.length > 0}>
      <summary>Options that change while conditions hold</summary>
      <tgs-when-editor
        .hass=${this.hass}
        .value=${config.when}
        .entity=${entity}
        .path=${["when"]}
        .node=${root}
        .groups=${optionGroups(type, entity, themeChoices(this.hass, snapshot))}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const next: Config = { ...config, when: event.detail.value };
          if (!Array.isArray(next.when) || !next.when.length) delete next.when;
          this.save(next);
        }}
      ></tgs-when-editor>
    </details>`;
  }

  /** Which parameter takes the entity found. */
  private taker(config: Config, taker: string | undefined, options: string[]) {
    if (!options.length) return html`<p>This tangram has no parameter for the entity found.</p>`;
    const choices = options.map((value) => ({ value, label: labelFor(value) }));
    return html`<ha-form
      .hass=${this.hass}
      .data=${{ taker }}
      .schema=${[{ name: "taker", selector: { select: { mode: "dropdown", options: choices } } }]}
      .computeLabel=${() => "Parameter that takes the entity found"}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const next = event.detail.value.taker as string | undefined;
        if (next !== taker) this.save(givenTo(config, next || undefined));
      }}
    ></ha-form>`;
  }

  private options(config: Config, definition: Definition) {
    const params = (config.params ?? {}) as Config;
    const slots = (config.slots ?? {}) as Config;
    const shown = withDefaults(definition.params, params);
    const taker = this.finds ? takerOf(params) : undefined;
    const fields = paramsForm(definition).filter(({ name }) => name !== taker);
    const typeOf = (name: string) => definition.params?.[name]?.type;
    const conditional = fields.filter(({ name }) => typeOf(name) === "conditions");
    const lists = fields.filter(({ name }) => typeOf(name) === "list");
    const menus = fields.filter(
      (field) =>
        typeOf(field.name) === "menu" && field.schema?.some(({ name }) => isMenuEntry(name)),
    );
    const form = fields.flatMap((field) => {
      if (conditional.includes(field) || lists.includes(field)) return [];
      if (!menus.includes(field)) return [field];
      const schema = field.schema!.filter(({ name }) => !isMenuEntry(name));
      return schema.length ? [{ ...field, schema }] : [];
    });
    const put = (name: string, value: unknown) => {
      const next = { ...params, [name]: value };
      if (value === undefined) delete next[name];
      this.save({ ...config, params: next });
    };
    return html`${this.finds ? this.taker(config, taker, takers(definition.params)) : nothing}<ha-form
        .hass=${this.hass}
        .data=${templateTexts(form, shown)}
        .schema=${withTemplates(form, shown)}
        .computeLabel=${label}
        .computeHelper=${(field: Field, options?: { path?: string[] }) => {
          // An option of a block is in its parameter: `slider`, then `step`.
          const block = options?.path?.[0];
          const type = block && definition.params?.[block]?.type;
          return type
            ? helpText("", field.name, type)
            : definition.params?.[field.name]?.description;
        }}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const value = fromTemplateTexts(
            form,
            shown,
            event.detail.value as Record<string, unknown>,
          );
          this.save({ ...config, params: changed(value, params, shown) });
        }}
      ></ha-form>
      ${conditional.map(
        ({ name }) =>
          html`<details>
            <summary>${labelFor(name)}</summary>
            <tgs-conditions-editor
              .hass=${this.hass}
              .value=${shown[name]}
              @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
                event.stopPropagation();
                put(name, event.detail.value);
              }}
            ></tgs-conditions-editor>
          </details>`,
      )}
      ${lists.map(({ name }) => {
        const param = definition.params![name] as ListParam;
        return html`<h3>${labelFor(name)}</h3>
          ${param.description ? html`<p>${param.description}</p>` : nothing}
          <tgs-list-param-editor
            .hass=${this.hass}
            .param=${param}
            .name=${name}
            .value=${shown[name]}
            .path=${["params", name]}
            @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
              event.stopPropagation();
              put(name, event.detail.value);
            }}
          ></tgs-list-param-editor>`;
      })}
      ${menus.map((field) => {
        const before = shown[field.name] as Config;
        return html`<details>
          <summary>${labelFor(field.name)}: entries</summary>
          <tgs-menu-editor
            .hass=${this.hass}
            .value=${before}
            .allowed=${field.schema!.map(({ name }) => name)}
            @value-changed=${(event: CustomEvent<{ value: Config }>) => {
              event.stopPropagation();
              // What the tangram says itself stays its own.
              const own = { ...((params[field.name] ?? {}) as Config) };
              for (const key of MENU_ENTRIES) {
                const now = event.detail.value[key];
                if (now === undefined) delete own[key];
                else if (JSON.stringify(now) !== JSON.stringify(before[key])) own[key] = now;
              }
              put(field.name, Object.keys(own).length ? own : undefined);
            }}
          ></tgs-menu-editor>
        </details>`;
      })}
      ${Object.entries(definition.slots ?? {}).map(
        ([name, slot]) =>
          html`<h3>${labelFor(name)}</h3>
            ${slot.description ? html`<p>${slot.description}</p>` : nothing}
            <tgs-parts-editor
              .hass=${this.hass}
              .value=${slots[name]}
              .entity=${typeof params.entity === "string" ? params.entity : undefined}
              .accepts=${acceptedTypes(slot.accepts)}
              .implied=${impliedType(slot.accepts)}
              .path=${["slots", name]}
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
