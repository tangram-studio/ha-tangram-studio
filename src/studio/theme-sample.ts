import { css, html } from "lit";
import { styleMap } from "lit/directives/style-map.js";
import type { Hass } from "../ha/types";
import type { Snapshot } from "../tangram/registry-client";
import type { Tangrams } from "../tangram/resolve";
import { DEFAULT_LOOK } from "../tangram/theme-order";
import {
  DARK_DEFAULTS,
  isAddOn,
  readTheme,
  themeLayer,
  themeVariables,
  variablesOf,
  type Theme,
} from "../tangram/themes";
import "./preview";
import type { MockAction, Mocks } from "./mock";
import { GALLERY, GALLERY_STATES, galleryTangrams } from "./theme-gallery";
import { baseVariables, lookVariables, pageVariables, themesOf } from "./themes";
import { toggle } from "./ui";

const drawn = new WeakMap<Tangrams, ReturnType<typeof galleryTangrams>>();
/** The gallery's parts, as tangrams beside the registry's (they may use its tangrams). */
export function galleryOf(tangrams: Tangrams): ReturnType<typeof galleryTangrams> {
  let gallery = drawn.get(tangrams);
  if (!gallery) drawn.set(tangrams, (gallery = galleryTangrams(tangrams)));
  return gallery;
}

/** Behind a see-through look: as dark or as pale as a background picture for the mode would be. */
const PICTURE = {
  light: "linear-gradient(160deg, #a8c6ee, #f3bcc4 55%, #ffe3ac)",
  dark: "linear-gradient(160deg, #1d3b72, #e0708a 55%, #ffc76b)",
};

/** What stands around a preview: the page's own colours for the mode, under the theme's. */
export const surroundings = (
  hass: Hass,
  layers: Record<string, string>,
  dark: boolean,
): Record<string, string> => ({
  ...lookVariables({ dark }, themesOf(hass), baseVariables(), pageVariables()),
  // The mode's own defaults, whatever the page's mode is.
  ...Object.fromEntries(
    Object.entries(DARK_DEFAULTS).map(([name, value]) => [name, dark ? value : "initial"]),
  ),
  ...layers,
  background: "var(--primary-background-color)",
  color: "var(--primary-text-color)",
  "--tgs-picture": PICTURE[dark ? "dark" : "light"],
});

/**
 * What a theme looks like on its own page: a look with these add-ons on top, or an add-on over a look
 * and them. What a look leaves out goes back to its default, not to the global theme's.
 */
export function themeLook(
  hass: Hass,
  snapshot: Snapshot,
  theme: Theme,
  over: string,
  addOns: readonly string[],
  dark: boolean,
): { style: Record<string, string>; picture: boolean } {
  const layers = {
    ...themeLayer({ theme: DEFAULT_LOOK }, dark),
    ...(theme.add_on ? variablesOf(snapshot, over, dark) : themeVariables(theme, dark)),
    ...variablesOf(snapshot, addOns, dark),
    ...(theme.add_on && themeVariables(theme, dark)),
  };
  const look = theme.add_on ? readTheme(snapshot, over).theme : theme;
  return {
    style: surroundings(hass, layers, dark),
    // A see-through look is for a dashboard with a picture, so it is shown on one.
    picture: look?.values?.["backdrop-filter"] !== undefined,
  };
}

/** The left pane of a page: its heading, light and dark, and what is drawn under them. */
export const previewPane = (pane: {
  /** The line under the heading. */
  said: string;
  dark: boolean;
  setDark: (dark: boolean) => void;
  /** Beside the heading, before light and dark. */
  more?: unknown;
  /** After them. */
  last?: unknown;
  look: { style: Record<string, string>; picture: boolean };
  drawn: unknown;
}) =>
  html`<div class="stage">
    <div class="top">
      <div class="grow">
        <h2>Preview</h2>
        <div class="dim" title=${pane.said}>${pane.said}</div>
      </div>
      ${pane.more}
      ${(["light", "dark"] as const).map((mode) =>
        toggle(mode === "dark" ? "Dark" : "Light", pane.dark === (mode === "dark"), () =>
          pane.setDark(mode === "dark"),
        ),
      )}
      ${pane.last}
    </div>
    <div
      class="scroll previews ${pane.look.picture ? "picture" : ""}"
      style=${styleMap(pane.look.style)}
    >
      ${pane.drawn}
    </div>
  </div>`;

/** Parts that show every theme variable, in made-up states that presses change. */
export const galleryView = (
  hass: Hass,
  snapshot: Snapshot,
  states: Mocks,
  play: (action: MockAction) => void,
  /** Around each part, where its pieces can be picked: then presses act only while it is tested. */
  picker?: { testing: boolean; around: (part: unknown, title: string, index: number) => unknown },
) =>
  galleryOf(snapshot.tangrams).instances.map((instance, index) => {
    const { title, note } = GALLERY[index]!;
    const acts = !picker || picker.testing;
    const part = html`<tgs-studio-preview
      quiet
      demo
      ?inert=${!acts}
      .hass=${hass}
      .tangrams=${galleryOf(snapshot.tangrams).tangrams}
      .instance=${instance}
      .mocks=${states}
      @mock-action=${(event: CustomEvent<MockAction>) => play(event.detail)}
    ></tgs-studio-preview>`;
    return html`<figure>
      <figcaption class="dim">${title}${note && acts ? `. ${note}` : ""}</figcaption>
      ${picker ? picker.around(part, title, index) : part}
    </figure>`;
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
    background: var(--tgs-picture) !important;
  }
`;
