import { css, html, type TemplateResult } from "lit";
import { diffLines } from "./yaml-text";

const SAID = { same: "", added: "Added: ", removed: "Removed: " };
const MARK = { same: "", added: "+", removed: "-" };

const lines = (count: number, what: string): string =>
  `${count} line${count === 1 ? "" : "s"} ${what}`;

/** What changes between two texts: how much, then a row for each line, long ones on more rows. */
export function diffView(before: string, after: string): TemplateResult {
  const all = diffLines(before, after);
  const count = (kind: string) => all.filter((one) => one !== "gap" && one.kind === kind).length;
  return html`<p class="dim">${lines(count("added"), "added")}, ${count("removed")} removed</p>
    <div class="diff" dir="ltr" tabindex="0" role="group" aria-label="What changes">
      ${all.map((line) =>
        line === "gap"
          ? html`<div class="gap" aria-hidden="true">⋯</div>`
          : html`<div class="line ${line.kind}">
              <span aria-hidden="true">${MARK[line.kind]}</span
              ><code><span class="spoken">${SAID[line.kind]}</span>${line.text}</code>
            </div>`,
      )}
    </div>`;
}

export const diffStyles = css`
  .diff {
    max-height: 60vh;
    overflow: auto;
    margin: 8px 0;
    padding-block: 4px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    font-size: 12px;
    line-height: 1.6;
  }
  .diff > .line {
    display: grid;
    grid-template-columns: 24px minmax(0, 1fr);
    min-height: 20px;
  }
  .diff > .line > span {
    text-align: center;
    user-select: none;
  }
  .diff code {
    position: relative;
    padding-inline-end: 8px;
    font-family: var(--ha-font-family-code, monospace);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .diff > .gap {
    padding-inline: 8px;
    color: var(--secondary-text-color);
  }
  .diff > .same {
    color: var(--secondary-text-color);
  }
  .diff > .added {
    background: color-mix(in srgb, var(--success-color, #43a047) 25%, transparent);
  }
  .diff > .removed {
    background: color-mix(in srgb, var(--error-color) 22%, transparent);
  }
`;
