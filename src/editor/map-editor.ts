import { html, nothing } from "lit";
import { isMap, type ValueMap } from "../ha/maps";
import { isNode } from "../schema/check";
import { iconButton } from "../studio/ui";
import { FormElement } from "./form-element";
import { labelFor, type Field } from "./forms";
import { mapRows, mappable, withMapRows } from "./map-model";

/**
 * A value picked by state, as rows: "while the state is X, Y", and a value for any other state.
 * `field` is the option's own field, so each value is chosen the way the option is.
 */
class MapEditor extends FormElement {
  static override properties = {
    ...FormElement.properties,
    field: { attribute: false },
  };
  declare field: Field;

  protected override reset(): void {}

  override render() {
    const { value, field } = this;
    if (!isMap(value) || !mappable(field)) return this.yaml(value, (next) => this.emit(next));
    const map: ValueMap = value;
    const rows = mapRows(map);
    const id = map.entity ?? this.entity;
    const states = id ? statesOf(this.hass?.states[id]) : [];
    const set = (next: ValueMap) => this.emit(next);
    return html`<div class="card">
      <div class="body">
        <div class="bar">
          <span class="grow">${labelFor(field.name)} changes with the state</span>
          ${iconButton("mdi:close", `${labelFor(field.name)}: stop changing with the state`, () =>
            this.emit(map.default),
          )}
        </div>
        ${this.form(
          { name: "entity", title: "Of (empty: its own entity)", selector: { entity: {} } },
          map.entity,
          (entity) =>
            set(
              withMapRows(map, rows, {
                entity: typeof entity === "string" && entity ? entity : undefined,
              }),
            ),
        )}
        ${this.form(
          { name: "attribute", title: "Attribute (empty: the state)", selector: { text: {} } },
          map.attribute,
          (attribute) =>
            set(
              withMapRows(map, rows, {
                attribute: typeof attribute === "string" && attribute ? attribute : undefined,
              }),
            ),
        )}
        ${rows.map(
          (row, index) =>
            html`<div class="bar">
              <div class="state">
                ${this.form(
                  {
                    name: "state",
                    title: "State",
                    selector: {
                      select: {
                        mode: "dropdown",
                        custom_value: true,
                        options: [...new Set([row.key, ...states])].filter(Boolean),
                      },
                    },
                  },
                  row.key,
                  (key) =>
                    set(withMapRows(map, rows.with(index, { ...row, key: String(key ?? "") }))),
                )}
              </div>
              <div class="grow">
                ${this.form({ ...field, title: "Then" }, row.value, (next) =>
                  set(withMapRows(map, rows.with(index, { ...row, value: next }))),
                )}
              </div>
              ${iconButton("mdi:delete-outline", `Remove ${row.key}`, () =>
                set(withMapRows(map, rows.toSpliced(index, 1))),
              )}
            </div>`,
        )}
        <ha-button
          size="s"
          appearance="plain"
          @click=${() => {
            const used = new Set(rows.map(({ key }) => key));
            const key = states.find((s) => !used.has(s)) ?? "";
            set(withMapRows(map, [...rows, { key, value: map.default }]));
          }}
        >
          <ha-icon slot="start" icon="mdi:plus"></ha-icon>Add a state
        </ha-button>
        ${this.form({ ...field, title: "Any other state" }, map.default, (next) =>
          set({ ...map, default: next ?? undefined }),
        )}
      </div>
    </div>`;
  }
}
customElements.define("tgs-map-editor", MapEditor);

/** States worth offering: the present one, the entity's options, and those every entity has. */
function statesOf(stateObj: { state: string; attributes: Record<string, unknown> } | undefined) {
  if (!stateObj) return ["on", "off", "unavailable", "missing"];
  const options = stateObj.attributes.options;
  const own = Array.isArray(options) ? options.map(String) : [];
  const toggles = /^(on|off)$/.test(stateObj.state) ? ["on", "off"] : [];
  return [...new Set([stateObj.state, ...toggles, ...own, "unavailable", "missing"])];
}

/** The switch beside an option that makes it change with the state, or `nothing`. */
export function mapSwitch(field: Field, value: unknown, set: (value: unknown) => void) {
  if (!mappable(field) || isMap(value) || (isNode(value) && "template" in value)) return nothing;
  return iconButton("mdi:state-machine", `${labelFor(field.name)}: change with the state`, () =>
    set({ map: {}, ...(value !== undefined && { default: value }) }),
  );
}
