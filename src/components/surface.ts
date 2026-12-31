import { css, html, nothing } from "lit";
import { describeActions } from "../ha/action-words";
import { doesSomething, withDefaults, type ActionHost } from "../ha/actions";
import type { Gestures } from "../ha/gestures";
import type { Hass } from "../ha/types";

// What a press beside the parts of a card is for: the card's own actions, on all of it, under them.

export const surfaceStyles = css`
  .surface {
    position: absolute;
    inset: 0;
    cursor: pointer;
    touch-action: manipulation;
  }
`;

/** The card as one button, while a press on it does something. */
export const surface = (hass: Hass, actions: ActionHost, gestures: Gestures, name: string) =>
  Object.values(withDefaults(actions)).some(
    (action) => typeof action === "object" && doesSomething(action),
  )
    ? html`<div
          class="surface"
          role="button"
          tabindex="0"
          aria-label=${name}
          aria-describedby="actions"
          @pointerdown=${gestures.down}
          @pointermove=${gestures.move}
          @pointerup=${gestures.up}
          @pointercancel=${gestures.cancel}
          @pointerleave=${gestures.cancel}
          @keydown=${gestures.key}
          @click=${gestures.click}
          @contextmenu=${(event: Event) => event.preventDefault()}
        ></div>
        <span id="actions" hidden>${describeActions(actions, hass)}</span>`
    : nothing;
