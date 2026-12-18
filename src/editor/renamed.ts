import { html, nothing, type TemplateResult } from "lit";
import { isNode, normalize } from "../schema/check";
import { deprecations } from "../schema/deprecated";

type Config = Record<string, unknown>;

/** The renamed options in parts, each of which states its type. */
export function renamedIn(parts: unknown[]): string[] {
  return deprecations(() => {
    for (const part of parts) if (isNode(part) && typeof part.type === "string") normalize(part);
  });
}

/** The renamed options in a card that is one component used directly. */
export const renamedInCard = (type: string, config: Config): string[] =>
  renamedIn([{ ...config, type }]);

/** What the card editor says about renamed options: they still work, until the next major version. */
export function renamedNotice(messages: string[]): TemplateResult | typeof nothing {
  if (!messages.length) return nothing;
  return html`<div
    role="status"
    style="margin-bottom: 12px; padding: 8px 12px; border-radius: 8px;
      border-inline-start: 4px solid var(--warning-color);
      background: rgb(from var(--warning-color) r g b / 12%)"
  >
    Renamed options still work until the next major version:
    <ul style="margin: 4px 0 0; padding-inline-start: 18px">
      ${messages.map((message) => html`<li>${message}</li>`)}
    </ul>
  </div>`;
}
