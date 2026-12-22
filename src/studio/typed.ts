import { noChange, type PropertyPart } from "lit";
import { setCommittedValue } from "lit/directive-helpers.js";
import { Directive, directive, type DirectiveParameters } from "lit/directive.js";

/**
 * The value of a text field that is stored only once it is left, or stored in another form than
 * typed: as `live`, but never while someone is in the field. The page is drawn again at every change
 * of a state, and `live` would put the stored value back over what is being typed.
 */
class Typed extends Directive {
  render(value: string): unknown {
    return value;
  }
  override update(part: PropertyPart, [value]: DirectiveParameters<this>): unknown {
    const field = part.element as HTMLElement & Record<string, unknown>;
    if (field.matches(":focus-within") || field[part.name] === value) return noChange;
    // Lit compares with what it set last, which typing has replaced.
    setCommittedValue(part);
    return value;
  }
}
export const typed = directive(Typed);
