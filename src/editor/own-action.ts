import { define } from "../define";
import { css, html } from "lit";
import type { Action } from "../schema/components";
import { iconButton } from "../studio/ui";
import { FormElement } from "./form-element";
import type { Field } from "./forms";
import { ownActionWords } from "./own-action-model";
import { lineControl, type Usual } from "./rows";

/** An action of this library's in words, with a way to pick another in its place. */
class OwnAction extends FormElement {
  static override properties = {
    ...FormElement.properties,
    field: { attribute: false },
    name: { attribute: false },
    usual: { attribute: false },
    changing: { state: true },
  };
  declare field: Field;
  declare name: string;
  declare usual: Usual | undefined;
  /** Another is being picked in its place. */
  declare changing: boolean;

  static override styles = [
    ...FormElement.styles,
    css`
      .own {
        display: flex;
        align-items: center;
        gap: 4px;
        min-height: 36px;
      }
      .own > span {
        flex: 1;
        min-width: 0;
        overflow-wrap: anywhere;
      }
    `,
  ];

  constructor() {
    super();
    this.changing = false;
  }

  protected override reset(): void {
    this.changing = false;
  }

  override render() {
    const { name, value } = this;
    if (this.changing)
      return lineControl(
        this.hass,
        this.field,
        name,
        undefined,
        (next) => {
          this.changing = false;
          this.emit(next);
        },
        { words: "Pick another" },
      );
    return html`<div class="own">
      <span>${ownActionWords(value as Action)}</span>
      ${iconButton(
        "mdi:pencil-outline",
        `Change ${name.toLowerCase()}`,
        () => (this.changing = true),
      )}
    </div>`;
  }
}
define("tgs-own-action", OwnAction);
