import { LitElement, css, html, nothing, type PropertyValues, type TemplateResult } from "lit";
import type { Hass } from "../ha/types";
import { isTemplate, type Node } from "../schema/check";
import { hasReference, paramOf, type Path } from "../studio/draft";
import { iconButton, linkStyles, ui } from "../studio/ui";
import { startDrag } from "./drag";
import {
  TEMPLATE_HELP,
  asYaml,
  fromTemplateText,
  labelFor,
  templateField,
  type Field,
} from "./forms";

/** Lets the Studio hand an option to a parameter. Dashboards have none. */
export interface Links {
  /** The control beside an option that chooses between its own value and a parameter. */
  link(at: Path, kind: Node, param: string | undefined): TemplateResult;
  /** In place of the field of an option that a parameter sets. */
  bound(param: string, option: string): TemplateResult;
  /** The value with sample values in place of parameters. */
  resolve(value: unknown): unknown;
}

type Change = CustomEvent<{ value: Node }>;

/** An editor of one value made of Home Assistant's form fields; `value-changed` has the new one. */
export abstract class FormElement extends LitElement {
  static override properties = {
    hass: { attribute: false },
    value: { attribute: false },
    entity: { attribute: false },
    links: { attribute: false },
    path: { attribute: false },
    asYaml: { state: true },
  };
  declare hass: Hass;
  declare value: unknown;
  /** The component's own. */
  declare entity: string | undefined;
  declare links: Links | undefined;
  /** Where the value is, for parameters. */
  declare path: Path;
  declare asYaml: boolean;

  static override styles = [
    ui,
    linkStyles,
    css`
      :host {
        display: block;
      }
      .card {
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        margin: 8px 0;
        padding: 0 8px;
      }
      .card > .body {
        padding-bottom: 8px;
      }
      .head {
        display: flex;
        align-items: center;
        min-height: 44px;
        gap: 2px;
      }
      .toggle {
        flex: 1;
        min-width: 0;
        justify-content: flex-start;
        border: 0;
        padding: 4px;
        height: auto;
        min-height: 36px;
        background: none;
        text-align: start;
        white-space: normal;
        overflow-wrap: anywhere;
      }
      .dot {
        flex: none;
        width: 10px;
        height: 10px;
        border-radius: 50%;
        border: 2px solid var(--secondary-text-color);
      }
      .dot.yes {
        border-color: var(--success-color, #43a047);
        background: var(--success-color, #43a047);
      }
      .dot.unknown {
        border-style: dotted;
      }
      .wide {
        width: 100%;
        margin: 4px 0;
      }
      ha-form {
        display: block;
      }
      .drag {
        display: flex;
        flex: none;
        padding: 6px 2px;
        cursor: grab;
        touch-action: none;
        color: var(--secondary-text-color);
      }
      .drag ha-icon {
        --mdc-icon-size: 18px;
      }
    `,
  ];

  constructor() {
    super();
    this.path = [];
    this.asYaml = false;
  }

  protected override willUpdate(changed: PropertyValues): void {
    const before: unknown = changed.get("path");
    // Reused for another part.
    if (before !== undefined && JSON.stringify(before) !== JSON.stringify(this.path)) {
      this.asYaml = false;
      this.reset();
    }
  }
  /** Folds everything up. */
  protected abstract reset(): void;

  protected emit(value: unknown): void {
    this.dispatchEvent(new CustomEvent("value-changed", { detail: { value } }));
  }

  /** One field; what it cannot show is edited as YAML. */
  protected form(field: Field, value: unknown, set: (value: unknown) => void, helper?: string) {
    if (isTemplate(value)) {
      return html`<ha-form
        .hass=${this.hass}
        .data=${{ [field.name]: value.template }}
        .schema=${this.schema(templateField(field))}
        .computeLabel=${label}
        .computeHelper=${() => TEMPLATE_HELP}
        @value-changed=${(event: Change) => {
          event.stopPropagation();
          const next: unknown = event.detail.value[field.name];
          if (next !== value.template) set(fromTemplateText(next));
        }}
      ></ha-form>`;
    }
    const special = asYaml(field, value) || hasReference(value);
    return html`<ha-form
      .hass=${this.hass}
      .data=${{ [field.name]: value }}
      .schema=${this.schema(special ? { ...field, selector: { object: {} } } : field)}
      .computeLabel=${label}
      .computeHelper=${() => helper}
      @value-changed=${(event: Change) => {
        event.stopPropagation();
        const next = event.detail.value[field.name];
        if (JSON.stringify(next) !== JSON.stringify(value)) set(next);
      }}
    ></ha-form>`;
  }

