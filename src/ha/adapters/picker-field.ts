// Adapter: the box of Home Assistant's pickers and selects (`ha-picker-field`), made as high as a
// row of the Studio's options. It is 56px high with its label inside, and has no variable for either;
// a row has its label beside it. A style sheet is added inside the box, to that one box only, so
// Home Assistant's own pages keep theirs.
import { noChange, type ElementPart } from "lit";
import { AsyncDirective } from "lit/async-directive.js";
import { directive } from "lit/directive.js";
import { defined } from "./status";

export const NAME = "Fields in one line";
const FIELD = "ha-picker-field";

const LOW = `
  .field {
    height: 36px;
    gap: 0;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: none;
    padding-inline-end: 4px;
  }
  .field:hover { border-color: var(--secondary-text-color); }
  .field:focus-within { outline: 2px solid var(--primary-color); outline-offset: -1px; }
  .field::after { display: none; }
  ha-ripple { border-radius: 7px; }
  ha-combo-box-item {
    --ha-combo-box-item-min-height: 34px;
    --ha-combo-box-item-two-line-min-height: 34px;
    --ha-combo-box-item-padding-inline-start: 8px;
    --ha-combo-box-item-headline-color: var(--tgs-field-color, inherit);
    --mdc-icon-size: 20px;
  }
  [slot="overline"], [slot="supporting-text"]:not(.unknown) { display: none; }
  [slot="start"] { width: 20px; height: 20px; --mdc-icon-size: 20px; }
  .placeholder { color: var(--tgs-field-color, var(--secondary-text-color)); }
  .arrow { width: 20px; }
  .clear { --ha-icon-button-size: 28px; margin: 0 -4px; }
`;
let sheet: CSSStyleSheet | undefined;
const done = new WeakSet<Element>();

/** The first one in it, through shadow roots; the fields a picker opens under itself keep theirs. */
function fieldIn(root: ParentNode): Element | undefined {
  for (const child of root.children) {
    const found =
      child.localName === FIELD
        ? child
        : (child.shadowRoot && fieldIn(child.shadowRoot)) || fieldIn(child);
    if (found) return found;
  }
  return undefined;
}

function lower(element: Element): boolean {
  const field = element.shadowRoot && fieldIn(element.shadowRoot);
  if (!field?.shadowRoot) return false;
  if (!done.has(field)) {
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(LOW);
    }
    field.shadowRoot.adoptedStyleSheets = [...field.shadowRoot.adoptedStyleSheets, sheet];
    done.add(field);
  }
  return true;
}

/** On a picker or a select: its box is as high as a row, and its label is not repeated in it. */
class OneLine extends AsyncDirective {
  private element: Element | undefined;
  private stopped = false;

  render(): unknown {
    return noChange;
  }
  override update(part: ElementPart): unknown {
    if (this.element !== part.element) {
      this.element = part.element;
      void this.watch(part.element);
    } else if (!lower(part.element)) void this.watch(part.element);
    else void this.again(part.element);
    return noChange;
  }
  /** Another value can have another box, which is there once the picker has drawn it. */
  private async again(element: Element): Promise<void> {
    for (const wait of [0, 50, 250]) {
      await new Promise((next) => setTimeout(next, wait));
      if (this.stopped) return;
      lower(element);
    }
  }
  /** It is drawn in steps, before the page shows any of them where its parts are loaded. */
  private async watch(element: Element): Promise<void> {
    for (let turn = 0; turn < 60 && !this.stopped; turn++) {
      if (lower(element)) return;
      if (turn < 30) await Promise.resolve();
      else await new Promise((next) => setTimeout(next, 50));
    }
  }
  protected override disconnected(): void {
    this.stopped = true;
  }
  protected override reconnected(): void {
    this.stopped = false;
    if (this.element) void this.watch(this.element);
  }
}
export const oneLine = directive(OneLine);

export const adapter = {
  name: NAME,
  relies: [`${FIELD}, and ha-combo-box-item in it`],
  used: "the options of a part, in the Studio and the card editors",
  fallback: "pickers and selects are as high as in Home Assistant's own forms",
  async check(): Promise<string | undefined> {
    return (await defined(FIELD, 2000)) ? undefined : `${FIELD} not defined`;
  },
};
