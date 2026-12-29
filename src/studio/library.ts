import { isNode, type Node } from "../schema/check";
import { isStandard } from "../tangram/extend";
import type { Tangrams } from "../tangram/resolve";

// The tangrams to choose from as they are shown wherever one is picked: one's own first, then the
// library, which holds the standard ones by what they are for.

/** What the standard tangrams are for, in the order shown; a test keeps every one in it once. */
export const SHELVES: readonly { title: string; ids: readonly string[] }[] = [
  {
    title: "Home and rooms",
    ids: [
      "status_strip",
      "needs_attention",
      "active",
      "rooms",
      "room_summary",
      "room",
      "area_devices",
      "people",
      "person",
    ],
  },
  {
    title: "Lights and switches",
    ids: ["light", "color_light", "light_row", "light_rows", "switch"],
  },
  {
    title: "Climate and water",
    ids: ["climate", "heating", "humidifier", "fan", "water_heater", "valve"],
  },
  { title: "Weather and readings", ids: ["weather", "sensor", "sensor_graph", "batteries"] },
  { title: "Doors, blinds and security", ids: ["cover", "lock", "alarm", "camera"] },
  { title: "Media", ids: ["now_playing", "media", "media_artwork"] },
  {
    title: "Appliances and devices",
    ids: ["appliance", "vacuum", "lawn_mower", "device_group", "update"],
  },
  {
    title: "Controls and headings",
    ids: ["scenes", "run", "timer", "number", "select", "heading", "badges"],
  },
];

export interface Shelf<T> {
  title: string;
  of: T[];
}

/** One's own, and the library on its shelves; a shelf with nothing on it is left out. */
export function shelved<T extends { id: string }>(
  all: readonly T[],
  tangrams: Tangrams,
): { yours: T[]; library: Shelf<T>[] } {
  const standard = all.filter(({ id }) => isStandard(id, tangrams[id]?.definition));
  const placed = new Set(SHELVES.flatMap(({ ids }) => ids));
  const shelves = [
    ...SHELVES.map(({ title, ids }) => ({
      title,
      of: ids.flatMap((id) => standard.filter((one) => one.id === id)),
    })),
    { title: "Other", of: standard.filter(({ id }) => !placed.has(id)) },
  ];
  return {
    yours: all.filter((one) => !standard.includes(one)),
    library: shelves.filter(({ of }) => of.length),
  };
}

/** The variant that stands for a tangram: the one it names as its `thumbnail`, or its first. */
export function pictured({ thumbnail, variants }: { thumbnail?: unknown; variants?: unknown }): {
  variant: Node | undefined;
  /** Whether the tangram names it. */
  named: boolean;
} {
  const all = isNode(variants) ? variants : {};
  const own =
    typeof thumbnail === "string" && Object.hasOwn(all, thumbnail) ? all[thumbnail] : undefined;
  if (isNode(own)) return { variant: own, named: true };
  return { variant: Object.values(all).find(isNode), named: false };
}
