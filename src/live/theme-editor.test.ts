import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import type { HassEntity } from "../ha/types";
import { GALLERY_STATES } from "../studio/theme-gallery";
import { formatters, namedIconPath, stateIconPath, type Snapshot } from "./model";
import snapshot from "./snapshot.json";

const ha = snapshot as unknown as Snapshot;

// The site has only the icons that dev/live-snapshot.mjs kept: one it did not is an empty space.
it("has every icon of the theme editor's preview", () => {
  const without = Object.entries(GALLERY_STATES)
    .filter(
      ([entity_id, state]) =>
        !stateIconPath(ha, { attributes: {}, ...(state as object), entity_id } as HassEntity),
    )
    .map(([id]) => id);
  expect(without).toEqual([]);
  const { formatState } = formatters(ha);
  const shown = (entity_id: keyof typeof GALLERY_STATES & string) =>
    formatState({
      attributes: {},
      ...(GALLERY_STATES[entity_id] as object),
      entity_id,
    } as HassEntity);
  expect(shown("sensor.preview_temperature")).toBe("21.5\u00a0°C");
});

it("has every icon of the theme editor's own controls", () => {
  const files = ["piece-picker", "settings-list", "theme-gallery", "theme-pane", "ui"];
  const named = files.flatMap(
    (file) => readFileSync(`src/studio/${file}.ts`, "utf8").match(/\bmdi:[a-z0-9-]{2,}/g) ?? [],
  );
  // The blank one is an empty space on purpose.
  expect(named.filter((icon) => icon !== "mdi:blank" && !namedIconPath(ha, icon))).toEqual([]);
});
