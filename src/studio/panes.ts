import { css } from "lit";

/**
 * The two panes of the Studio's pages: what is looked at on the left, what there is to choose or
 * change on the right, each under a heading that stays.
 */
export const panes = css`
  /* The Studio's two columns: what is made on the left, what is changed on the right. */
  :host {
    display: grid;
    grid-template-columns: minmax(0, min(470px, 45%)) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    height: 100%;
  }
  .stage,
  aside {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }
  .stage {
    border-inline-end: 1px solid var(--divider-color);
  }
  aside {
    background: var(--card-background-color);
    container-type: inline-size;
  }
  .stage > .top,
  aside > :not(.scroll) {
    margin-inline: 24px;
  }
  /* On a wide screen a value stays near its label; what scrolls does so at the page's edge. */
  aside > :not(.scroll),
  aside > .scroll > * {
    max-width: 1100px;
  }
  /* What is under the heading and the tabs scrolls by itself, so both stay in sight. */
  .scroll {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: auto;
    overscroll-behavior: contain;
    padding: 12px 24px 32px;
  }
  .scroll[hidden] {
    display: none;
  }
  .scroll > p:first-child {
    margin-top: 0;
  }
  /* The heading of the settings: what is open and what to do with it, as high whichever
     buttons it has. */
  .top {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: none;
    height: 56px;
    margin-top: 8px;
  }
  .top h2,
  .top .dim {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .top .dim {
    font-size: 12px;
  }
  .notes > ha-alert {
    margin: 0 0 12px;
  }
  /* On a phone, the preview stays in sight over what is changed. */
  @media (max-width: 900px) {
    :host {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(0, 2fr) minmax(0, 3fr);
    }
    .stage {
      border-inline-end: none;
      border-bottom: 1px solid var(--divider-color);
    }
    .stage > .top,
    aside > :not(.scroll) {
      margin-inline: 16px;
    }
    .scroll {
      padding-inline: 16px;
    }
  }
  .previews {
    display: flex;
    flex-direction: column;
    gap: 12px;
    background: var(--primary-background-color);
    color: var(--primary-text-color);
  }
  .previews.picture tgs-studio-preview {
    padding: 12px;
    border-radius: 12px;
    background: linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b);
  }
  .previews figure {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 0;
  }
  .previews figcaption {
    font-size: 12px;
  }
`;
