import { css, html, nothing, type TemplateResult } from "lit";
import { drawBox, type Listing } from "../editor/options-panel";
import { optionRow } from "../editor/rows";
import type { MockAction } from "./mock";
import { docsLink, pressable } from "./ui";

/** Begins or ends a test, on the Studio's page and on the Themes page alike. */
export const testButton = (
  testing: boolean,
  test: (on: boolean) => void,
  words: { go: string; back: string },
): TemplateResult =>
  pressable(
    "Test",
    "mdi:flask-outline",
    testing,
    () => test(!testing),
    testing ? words.back : words.go,
  );

/** The way out of a test, at the end of the heading that is in place of the options' own. */
export const testDone = (test: (on: boolean) => void): TemplateResult =>
  html`<ha-button size="s" appearance="plain" @click=${() => test(false)}>Done</ha-button>`;

export const testStyles = css`
  /* The last press, on a line that is always there. */
  .played {
    margin: 0;
    overflow: hidden;
    line-height: 36px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
`;

/** What there is to do while a preview is tested: what its presses did, and the states to make up. */
export const testPanel = (
  lists: Listing,
  test: {
    /** What is pressed: the card, or the cards. */
    pressed: string;
    /** How far a press goes, in few words. */
    reach: string;
    /** The last presses, the last one first. */
    played: readonly MockAction[];
    /** Rows over and under the last press. */
    before?: unknown;
    after?: unknown;
    /** Forgets what presses did; none when they did nothing. */
    back: { label: string; run: (() => void) | undefined };
    states: { said: string; content: () => unknown };
  },
): TemplateResult => {
  const [last] = test.played;
  const said = last
    ? `${last.text}${last.after || !last.entity ? "" : ", which changes nothing here"}`
    : "Nothing pressed yet";
  return html`<p class="dim">
      Press the ${test.pressed} as on a dashboard.
      ${docsLink("studio/preview/#what-a-press-does", "How it works")}
    </p>
    ${drawBox(lists, {
      title: "Presses",
      own: 1,
      said: test.reach,
      open: true,
      content: () =>
        html`${test.before ?? nothing}
          ${optionRow({
            name: "Last press",
            control: html`<p
              class="played ${last ? "" : "dim"}"
              aria-live="polite"
              title=${test.played.map((action) => `${action.entity ?? ""} ${action.text}`.trim()).join("\n")}
            >
              ${last?.entity ? html`<strong>${last.entity}</strong>` : nothing} ${said}
            </p>`,
          })}
          ${test.after ?? nothing}
          <ha-button
            class="flush"
            size="s"
            appearance="plain"
            title="Forget what presses changed in this preview"
            ?disabled=${!test.back.run}
            @click=${() => test.back.run?.()}
            >${test.back.label}</ha-button
          >`,
    })}
    ${drawBox(lists, {
      title: "Entity states",
      own: 1,
      said: test.states.said,
      open: true,
      content: () =>
        html`<p class="dim">Only this preview sees what you make up here.</p>
          ${test.states.content()}`,
    })}`;
};
