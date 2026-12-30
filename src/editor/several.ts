import { define } from "../define";
import { css, html, nothing } from "lit";
import { isNode, type Node } from "../schema/check";
import { iconButton } from "../studio/ui";
import { several } from "./filter-model";
import { FormElement } from "./form-element";
import { choicesOf, lineControl, listControl } from "./rows";

/** One value or several of a kind: each is a chip, and the picker for another one asks for it. */
class Several extends FormElement {
  static override properties = {
    ...FormElement.properties,
    name: { attribute: false },
    selector: { attribute: false },
    label: { attribute: false },
    none: { attribute: false },
    adding: { state: true },
  };
  declare name: string;
  declare selector: Record<string, unknown>;
  /** What a value is called. */
  declare label: ((value: string) => string) | undefined;
  /** Said while there is none. */
  declare none: string;
  declare adding: boolean;

  static override styles = [
    ...FormElement.styles,
    css`
      .chips {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px;
        min-height: 36px;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        max-width: 100%;
        min-height: 28px;
        padding: 0 4px 0 12px;
        border: 1px solid var(--divider-color);
        border-radius: 999px;
        font-size: 14px;
      }
      .chip:dir(rtl) {
        padding: 0 12px 0 4px;
      }
      .chip > span {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .chips ha-icon-button {
        --ha-icon-button-size: 24px;
        --mdc-icon-size: 16px;
        flex: none;
      }
    `,
  ];

  constructor() {
    super();
    this.name = "";
    this.selector = { text: {} };
    this.adding = false;
    this.none = "Pick one";
  }
  protected override reset(): void {
    this.adding = false;
  }

  override render() {
    const values = several(this.value);
    const { name, adding } = this;
    const say = this.label ?? String;
    const put = (value: unknown) => {
      this.adding = false;
      if (typeof value === "string" && value && !values.includes(value))
        this.emit([...values, value]);
    };
    const { text, select } = this.selector;
    const left = isNode(select)
      ? choicesOf(select.options).filter((one) => !values.includes(one.value))
      : undefined;
    // Words are taken once they are finished, not at each key.
    const written = (words: string) =>
      html`<input
        class="entry"
        type="text"
        aria-label=${name}
        placeholder=${words}
        @change=${(event: Event) => {
          const input = event.target as HTMLInputElement;
          const next = input.value.trim();
          input.value = "";
          put(next);
        }}
      />`;
    const picker = (words: string) => {
      if (text !== undefined) return written(words);
      if (left && !(select as Node).custom_value)
        return listControl(name, left, undefined, put, words);
      return lineControl(this.hass, { name, selector: this.selector }, name, undefined, put, {
        words,
      });
    };
    const all = left?.length === 0;
    if (!values.length) return picker(this.none);
    return html`<div class="chips">
        ${values.map(
          (value) =>
            html`<span class="chip"
              ><span title=${value}>${say(value)}</span> ${iconButton(
                "mdi:close",
                `Remove ${say(value)}`,
                () => this.emit(values.filter((one) => one !== value)),
              )}</span
            >`,
        )}
        ${adding || all ? nothing : iconButton("mdi:plus", `Or another: ${name.toLowerCase()}`, () => (this.adding = true))}
      </div>
      ${adding && !all ? picker(text === undefined ? "Or" : "Another") : nothing}`;
  }
}
define("tgs-several", Several);
