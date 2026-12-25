import { css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { Hass } from "../ha/types";
import type { Snapshot } from "../tangram/registry-client";
import type { Tangrams } from "../tangram/resolve";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import { isAddOn, readTheme, themeLayer, variablesOf } from "../tangram/themes";
import "./preview";
import { GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import { baseVariables, lookVariables, pageVariables, themesOf } from "./themes";

const drawn = new WeakMap<Tangrams, ReturnType<typeof galleryTangrams>>();
/** The gallery's parts, as tangrams beside the registry's (they may use its tangrams). */
export function galleryOf(tangrams: Tangrams): ReturnType<typeof galleryTangrams> {
  let gallery = drawn.get(tangrams);
  if (!gallery) drawn.set(tangrams, (gallery = galleryTangrams(tangrams)));
  return gallery;
}

/** What stands around a preview: the page's own colours for the mode, under the theme's. */
export const surroundings = (
  hass: Hass,
  layers: Record<string, string>,
  dark: boolean,
): Record<string, string> => ({
  ...lookVariables({ dark }, themesOf(hass), baseVariables(), pageVariables()),
  ...layers,
  background: "var(--primary-background-color)",
  color: "var(--primary-text-color)",
});

/** Small cards drawn in these themes, each over those before it. */
export function themeSample(
  hass: Hass,
  snapshot: Snapshot,
  names: readonly string[],
  dark: boolean,
  cards: number,
) {
  const look = names.findLast((name) => !isAddOn(snapshot.themes?.[name]));
  // A see-through look is for a dashboard with a picture, so it is shown on one.
  const picture =
    look !== undefined &&
    readTheme(snapshot, look).theme?.values?.["backdrop-filter"] !== undefined;
  const layers = {
    ...themeLayer({ theme: DEFAULT_LOOK }, dark),
    ...variablesOf(snapshot, names, dark),
  };
  const { tangrams, samples } = galleryOf(snapshot.tangrams);
  return html`<div
    class="sample ${picture ? "picture" : ""}"
    inert
    aria-hidden="true"
    style=${styleMap(surroundings(hass, layers, dark))}
  >
    ${samples
      .slice(0, cards)
      .map(
        (instance) =>
          html`<tgs-studio-preview
            quiet
            demo
            .hass=${hass}
            .tangrams=${tangrams}
            .instance=${instance}
            .mocks=${GALLERY_STATES}
          ></tgs-studio-preview>`,
      )}
  </div>`;
}

export const sampleStyles = css`
  /* At the foot of its tile, so that the looks' samples stand level. */
  .sample {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    border-radius: 8px;
  }
  .sample.picture {
    background: linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b) !important;
  }
`;
