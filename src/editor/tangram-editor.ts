import { transfer, type DropDetail } from "./drag";
import { LitElement, css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import {
  acceptedTypes,
  definitionSchema,
  impliedType,
  type Definition,
  type ListParam,
} from "../schema/tangram";
import { idOf } from "../tangram/resolve";
import { registry, type Snapshot } from "../tangram/registry-client";
import { themeChoices } from "../tangram/themes";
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
import { MENU_ENTRIES } from "./menu-editor";

const isMenuEntry = (name: string): boolean => (MENU_ENTRIES as readonly string[]).includes(name);

type Config = Record<string, unknown>;
type Change = CustomEvent<{ value: Config }>;

const label = (field: Field): string => field.title ?? labelFor(field.name);

/** The options of a `custom:tangram-card`: which tangram, and what that one declares. */
class TangramCardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false },
    config: { state: true },
    snapshot: { state: true },
  };
  declare hass: Hass;
  declare config: Config | undefined;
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
    const picker: Field[] = [
      {
        name: "tangram",
        required: true,
        selector: { select: { mode: "dropdown", options: Object.keys(snapshot.tangrams).sort() } },
      },
    ];
    const entry = Object.hasOwn(snapshot.tangrams, id) ? snapshot.tangrams[id] : undefined;
    const parsed = entry && definitionSchema.safeParse(entry.definition);
    return html`<ha-form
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
          this.save({ ...rest, ...event.detail.value });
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
      ${
        parsed && !parsed.success
          ? html`<p>This tangram has an error; its options appear once it is fixed.</p>`
          : nothing
      }`;
  }

  /** Its theme and style, laid over the tangram's own. */
  private look(config: Config, snapshot: Snapshot) {
    const { theme, style } = config;
    return html`<details>
      <summary>Look</summary>
      <ha-form
        .hass=${this.hass}
        .data=${{ theme, style: style ?? {} }}
        .schema=${lookForm(themeChoices(this.hass, snapshot))}
        .computeLabel=${label}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const value = event.detail.value as { theme?: unknown; style?: Config };
          const next: Config = { ...config, theme: value.theme || undefined };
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

  private options(config: Config, definition: Definition) {
    const params = (config.params ?? {}) as Config;
    const slots = (config.slots ?? {}) as Config;
    const shown = withDefaults(definition.params, params);
    const fields = paramsForm(definition);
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
    return html`<ha-form
        .hass=${this.hass}
        .data=${templateTexts(form, shown)}
        .schema=${withTemplates(form, shown)}
        .computeLabel=${label}
        .computeHelper=${(field: Field) => definition.params?.[field.name]?.description}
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
