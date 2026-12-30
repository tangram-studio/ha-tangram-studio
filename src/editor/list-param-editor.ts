import { define } from "../define";
import { css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { asFields, hasFields, inGroups, type ListParam, type Param } from "../schema/tangram";
import { isAround, isGiven, type Path } from "../studio/draft";
import { dropped, moved, replaced } from "./conditions-model";
import { transfer, type DropDetail } from "./drag";
import { iconButton, listHead } from "../studio/ui";
import { FormElement } from "./form-element";
import { labelFor, paramField, passedTo } from "./forms";
import { grouped, lineControl } from "./rows";

/** The value an item starts with: each field's default, or nothing. */
export function newItem(param: ListParam): unknown {
  if (!hasFields(param.of)) return param.of.default ?? (param.of.type === "list" ? [] : undefined);
  const item: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(param.of)) {
    if (field.default !== undefined) item[name] = field.default;
  }
  return item;
}

/** How an item is shown in its list: by an entity's name where it has one, else its first text. */
export function itemRow(
  item: unknown,
  index: number,
  hass: Hass | undefined,
): { title: string; about: string; icon?: string; entity?: string } {
  const values = isNode(item) ? Object.values(item) : [item];
  const texts = values.filter(
    (value): value is string | number =>
      (typeof value === "string" && value !== "") || typeof value === "number",
  );
  const entity = texts.find(
    (value): value is string => typeof value === "string" && Boolean(hass?.states[value]),
  );
  const icon = isNode(item) && typeof item.icon === "string" ? item.icon : undefined;
  const named = isNode(item) && typeof item.name === "string" ? item.name : undefined;
  const friendly = entity && hass?.states[entity]?.attributes.friendly_name;
  const first = texts.find((value) => value !== icon);
  const title = named || (typeof friendly === "string" ? friendly : undefined) || first;
  return {
    title: title === undefined ? `Item ${index + 1}` : String(title),
    about: entity !== undefined && entity !== title ? entity : "",
    ...(icon !== undefined && { icon }),
    ...(entity !== undefined && { entity }),
  };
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
    heading: { attribute: false },
    about: { attribute: false },
    open: { state: true },
  };
  declare param: ListParam;
  declare name: string;
  /** Its title, when not its name's, and what it is for, said under it. */
  declare heading: string | undefined;
  declare about: string | undefined;
  declare open: number | undefined;

  static override styles = [
    ...FormElement.styles,
    css`
      .line {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 44px;
      }
      .line > .grow {
        min-width: 0;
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
    const title = this.heading ?? labelFor(this.name);
    const full = param.max !== undefined && items.length >= param.max;
    return html`${listHead(
        title,
        this.about,
        html`<ha-button
          size="s"
          appearance="plain"
          aria-label=${`Add to ${(title || labelFor(this.name)).toLowerCase()}`}
          ?disabled=${full}
          @click=${() => {
            this.open = items.length;
            this.emit([...items, newItem(param)]);
          }}
        >
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add
        </ha-button>`,
      )}
      <div .dragList=${{ path: [], kind: "list" }}>
        ${items.map((item, index) => this.item(items, hasFields(param.of) ? asFields(param.of, item) : item, index))}
      </div>
      ${this.links?.each(this.path, passedTo(param) ?? { type: "list" }) ?? nothing}
      ${this.short(items)}`;
  }

  /** Said while it has fewer items than it needs. */
  private short(items: unknown[]) {
    const { min } = this.param;
    return min !== undefined && items.length < min
      ? html`<p class="dim">Needs at least ${min}.</p>`
      : nothing;
  }

  /** An item that is one value is one line: to move, to choose, to remove. */
  private line(items: unknown[], item: unknown, index: number) {
    const { of } = this.param;
    if (hasFields(of) || isAround(item) || isGiven(item)) return undefined;
    const name = `${labelFor(this.name)} ${index + 1}`;
    const control = lineControl(this.hass, paramField(name, of), name, item, (next) =>
      this.emit(replaced(items, index, next ?? "")),
    );
    if (!control) return undefined;
    return html`<div class="line" data-drag-item>
      ${this.dragHandle()}
      <div class="grow">${control}</div>
      ${iconButton("mdi:delete-outline", `Remove ${name.toLowerCase()}`, () =>
        this.emit(dropped(items, index)),
      )}
    </div>`;
  }

  private item(items: unknown[], item: unknown, index: number) {
    const line = this.line(items, item, index);
    if (line) return line;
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
          ${this.shown(item, index)}
        </button>
        ${this.rowMenu(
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
          this.param.max === undefined || items.length < this.param.max
            ? () => {
                this.open = undefined;
                this.emit(items.toSpliced(index, 0, item));
              }
            : undefined,
        )}
      </div>
      ${open ? html`<div class="body">${this.fields(item, index, set)}</div>` : nothing}
    </div>`;
  }

  private shown(item: unknown, index: number) {
    const { links } = this;
    const around = links && (isAround(item) || isGiven(item));
    if (around) return this.words(html`<ha-icon icon="mdi:repeat"></ha-icon>`, links.words(item));
    const { title, about, icon, entity } = itemRow(
      links ? links.resolve(item, [...this.path, index]) : item,
      index,
      this.hass,
    );
    return this.words(
      icon
        ? html`<ha-icon icon=${icon}></ha-icon>`
        : entity
          ? html`<ha-state-icon
              .hass=${this.hass}
              .stateObj=${this.hass.states[entity]}
            ></ha-state-icon>`
          : nothing,
      title,
      about,
    );
  }

  private fields(item: unknown, index: number, set: (value: unknown) => void) {
    const { of } = this.param;
    const { links } = this;
    const at: Path = [index];
    if (links && isAround(item)) return this.repeated(item, at, set);
    if (!hasFields(of)) return this.field(undefined, of, item, at, set);
    if (links && isGiven(item))
      return html`<div class="option">
        ${links.bound(item, "Item")} ${links.link([...this.path, ...at], { type: "list" }, item)}
      </div>`;
    const node = isNode(item) ? item : {};
    return grouped(
      inGroups(of),
      (name) =>
        this.field(name, of[name]!, node[name], at, (next) => {
          const updated = { ...node, [name]: next };
          if (next === undefined || next === "") delete updated[name];
          set(updated);
        }),
      (name) => node[name] !== undefined,
    );
  }

  /** An item made for each of another list, or only if something is given. */
  private repeated(item: Node, at: Path, set: (value: unknown) => void) {
    const { of } = this.param;
    const { render } = item;
    const inner: Path = [...at, "render"];
    const put = (next: unknown) => set({ ...item, render: next });
    return html`${this.links!.around([...this.path, ...at])}
    ${
      hasFields(of)
        ? Object.entries(of).map(([name, field]) =>
            this.field(name, field, isNode(render) ? render[name] : undefined, inner, (next) => {
              const updated: Node = { ...(isNode(render) ? render : {}), [name]: next };
              if (next === undefined || next === "") delete updated[name];
              put(updated);
            }),
          )
        : this.field(undefined, of, render, inner, put)
    }`;
  }

  /** A field of the item at `at`, or the item itself, where it is one value. */
  private field(
    name: string | undefined,
    param: Param,
    value: unknown,
    at: Path,
    set: (value: unknown) => void,
  ) {
    const field = paramField(name ?? "value", param);
    return this.linked(
      name === undefined ? at : [...at, name],
      passedTo(param),
      name === undefined
        ? { ...field, title: `${this.heading || labelFor(this.name)} ${Number(at[0]) + 1}` }
        : field,
      value,
      set,
      param.description,
      value,
      undefined,
      { classes: "explained" },
    );
  }
}
define("tgs-list-param-editor", ListParamEditor);
