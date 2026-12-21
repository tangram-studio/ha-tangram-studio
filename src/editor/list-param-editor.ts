import { css, html, nothing } from "lit";
import { isNode } from "../schema/check";
import { hasFields, type Definition, type ListParam, type Param } from "../schema/tangram";
import { dropped, moved, replaced } from "./conditions-model";
import { transfer, type DropDetail } from "./drag";
import { FormElement } from "./form-element";
import { labelFor, paramsForm, type Field } from "./forms";

type Change = CustomEvent<{ value: unknown }>;

/** The value an item starts with: each field's default, or nothing. */
export function newItem(param: ListParam): unknown {
  if (!hasFields(param.of)) return param.of.default ?? (param.of.type === "list" ? [] : undefined);
  const item: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(param.of)) {
    if (field.default !== undefined) item[name] = field.default;
  }
  return item;
}

/** A few words that tell one item from another: its first text, or its place. */
export function itemLabel(item: unknown, index: number): string {
  const first = isNode(item)
    ? Object.values(item).find((value) => typeof value === "string" && value)
    : item;
  return typeof first === "string" || typeof first === "number"
    ? `${index + 1}. ${String(first)}`
    : `Item ${index + 1}`;
}

/**
 * A list parameter of an instance, as rows: each item a small form of its fields, added, moved and
 * removed like the parts of a component.
 */
class ListParamEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    param: { attribute: false },
    name: { attribute: false },
    open: { state: true },
  };
  declare param: ListParam;
  declare name: string;
  declare open: number | undefined;

  static override styles = [
    ...FormElement.styles,
    css`
      .add {
        margin-top: 4px;
      }
      h4 {
        margin: 12px 0 4px;
        font-size: 13px;
        font-weight: 500;
      }
    `,
  ];

  /** Its items are moved by drag here, not by an editor around it. */
  readonly dragRoot = true;

  constructor() {
    super();
    this.addEventListener("tgs-drop", (event) => {
      const { from, to } = (event as CustomEvent<DropDetail>).detail;
      event.stopPropagation();
      this.open = undefined;
      this.emit(transfer(this.value, from, to));
    });
  }

  protected override reset(): void {
    this.open = undefined;
  }

  override render() {
    const { param, value } = this;
    if (!param) return nothing;
    if (value !== undefined && !Array.isArray(value)) {
      return this.yaml(value, (next) => this.emit(next));
    }
    const items = (value ?? []) as unknown[];
    const full = param.max !== undefined && items.length >= param.max;
    const short = param.min !== undefined && items.length < param.min;
    return html`<div .dragList=${{ path: [], kind: "list" }}>
        ${items.map((item, index) => this.item(items, item, index))}
      </div>
      ${
        short
          ? html`<p class="dim">${labelFor(this.name)} needs at least ${param.min}.</p>`
          : nothing
      }
      <div class="add">
        <ha-button
          size="s"
          appearance="plain"
          ?disabled=${full}
          @click=${() => {
            this.open = items.length;
            this.emit([...items, newItem(param)]);
          }}
        >
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add to
          ${labelFor(this.name).toLowerCase()}
        </ha-button>
      </div>`;
  }

  private item(items: unknown[], item: unknown, index: number) {
    const open = this.open === index;
    const set = (next: unknown) => this.emit(replaced(items, index, next));
    return html`<div class="card" data-drag-item>
      <div class="head">
        ${this.dragHandle()}
        <button
          class="toggle"
          aria-expanded=${open}
          @click=${() => (this.open = open ? undefined : index)}
        >
          ${itemLabel(item, index)}
        </button>
        ${this.arrows(
          index,
          items.length,
          (by) => {
            this.open = open ? index + by : this.open;
            this.emit(moved(items, index, by));
          },
          () => {
            this.open = undefined;
            this.emit(dropped(items, index));
          },
        )}
      </div>
      ${open ? html`<div class="body">${this.fields(item, index, set)}</div>` : nothing}
    </div>`;
  }

  private fields(item: unknown, index: number, set: (value: unknown) => void) {
    const { of } = this.param;
    if (!hasFields(of)) return this.field("value", of, item, index, set);
    const node = isNode(item) ? item : {};
    return Object.entries(of).map(([name, field]) =>
      this.field(name, field, node[name], index, (next) => {
        const updated = { ...node, [name]: next };
        if (next === undefined || next === "") delete updated[name];
        set(updated);
      }),
    );
  }

  private field(
    name: string,
    param: Param,
    value: unknown,
    index: number,
    set: (value: unknown) => void,
  ) {
    if (param.type === "list") {
      return html`<h4>${labelFor(name)}</h4>
        <tgs-list-param-editor
          .hass=${this.hass}
          .param=${param}
          .name=${name}
          .value=${value}
          .path=${[...this.path, index, name]}
          @value-changed=${(event: Change) => {
            event.stopPropagation();
            set(event.detail.value);
          }}
        ></tgs-list-param-editor>`;
    }
    const definition = { params: { [name]: param } } as unknown as Definition;
    const [field] = paramsForm(definition) as [Field];
    return this.form(
      name === "value" ? { ...field, title: `${labelFor(this.name)} ${index + 1}` } : field,
      value,
      set,
      param.description,
    );
  }
}
customElements.define("tgs-list-param-editor", ListParamEditor);
