import { define } from "../define";
import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { domainOf } from "../ha/types";
import { isNode, isTemplate, type Node } from "../schema/check";
import { offeredIn } from "../schema/menus";
import { hasReference, isAround, isGiven, type Path } from "../studio/draft";
import { toggle } from "../studio/ui";
import {
  dropped,
  listOf,
  menuValues,
  moved,
  replaced,
  withEntry,
  withValues,
  without,
} from "./conditions-model";
import { helpText } from "../schema/help";
import { FormElement } from "./form-element";
import { menuForm } from "./forms";

/** The options of a menu that this edits. */
export const MENU_ENTRIES = ["options", "labels", "icons", "items"] as const;

const LISTED = new Set(["options", "labels", "icons"]);
const VALUES: Node = { type: "list", of: { type: "string" } };
/** Whether something else than what is written here gives it, whole or in part. */
const given = (value: unknown): boolean => isTemplate(value) || hasReference(value);

/** What a menu offers: values of a list the entity has, or entries of one's own. */
class MenuEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    allowed: { attribute: false },
    open: { state: true },
    adding: { state: true },
  };
  /** Of `MENU_ENTRIES`, where a tangram offers only some. */
  declare allowed: readonly string[] | undefined;
  declare open: number | undefined;
  declare adding: string;

  constructor() {
    super();
    this.adding = "";
  }

  protected override reset(): void {
    this.open = undefined;
    this.adding = "";
  }

  override render() {
    const menu = isNode(this.value) ? this.value : {};
    const own = menu.items !== undefined;
    const can = (key: string) => !this.allowed || this.allowed.includes(key);
    return html`<div class="bar" role="group" aria-label="Entries">
        <span class="grow dim">Entries</span>
        ${
          can("items") && (own || can("options") || can("labels") || can("icons"))
            ? html`${toggle("From a list", !own, () => own && this.emit(without(menu, "items")))}
              ${toggle("My own", own, () => {
                if (own) return;
                this.open = 0;
                this.emit({ ...menu, items: [newItem(1)] });
              })}`
            : nothing
        }
      </div>
      ${
        own
          ? this.items(menu)
          : ["options", "labels", "icons"].some((key) => given(menu[key]))
            ? this.byOption(menu, can)
            : html`${this.values(menu, can)} ${this.links ? this.whole(menu, can) : nothing}`
      }`;
  }

  /** Each of its options by itself: something else gives one of them. */
  private byOption(menu: Node, can: (key: string) => boolean) {
    return menuForm()
      .filter(({ name }) => LISTED.has(name) && can(name))
      .map((field) => {
        const { name } = field;
        const set = (value: unknown) => {
          const none = value == null || (Array.isArray(value) && !value.length);
          this.emit(none ? without(menu, name) : { ...menu, [name]: value });
        };
        const kind = name === "options" ? VALUES : undefined;
        return this.linked([name], kind, field, menu[name], set, helpText("", name, "menu"));
      });
  }

  /** Its values as a whole can be each use's to choose. */
  private whole(menu: Node, can: (key: string) => boolean) {
    if (!can("options")) return nothing;
    return html`<div class="option">
      <p class="value dim">
        ${menu.options === undefined ? "Every value is offered, and new ones too." : "Only these are offered."}
      </p>
      ${this.links!.link([...this.path, "options"], VALUES, menu.options)}
    </div>`;
  }

  private values(menu: Node, can: (key: string) => boolean) {
    const { entity } = this;
    const stateObj = entity === undefined ? undefined : this.hass.states[entity];
    const attributes = stateObj?.attributes ?? {};
    const list = listOf(menu, entity && domainOf(entity), attributes);
    const offered = (list !== undefined && offeredIn(list, attributes)) || [];
    const values = menuValues(menu, offered);
    const put = (next: typeof values) => this.emit(withValues(menu, next, offered));
    const add = () => {
      const value = this.adding.trim();
      if (!value || values.some((item) => item.value === value && item.shown)) return;
      this.adding = "";
      put([
        ...values.filter((item) => item.value !== value),
        { value, shown: true, extra: !offered.includes(value) },
      ]);
    };
    return html`${
      offered.length
        ? nothing
        : html`<p class="dim">
            ${
              entity === undefined
                ? "Choose an entity to see its values, or add them by name."
                : "This entity offers no values now; add them by name."
            }
          </p>`
    }
    ${values.map((item, index) => {
      const open = this.open === index;
      const labels = isNode(menu.labels) ? menu.labels : {};
      const icons = isNode(menu.icons) ? menu.icons : {};
      const named = labels[item.value];
      return html`<div class="card">
        <div class="head">
          <ha-checkbox
            aria-label="Offer ${item.value}"
            .checked=${live(item.shown)}
            ?disabled=${!can("options")}
            @change=${(event: Event) =>
              put(
                replaced(values, index, {
                  ...item,
                  shown: (event.target as HTMLInputElement).checked,
                }),
              )}
          ></ha-checkbox>
          <button
            class="toggle ${item.shown ? "" : "dim"}"
            aria-expanded=${open}
            @click=${() => (this.open = open ? undefined : index)}
          >
            ${
              typeof icons[item.value] === "string"
                ? html`<ha-icon icon=${String(icons[item.value])}></ha-icon>`
                : nothing
            }
            <span
              >${typeof named === "string" ? `${named} (${item.value})` : item.value}
              ${item.extra && offered.length ? html`<span class="tag">not offered now</span>` : nothing}</span
            >
          </button>
          ${
            can("options") && item.shown
              ? this.rowMenu(index, values.length, (by) => {
                  this.open = undefined;
                  put(moved(values, index, by));
                })
              : nothing
          }
        </div>
        ${
          open
            ? html`<div class="body">
                ${
                  can("labels")
                    ? this.form({ name: "label", selector: { text: {} } }, named, (value) =>
                        this.emit(withEntry(menu, "labels", item.value, value)),
                      )
                    : nothing
                }
                ${
                  can("icons")
                    ? this.form(
                        { name: "icon", selector: { icon: {} } },
                        icons[item.value],
                        (value) => this.emit(withEntry(menu, "icons", item.value, value)),
                      )
                    : nothing
                }
              </div>`
            : nothing
        }
      </div>`;
    })}
    ${
      can("options")
        ? html`<div class="bar">
            <input
              class="entry grow"
              type="text"
              aria-label="Another value"
              placeholder="Another value"
              .value=${this.adding}
              @input=${(event: Event) => (this.adding = (event.target as HTMLInputElement).value)}
              @keydown=${(event: KeyboardEvent) => {
                if (event.key === "Enter") add();
              }}
            />
            <ha-button size="s" appearance="plain" ?disabled=${!this.adding.trim()} @click=${add}
              >Add</ha-button
            >
          </div>`
        : nothing
    }`;
  }

  /** One entry, or what makes one for each item of a list or only if something is given. */
  private entry(item: unknown, at: Path, put: (item: unknown) => void): unknown {
    const { links } = this;
    if (!isNode(item)) return this.yaml(item, put);
    if (links && isGiven(item)) {
      return html`<div class="option">
        ${links.bound(item, "Entry")} ${links.link([...this.path, ...at], { type: "string" }, item)}
      </div>`;
    }
    if (links && isAround(item)) {
      const { render } = item;
      const inner: Path = [...at, "render"];
      return html`${links.around([...this.path, ...at])}
      ${
        Array.isArray(render)
          ? render.map((one: unknown, index) =>
              this.entry(one, [...inner, index], (next) =>
                put({ ...item, render: replaced(render as unknown[], index, next) }),
              ),
            )
          : this.entry(render, inner, (next) => put({ ...item, render: next }))
      }`;
    }
    const set = (key: string) => (value: unknown) =>
      put(
        value === undefined || value === null || (value === "" && key !== "name")
          ? without(item, key)
          : { ...item, [key]: value },
      );
    return html`${this.linked(
      [...at, "name"],
      { type: "string" },
      { name: "name", selector: { text: {} } },
      item.name,
      set("name"),
    )}
    ${this.linked(
      [...at, "icon"],
      { type: "icon" },
      { name: "icon", selector: { icon: {} } },
      item.icon,
      set("icon"),
    )}
    ${this.linked(
      [...at, "action"],
      { type: "action" },
      { name: "action", selector: { ui_action: {} } },
      item.action,
      (value) => set("action")(value ?? { action: "none" }),
    )}
    ${links && at.at(-1) !== "render" ? links.wrap([...this.path, ...at]) : nothing}`;
  }

  private items(menu: Node) {
    const { links } = this;
    if (links && isGiven(menu.items)) {
      return html`<div class="option">
        ${links.bound(menu.items, "Entries")}
        ${links.link([...this.path, "items"], { type: "list" }, menu.items)}
      </div>`;
    }
    if (!Array.isArray(menu.items))
      return this.yaml(menu.items, (items) => this.emit({ ...menu, items }));
    const items = menu.items as unknown[];
    const put = (next: unknown[]) => this.emit({ ...menu, items: next });
    return html`${items.map((item, index) => {
        const open = this.open === index;
        const node = isNode(item) ? item : {};
        const at: Path = ["items", index];
        return html`<div class="card">
          <div class="head">
            <button
              class="toggle"
              aria-expanded=${open}
              @click=${() => (this.open = open ? undefined : index)}
            >
              ${
                typeof node.icon === "string"
                  ? html`<ha-icon icon=${node.icon}></ha-icon>`
                  : nothing
              }${
                links && (isAround(item) || hasReference(node.name))
                  ? links.words(isAround(item) ? item : node.name)
                  : String(node.name ?? "Entry")
              }
            </button>
            ${this.rowMenu(
              index,
              items.length,
              (by) => {
                this.open = open ? index + by : undefined;
                put(moved(items, index, by));
              },
              // A menu needs an entry.
              items.length > 1
                ? () => {
                    this.open = undefined;
                    put(dropped(items, index));
                  }
                : undefined,
              () => {
                this.open = undefined;
                put(items.toSpliced(index, 0, item));
              },
            )}
          </div>
          ${
            open
              ? html`<div class="body">
                  ${this.entry(item, at, (next) => put(replaced(items, index, next)))}
                </div>`
              : nothing
          }
        </div>`;
      })}
      <ha-button
        size="s"
        appearance="plain"
        @click=${() => {
          this.open = items.length;
          put([...items, newItem(items.length + 1)]);
        }}
      >
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add an entry
      </ha-button>`;
  }
}
define("tgs-menu-editor", MenuEditor);

const newItem = (number: number): Node => ({ name: `Entry ${number}`, action: { action: "none" } });
