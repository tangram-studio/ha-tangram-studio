import { html } from "lit";

/** Words for screen readers alone, where no stylesheet of ours reaches. */
const HIDDEN =
  "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";

/** A name for Home Assistant's switch: it takes one from what is inside it, not from an attribute. */
export const switchName = (name: string) => html`<span style=${HIDDEN}>${name}</span>`;

const told = new WeakMap<Element | DocumentFragment, HTMLElement>();

/** Says it to screen readers. In `root`, not on the page: under a dialog, the page is not read. */
export function say(root: Element | DocumentFragment, words: string): void {
  let line = told.get(root);
  if (!line?.isConnected) {
    line = document.createElement("div");
    line.style.cssText = HIDDEN;
    line.setAttribute("role", "status");
    root.append(line);
    told.set(root, line);
  }
  // Heard only as a change, which the same words twice are not.
  line.textContent = "";
  window.setTimeout(() => (line.textContent = words), 50);
}
