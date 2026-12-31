import { html, nothing, type TemplateResult } from "lit";
import { isMap } from "../ha/maps";
import type { Hass } from "../ha/types";
import { isNode, isTemplate, type Node } from "../schema/check";
import { hasReference, isGiven, type Path } from "../studio/draft";
import type { Links } from "./form-element";
import {
  STOPS_SELECTOR,
  TEMPLATE_HELP,
  asYaml,
  fromTemplateText,
  labelFor,
  templateField,
  type Field,
} from "./forms";
import { mappable } from "./map-model";
import { isOwnAction } from "./own-action-model";
import { choicesOf, countOf, lineControl, optionRow, type Usual } from "./rows";
import { fromStopRows, stopRows } from "./stops";

// The one place that says how a value is edited: in Home Assistant's own form where it has a field
// for it, else in an editor of this library's. The card editors, the Studio and every editor of
// something inside another use it, so an option is edited the same way wherever it is set. YAML is
// left only for a value that is none the option can have.

type Change = CustomEvent<{ value: unknown }>;
export type Set = (value: unknown) => void;

export interface Context {
  hass: Hass;
  /** The component's own entity and area. */
  entity?: string | undefined;
  area?: string | undefined;
  /** In the Studio, what lets a parameter set the value, or something in it. */
  links?: Links | undefined;
  /** Where the value is. */
  path: Path;
}

/** What an option's line has beside its value. */
export interface Line {
  field: Field;
  /** As its control shows it, and as it is written. */
  value: unknown;
  raw: unknown;
  set: Set;
  about?: string | undefined;
  usual?: Usual | undefined;
  /** What sets it, at the end of the line. */
  end?: unknown;
  under?: boolean | undefined;
  classes?: string | undefined;
  unused?: unknown;
  /** Of a line of text: it can be left out. */
  none?: boolean | undefined;
  /** Shown at once, not under its name: the line was opened to get here. */
  open?: boolean | undefined;
  /** Its control, where the field has none of its own. */
  control?: unknown;
}

/** Whether a field is drawn as a line: what is only YAML, or a template to write, has all the room. */
export const isLine = ({ as, selector = {} }: Field): boolean =>
  as !== undefined || !("template" in selector || ("object" in selector && !hasFields(selector)));
const hasFields = ({ object }: Record<string, unknown>): boolean =>
  isNode(object) && object.fields !== undefined;

