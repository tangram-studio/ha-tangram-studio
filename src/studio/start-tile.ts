import { css, html, nothing } from "lit";
import type { Hass } from "../ha/types";
import type { Node } from "../schema/check";
import type { Snapshot } from "../tangram/registry-client";
import "./preview";

export const startStyles = css`
  .grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
  }
  .kind {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    padding: 12px;
    gap: 8px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--card-background-color);
  }
  .kind:hover {
    border-color: var(--primary-color);
  }
  .kind:focus-visible {
    outline: 2px solid var(--primary-color);
    outline-offset: -2px;
  }
  .kind strong {
    font-weight: 500;
  }
  /* The start at a tile's width, made smaller to fit when it is taller, and centred. */
  .stage {
    position: relative;
    height: 120px;
    overflow: hidden;
    border-radius: 8px;
    background: var(--primary-background-color);
    pointer-events: none;
    color: var(--primary-text-color);
  }
  .fit {
    position: absolute;
    top: 50%;
    left: 50%;
    width: calc(100% - 24px);
    transform: translate(-50%, -50%) scale(var(--fit, 1));
  }
  @media (max-width: 600px) {
    .grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .kind {
      padding: 8px;
    }
    .kind .stage {
      height: 88px;
    }
  }
`;

/** Something to start a tangram from, drawn as it looks; its styles are `startStyles`. */
export function startTile(
  hass: Hass,
  label: string,
  about: string | typeof nothing,
  shown: { tangrams: Snapshot["tangrams"]; instance: Node; mocks: unknown },
  open: () => void,
) {
  return html`<button class="kind" @click=${open}>
    <div class="stage" inert>
      <div class="fit">
        <tgs-studio-preview
          quiet
          demo
          .hass=${hass}
          .tangrams=${shown.tangrams}
          .instance=${shown.instance}
          .mocks=${shown.mocks}
        ></tgs-studio-preview>
      </div>
    </div>
    <strong>${label}</strong>
    ${about === nothing ? nothing : html`<span class="dim">${about}</span>`}
  </button>`;
}
