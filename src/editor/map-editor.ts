import { define } from "../define";
import { css, html } from "lit";
import { isMap, type ValueMap } from "../ha/maps";
import { iconButton } from "../studio/ui";
import { FormElement } from "./form-element";
import { labelFor, type Field } from "./forms";
import { mapRows, mappable, statesOf, withMapRows } from "./map-model";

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
    const { attribute } = map;
    return html`<div class="card">
      <div class="body">
        <div class="bar">
          <span class="grow">${labelFor(field.name)} changes with the state</span>
          ${iconButton("mdi:close", `${labelFor(field.name)}: stop changing with the state`, () =>
            this.emit(map.default),
          )}
        </div>
        ${rows.map(
          (row, index) =>
            html`<div class="rule">
              ${this.form(
                {
                  name: "state",
                  title: attribute ? labelFor(attribute) : "State",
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
              ${this.form(
                { ...field, title: `${labelFor(field.name)} while ${row.key || "in this state"}` },
                row.value,
                (next) => set(withMapRows(map, rows.with(index, { ...row, value: next }))),
              )}
              ${iconButton("mdi:delete-outline", `Remove ${row.key}`, () =>
                set(withMapRows(map, rows.toSpliced(index, 1))),
              )}
            </div>`,
        )}
        <div class="rule">
          <span>Any other state</span>
          ${this.form(
            { ...field, title: `${labelFor(field.name)} in any other state` },
            map.default,
            (next) => set({ ...map, default: next ?? undefined }),
          )}
        </div>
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
        ${this.form(
          { name: "entity", title: "Of another entity", selector: { entity: {} } },
          map.entity,
          (entity) =>
            set(
              withMapRows(map, rows, {
                entity: typeof entity === "string" && entity ? entity : undefined,
              }),
            ),
        )}
        ${this.form(
          { name: "attribute", title: "An attribute's value", selector: { text: {} } },
          attribute,
          (next) =>
            set(
              withMapRows(map, rows, {
                attribute: typeof next === "string" && next ? next : undefined,
              }),
            ),
        )}
      </div>
    </div>`;
  }

  static override styles = [
    ...FormElement.styles,
    css`
      /* A state and what it gives, in two columns; what each is, is said to a screen reader. */
      .rule {
        display: grid;
        grid-template-columns: minmax(0, 2fr) minmax(0, 3fr) 40px;
        gap: 8px;
        align-items: center;
        margin-block: 4px;
      }
      .rule > .option.row {
        grid-template-columns: minmax(0, 1fr);
      }
      .rule > .option.row > :is(.name, .end) {
        display: none;
      }
    `,
  ];
}
define("tgs-map-editor", MapEditor);
