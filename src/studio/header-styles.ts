import { css } from "lit";

/** The start of a page's top row: what the page is, the way there, and where it is kept. */
export const headerStyles = css`
  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 400;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .way {
    display: flex;
    align-items: center;
    flex: 0 1 auto;
    gap: 8px;
    min-width: 0;
    font-size: 20px;
  }
  .way button {
    min-width: 0;
    padding: 4px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: 0.7;
    cursor: pointer;
  }
  .way button:hover {
    opacity: 1;
    text-decoration: underline;
  }
  .way button:focus-visible {
    outline: 2px solid currentColor;
    opacity: 1;
  }
  .origin {
    flex: none;
    font-size: 12px;
    color: var(--secondary-text-color);
  }
`;