/** An option as one line, whatever its value; what takes more room opens under its name. */
export function optionLine(context: Context, line: Line): TemplateResult {
  const { hass, entity, area, links, path } = context;
  const { field, value, raw, set, about, usual, end, under = false, classes, unused, none } = line;
  const name = label(field);
  const row = { name, about, end, under, classes: classes ?? "", unused };
  if (links && isGiven(raw)) return optionRow({ ...row, control: links.bound(raw, name) });
  if (line.control !== undefined && !hasReference(raw))
    return optionRow({ ...row, control: line.control });
  if (field.as === "line" && !isTemplate(value))
    return optionRow({
      ...row,
      whole: true,
      control: html`<tgs-line-editor
        .hass=${hass}
        .heading=${name}
        .about=${about}
        .usual=${usual?.words ?? ""}
        .none=${none ?? false}
        .value=${value}
        .entity=${entity}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-line-editor>`,
    });
  if ((field.as === "address" || field.as === "width") && !isTemplate(value))
    return optionRow({
      ...row,
      control: html`<tgs-small-editor
        .hass=${hass}
        .field=${field}
        .value=${value}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-small-editor>`,
    });
  // Its box says what it is.
  if (field.as === "css" && !isTemplate(value))
    return optionRow({
      ...row,

      about: undefined,
      whole: true,
      control: valueEditor(context, field, value, set),
    });
  const action = field.selector !== undefined && "ui_action" in field.selector;
  if (action && isOwnAction(value))
    return optionRow({
      ...row,
      control: html`<tgs-own-action
        .hass=${hass}
        .field=${field}
        .name=${name}
        .value=${value}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-own-action>`,
    });
  if (action && links && !isTemplate(value))
    return optionRow({
      ...row,
      control: html`<tgs-mixed-editor
        .hass=${hass}
        .field=${field}
        .usual=${usual}
        .value=${value}
        .entity=${entity}
        .area=${area}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-mixed-editor>`,
    });
  const odd = isTemplate(value) || isMap(value) || asYaml(field, value) || hasReference(value);
  const control = odd ? undefined : lineControl(hass, field, name, value, set, usual);
  if (control) return optionRow({ ...row, control });
  // Its editor says what it is; the others open under their names.
  if (odd || field.as === "conditions" || field.as === "card")
    return optionRow({
      ...row,
      whole: true,
      control: valueEditor(
        context,
        field,
        value,
        set,
        field.as === "conditions" ? about : undefined,
      ),
    });
  const many = manyOf(field);
  if (many)
    return optionRow({
      ...row,
      control: html`<tgs-several
        .hass=${hass}
        .name=${name}
        .selector=${many}
        .label=${(one: string) =>
          choicesOf((many.select as Node | undefined)?.options).find(({ value }) => value === one)
            ?.label ?? one}
        .none=${usual?.words || (many.select ? "Pick one" : "")}
        .value=${value}
        @value-changed=${taken((next) => set((next as unknown[]).length ? next : undefined))}
      ></tgs-several>`,
    });
  if (line.open)
    return optionRow({
      ...row,
      about: undefined,
      whole: true,
      control: valueEditor(context, { ...field, title: "" }, value, set, about),
    });
  const said = countOf(value);
  return optionRow({
    ...row,
    about: undefined,
    whole: true,
    control: html`<tgs-fold-row
      .name=${name}
      .said=${said}
      .add=${!said}
      .about=${about}
      .at=${path.join(".")}
      .content=${() => valueEditor(context, { ...field, title: "" }, value, set)}
    ></tgs-fold-row>`,
  });
}

/** How one is picked, where the option takes several plain values. */
function manyOf({ as, selector = {} }: Field): Record<string, unknown> | undefined {
  const { text, select } = selector;
  if (as) return undefined;
  if (isNode(text) && text.multiple === true) return { text: {} };
  return isNode(select) && select.multiple === true
    ? { select: { ...select, multiple: false } }
    : undefined;
}

export const label = (field: Field): string => field.title ?? labelFor(field.name);

const schemas = new Map<string, Field[]>();
/** The same list each time, so that a form does not start over. */
function schemaOf(field: Field): Field[] {
  const key = JSON.stringify(field);
  let schema = schemas.get(key);
  if (!schema) schemas.set(key, (schema = [field]));
  return schema;
}

const taken = (set: Set) => (event: Change) => {
  event.stopPropagation();
  set(event.detail.value);
};

/** A field of Home Assistant's form; a template in its template editor. */
function inForm({ hass }: Context, field: Field, value: unknown, set: Set, helper?: string) {
  const template = isTemplate(value);
  const stops = field.selector === STOPS_SELECTOR;
  const odd = !template && (asYaml(field, value) || hasReference(value));
  const shown = template
    ? templateField(field)
    : odd
      ? { name: field.name, title: label(field), selector: { object: {} } }
      : field;
  const data = template ? value.template : stops && !odd ? stopRows(value) : value;
  return html`<ha-form
    class="value"
    .hass=${hass}
    .data=${{ [field.name]: data }}
    .schema=${schemaOf(shown)}
    .computeLabel=${label}
    .computeHelper=${({ name }: Field) =>
      name === field.name ? (template ? TEMPLATE_HELP : helper) : undefined}
    @value-changed=${(event: CustomEvent<{ value: Record<string, unknown> }>) => {
      event.stopPropagation();
      const next = event.detail.value[field.name];
      if (JSON.stringify(next) === JSON.stringify(data)) return;
      set(template ? fromTemplateText(next) : stops && !odd ? fromStopRows(next) : next);
    }}
  ></ha-form>`;
}