  /** A field that a parameter can set instead. */
  protected linked(
    at: Path,
    kind: Node | undefined,
    field: Field,
    value: unknown,
    set: (value: unknown) => void,
    helper?: string,
    raw = value,
  ) {
    const param = this.links ? paramOf(raw) : undefined;
    return html`<div class="option">
      ${
        param === undefined
          ? this.form(field, value, set, helper)
          : this.links!.bound(param, label(field))
      }
      ${
        this.links && (kind || param !== undefined)
          ? this.links.link([...this.path, ...at], kind ?? { type: "string" }, param)
          : nothing
      }
    </div>`;
  }

  protected yaml(value: unknown, set: (value: unknown) => void) {
    return this.form({ name: "yaml", title: "YAML", selector: { object: {} } }, value, set);
  }

  /**
   * The handle an item of a list is dragged by. The arrows beside it do the same from the keyboard,
   * so the handle is left out of the tab order and of what screen readers read.
   */
  protected dragHandle() {
    return html`<span
      class="drag"
      aria-hidden="true"
      title="Drag to move"
      @pointerdown=${startDrag}
    >
      <ha-icon icon="mdi:drag"></ha-icon>
    </span>`;
  }

  protected arrows(index: number, length: number, move: (by: number) => void, remove: () => void) {
    const go = (by: number) => {
      const item = this.focusedItem();
      move(by);
      void this.follow(item, by, index + by, length);
    };
    return html`${iconButton("mdi:arrow-up", "Move up", () => go(-1), index === 0)}
    ${iconButton("mdi:arrow-down", "Move down", () => go(1), index === length - 1)}
    ${iconButton("mdi:delete-outline", "Remove", remove)}`;
  }

  /** The list item that has the pressed arrow. */
  private focusedItem(): Element | undefined {
    return (this.renderRoot as ShadowRoot).activeElement?.closest(".card") ?? undefined;
  }

  /**
   * After a move the items are drawn again in place, so the focus would be left on the item that
   * took the moved one's place: it goes along, and where it went is said to screen readers.
   */
  private async follow(
    item: Element | undefined,
    by: number,
    index: number,
    length: number,
  ): Promise<void> {
    if (!item) return;
    // The new list comes back from whoever holds it, some renders later.
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const to = by < 0 ? item.previousElementSibling : item.nextElementSibling;
    // At an end the same arrow takes no press any more: the other one does.
    const up = by < 0 ? index > 0 : index === length - 1;
    to?.querySelector<HTMLElement>(
      `:scope > .head ha-icon-button[title="Move ${up ? "up" : "down"}"]`,
    )?.focus();
    this.say(`Moved to ${index + 1} of ${length}`);
  }

  private told: HTMLElement | undefined;
  /** Says it to screen readers. In here, not on the page: under a dialog, the page is not read. */
  private say(words: string): void {
    if (!this.told) {
      this.told = document.createElement("div");
      this.told.className = "spoken";
      this.told.setAttribute("role", "status");
      this.renderRoot.append(this.told);
    }
    const { told } = this;
    // Heard only as a change, which the same words twice are not.
    told.textContent = "";
    window.setTimeout(() => (told.textContent = words), 50);
  }

  protected yamlSwitch() {
    return iconButton(
      this.asYaml ? "mdi:form-select" : "mdi:code-braces",
      this.asYaml ? "Edit as a form" : "Edit as YAML",
      () => (this.asYaml = !this.asYaml),
    );
  }

  private readonly schemas = new Map<string, Field[]>();
  /** The same list each time, so the form does not start over. */
  private schema(field: Field): Field[] {
    const key = JSON.stringify(field);
    let schema = this.schemas.get(key);
    if (!schema) this.schemas.set(key, (schema = [field]));
    return schema;
  }
}

export const label = (field: Field): string => field.title ?? labelFor(field.name);
