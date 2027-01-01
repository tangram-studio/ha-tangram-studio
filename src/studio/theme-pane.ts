import { css, html, nothing } from "lit";
import type { Theme } from "../tangram/themes";
import type { Picked } from "./piece-picker";
import { withReferred } from "./pieces";
import type { SettingsList } from "./settings-list";

// What the Themes page and the editor on the documentation site both have around the preview and the
// settings: the button that inspects, the line on what a press does, and the heading of a piece.

export const themePaneStyles = css`
  .piece {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }
  .piece h3,
  .piece p {
    margin: 0;
  }
  .piece h3 {
    font-size: 16px;
    font-weight: 500;
    letter-spacing: normal;
    text-transform: none;
    color: inherit;
  }
  .piece h3 button {
    padding: 0;
    color: var(--primary-color);
    font: inherit;
  }
  .piece h3 button:hover {
    text-decoration: underline;
  }
  .piece h3:focus {
    outline: none;
  }
  /* As quiet as an icon of Home Assistant's own toolbar, and in its colour while it is on. */
  .inspect.on {
    color: var(--primary-color);
    border-radius: 50%;
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
  }
  /* One height, whatever it says and whether there is a button. */
  .previews > .hint {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
    margin: 0;
  }
`;

/** Begins and ends inspecting; `begun` is as the press starts, before it closes an open menu. */
export const inspectButton = (on: boolean, press: () => void, begun: () => void) =>
  html`<ha-icon-button
    class="inspect ${on ? "on" : ""}"
    .label=${on ? "Stop inspecting" : "Inspect"}
    title=${
      on
        ? "Stop inspecting (Escape)"
        : "Inspect: pick a piece of a card to see the values that shape it (Alt+I)"
    }
    @pointerdown=${begun}
    @click=${press}
    ><ha-icon icon="mdi:button-cursor"></ha-icon
  ></ha-icon-button>`;

/** What a press does now. */
export const PRESS_PICKS = "Press a piece of a card to see the values that shape it.";
export const PRESS_WORKS = "The cards work, on made-up entities.";

/** What the values are of, while a piece is picked: it, in what it stands in, and the way back. */
export const pieceHead = (
  { names, shaping }: Picked,
  count: number,
  outwards: (steps: number) => void,
  all: () => void,
  more: unknown = nothing,
) =>
  html`<div class="piece" role="group" aria-label="The piece the values are of">
    <div class="grow">
      <h3 tabindex="-1">
        ${names.map((name, index) => {
          const steps = names.length - 1 - index;
          return steps
            ? html`<button @click=${() => outwards(steps)}>${name}</button>
                <span class="dim" aria-hidden="true">›</span> `
            : name;
        })}
      </h3>
      <p class="dim" role="status">
        ${
          count
            ? `${count} ${count === 1 ? "value shapes" : "values shape"} it as it is now`
            : "No value of a theme shapes it"
        }${Object.keys(shaping.card).length ? ", some set by the card itself" : ""}
      </p>
    </div>
    ${more}
    <ha-button appearance="plain" @click=${all}>All values</ha-button>
  </div>`;

/** The settings of a piece, with those that their values refer to and those changed meanwhile. */
export const settingsOf = (
  { shaping: { theme, card } }: Picked,
  changed: ReadonlySet<string>,
  style: Record<string, string>,
): NonNullable<SettingsList["only"]> => ({
  names: withReferred(
    [...theme, ...Object.keys(card), ...changed],
    (name) => style[`--tangram-${name}`],
  ),
  card,
  of: changed,
});

/** A press that is not on the preview ends inspecting. */
export const outsidePreview = (event: Event): boolean =>
  !event.composedPath().some((one) => one instanceof Element && one.matches(".stage"));

/** An add-on of one's own, to change a look with. */
export const ownAddOn = (): Theme => ({ theme: "my_add_on", name: "My add-on", add_on: true });