/** The editor of a value of this field. */
export function valueEditor(
  context: Context,
  field: Field,
  value: unknown,
  set: Set,
  helper?: string,
): TemplateResult {
  const { hass, entity, area, links, path } = context;
  if (isTemplate(value) && field.as !== "line") return inForm(context, field, value, set, helper);
  // What holds values that a parameter can give, but no control for them of its own.
  const mixed =
    links &&
    (field.as === "card" ||
      (field.selector && "ui_action" in field.selector) ||
      (hasReference(value) && (!field.as || field.as === "features")));
  if (mixed) {
    return html`<tgs-mixed-editor
      class="value"
      .hass=${hass}
      .field=${field}
      .value=${value}
      .about=${helper}
      .entity=${entity}
      .area=${area}
      .links=${links}
      .path=${path}
      @value-changed=${taken(set)}
    ></tgs-mixed-editor>`;
  }
  switch (field.as) {
    case "line":
      return html`<tgs-line-editor
        class="value"
        .hass=${hass}
        .heading=${label(field)}
        .about=${helper}
        .value=${value}
        .entity=${entity}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-line-editor>`;
    case "list":
      return html`<tgs-list-param-editor
        class="value"
        .hass=${hass}
        .param=${field.param}
        .name=${field.name}
        .heading=${label(field)}
        .about=${helper}
        .value=${value}
        .entity=${entity}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-list-param-editor>`;
    case "conditions":
      return html`<div class="value">
        <h4>${label(field)}</h4>
        ${helper ? html`<p class="dim">${helper}</p>` : nothing}
        <tgs-conditions-editor
          .hass=${hass}
          .value=${value}
          .entity=${entity}
          .links=${links}
          .path=${path}
          @value-changed=${taken(set)}
        ></tgs-conditions-editor>
      </div>`;
    case "group":
      return html`<tgs-group-editor
        class="value"
        .hass=${hass}
        .field=${field}
        .about=${helper}
        .value=${value}
        .entity=${entity}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-group-editor>`;
    case "pairs":
    case "confirmation":
    case "address":
    case "width":
    case "sides":
      return html`<tgs-small-editor
        class="value"
        .hass=${hass}
        .field=${field}
        .about=${helper}
        .value=${value}
        .entity=${entity}
        .links=${links}
        .path=${path}
        @value-changed=${taken(set)}
      ></tgs-small-editor>`;
    case "card":
      return html`<tgs-ha-card-editor
        class="value"
        .hass=${hass}
        .value=${value}
        @value-changed=${taken(set)}
      ></tgs-ha-card-editor>`;
    case "features":
      return html`<tgs-features-editor
        class="value"
        .hass=${hass}
        .value=${value}
        .entity=${entity}
        .area=${area}
        @value-changed=${taken(set)}
      ></tgs-features-editor>`;
    case "css":
      return html`<tgs-css-editor
        opened
        .hass=${hass}
        .type=${field.of}
        .value=${value}
        @value-changed=${taken(set)}
      ></tgs-css-editor>`;
    case "entries":
      return html`<tgs-menu-editor
        class="value"
        .hass=${hass}
        .value=${{ [field.name]: value ?? [] }}
        .allowed=${[field.name]}
        .entity=${entity}
        .links=${links}
        .path=${path.slice(0, -1)}
        @value-changed=${taken((menu) => set(isNode(menu) ? menu[field.name] : undefined))}
      ></tgs-menu-editor>`;
  }
  if (isMap(value) && mappable(field)) {
    return html`<tgs-map-editor
      class="value"
      .hass=${hass}
      .value=${value}
      .field=${field}
      .entity=${entity}
      .links=${links}
      .path=${path}
      @value-changed=${taken(set)}
    ></tgs-map-editor>`;
  }
  return inForm(context, field, value, set, helper);
}
