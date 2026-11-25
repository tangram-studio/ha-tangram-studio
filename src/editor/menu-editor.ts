import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import { domainOf } from "../ha/types";
import { isNode, type Node } from "../schema/check";
import { hasReference, type Path } from "../studio/draft";
import { iconButton } from "../studio/ui";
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
import { FormElement } from "./form-element";

/** The options of a menu that this edits. */
export const MENU_ENTRIES = ["options", "labels", "icons", "items"] as const;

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
    const entries = Object.fromEntries(
      MENU_ENTRIES.filter((key) => menu[key] !== undefined).map((key) => [key, menu[key]]),
    );
    const own = menu.items !== undefined;
    const can = (key: string) => !this.allowed || this.allowed.includes(key);
    const special = MENU_ENTRIES.some((key) => isNode(menu[key]) && "template" in menu[key]);
    const references = hasReference(this.links && own ? without(entries, "items") : entries);
    const whole = own && !Array.isArray(menu.items);
    if (this.asYaml || references || special || whole) {
      return html`<div class="bar">
          <span class="grow dim">Entries</span>
          ${this.asYaml ? this.yamlSwitch() : nothing}
        </div>
        ${this.yaml(entries, (value) =>
          this.emit({ ...without(menu, ...MENU_ENTRIES), ...(isNode(value) ? value : {}) }),
        )}`;
    }
    return html`<div class="bar" role="group" aria-label="Entries">
        <span class="grow dim">Entries</span>
        ${
          can("items") && (own || can("options") || can("labels") || can("icons"))
            ? html`<button
                  aria-pressed=${!own}
                  @click=${() => own && this.emit(without(menu, "items"))}
                >
                  From a list</button
                ><button
                  aria-pressed=${own}
                  @click=${() => {
                    if (own) return;
                    this.open = 0;
                    this.emit({ ...menu, items: [newItem(1)] });
                  }}
                >
                  My own
                </button>`
            : nothing
        }
        ${this.yamlSwitch()}
      </div>
      ${own ? this.items(menu) : this.values(menu, can)}`;
  }

  private values(menu: Node, can: (key: string) => boolean) {
    const { entity } = this;
    const stateObj = entity === undefined ? undefined : this.hass.states[entity];
    const attributes = stateObj?.attributes ?? {};
    const list = listOf(menu, entity && domainOf(entity), attributes);
    const given = list === undefined ? undefined : attributes[list];
    const offered = Array.isArray(given) ? given.map(String) : [];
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
          <input
            type="checkbox"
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
          />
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
              ? html`${iconButton(
                  "mdi:arrow-up",
                  "Move up",
                  () => {
                    this.open = undefined;
                    put(moved(values, index, -1));
                  },
                  index === 0,
                )}
                ${iconButton(
                  "mdi:arrow-down",
                  "Move down",
                  () => {
                    this.open = undefined;
                    put(moved(values, index, 1));
                  },
                  index === values.length - 1,
                )}`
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
              class="grow"
              aria-label="Value to add"
              placeholder="Another value"
              .value=${this.adding}
              @input=${(event: Event) => (this.adding = (event.target as HTMLInputElement).value)}
              @keydown=${(event: KeyboardEvent) => {
                if (event.key === "Enter") add();
              }}
            />
            <button ?disabled=${!this.adding.trim()} @click=${add}>Add</button>
          </div>`
        : nothing
    }`;
  }

  private items(menu: Node) {
    const items = Array.isArray(menu.items) ? (menu.items as unknown[]) : [];
    const put = (next: unknown[]) => this.emit({ ...menu, items: next });
    return html`${items.map((item, index) => {
        const open = this.open === index;
        const fits = isNode(item);
        const node = fits ? item : {};
        const at: Path = ["items", index];
        const set = (key: string) => (value: unknown) =>
          put(
            replaced(
              items,
              index,
              value === undefined || value === null || (value === "" && key !== "name")
                ? without(node, key)
                : { ...node, [key]: value },
            ),
          );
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
              }${String(node.name ?? "Entry")}
            </button>
            ${iconButton(
              "mdi:arrow-up",
              "Move up",
              () => {
                this.open = open ? index - 1 : undefined;
                put(moved(items, index, -1));
              },
              index === 0,
            )}
            ${iconButton(
              "mdi:arrow-down",
              "Move down",
              () => {
                this.open = open ? index + 1 : undefined;
                put(moved(items, index, 1));
              },
              index === items.length - 1,
            )}
            ${iconButton(
              "mdi:delete-outline",
              items.length === 1 ? "A menu needs an entry" : "Remove",
              () => {
                this.open = undefined;
                put(dropped(items, index));
              },
              items.length === 1,
            )}
          </div>
          ${
            open
              ? html`<div class="body">
                  ${
                    fits
                      ? html`${this.linked(
                          [...at, "name"],
                          { type: "string" },
                          { name: "name", selector: { text: {} } },
                          node.name,
                          set("name"),
                        )}
                        ${this.linked(
                          [...at, "icon"],
                          { type: "icon" },
                          { name: "icon", selector: { icon: {} } },
                          node.icon,
                          set("icon"),
                        )}
                        ${this.linked(
                          [...at, "action"],
                          { type: "action" },
                          { name: "action", selector: { ui_action: {} } },
                          node.action,
                          (value) => set("action")(value ?? { action: "none" }),
                        )}`
                      : this.yaml(item, (value) => put(replaced(items, index, value)))
                  }
                </div>`
              : nothing
          }
        </div>`;
      })}
      <button
        class="wide"
        @click=${() => {
          this.open = items.length;
          put([...items, newItem(items.length + 1)]);
        }}
      >
        <ha-icon icon="mdi:plus"></ha-icon>Add an entry
      </button>`;
  }
}
customElements.define("tgs-menu-editor", MenuEditor);

const newItem = (number: number): Node => ({ name: `Entry ${number}`, action: { action: "none" } });
