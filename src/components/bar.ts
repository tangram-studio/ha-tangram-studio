import { css } from "lit";

/** What a nav bar and a `badges` card's `bar` draw behind their badges, and the current one's mark. */
export const barStyles = css`
  /* Narrower than its badges, it scrolls sideways instead of widening what holds it. */
  .bar {
    display: flex;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
    margin: 0;
    padding: 8px;
    overflow-x: auto;
    scrollbar-width: thin;
    border-radius: calc(var(--tangram-badge-radius, var(--ha-badge-border-radius, 18px)) + 8px);
    background: var(--tangram-nav-bar-background, var(--card-background-color, #fff));
    box-shadow: var(--tangram-nav-bar-shadow, 0 2px 12px rgb(0 0 0 / 20%));
    backdrop-filter: var(--tangram-backdrop-filter, none);
  }
  .place {
    flex: none;
    display: flex;
    max-width: 100%;
  }
  .bar > .place {
    max-width: none;
  }
  /* A hidden badge leaves no gap. */
  .place:has(> tgs-badge[hidden]) {
    display: none;
  }
  .place[aria-current] tgs-badge {
    --tangram-badge-background: color-mix(
      in srgb,
      var(--primary-color) 20%,
      var(--card-background-color, #fff)
    );
    --tangram-badge-border-color: var(--primary-color);
  }
`;
