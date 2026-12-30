import { define } from "../define";
import { css, nothing } from "lit";
import type { DividerConfig } from "../schema/components";
import { Part, shared } from "./base";

/**
 * A divider among sub-buttons: the line a stack draws between parts (./stack), standing up between
 * two of them. Beside `sub_rows`, it is as tall as all the rows.
 */
export class TangramDivider extends Part<DividerConfig> {
  static override styles = [
    shared,
    css`
      :host {
        display: block;
        flex: none;
        align-self: center;
        width: 0;
        height: var(--tangram-sub-divider-height, 24px);
        margin-inline: var(--tangram-sub-divider-spacing, 0px);
        border-inline-end: var(--tangram-divider-width, 1px) solid
          var(--tangram-divider-color, var(--divider-color));
        pointer-events: none;
      }
      /* With nothing shown on one side of it, a line divides nothing. */
      :host([idle]) {
        display: none;
      }
    `,
  ];

  override render() {
    return nothing;
  }
}
define("tgs-divider", TangramDivider);

/**
 * Marks the dividers (elements with `divider`) that divide nothing `idle`: each is drawn only
 * between two shown parts, and never twice in a row. Spacers are no part on either side.
 */
export function placeDividers(parts: Iterable<HTMLElement>): void {
  let before = false;
  let waiting: HTMLElement | undefined;
  for (const part of parts) {
    if (part.hasAttribute("divider")) {
      part.toggleAttribute("idle", true);
      if (!part.hidden && before && !waiting) waiting = part;
      continue;
    }
    // The element of what was a divider, drawing something else now.
    part.toggleAttribute("idle", false);
    if (part.hidden || part.hasAttribute("spacer")) continue;
    waiting?.toggleAttribute("idle", false);
    waiting = undefined;
    before = true;
  }
}

/** The same for a row of sub-buttons, which hide themselves once they have drawn. */
export function placeSubDividers(root: ParentNode): void {
  for (const line of root.querySelectorAll(".subs")) {
    const parts = [...line.children] as (HTMLElement & { updateComplete?: Promise<unknown> })[];
    if (!parts.some((part) => part.hasAttribute("divider"))) continue;
    void Promise.all(parts.map((part) => part.updateComplete)).then(() => placeDividers(parts));
  }
}
