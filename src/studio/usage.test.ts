import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { breaks, instancesOf, rootsOf, usagesOf, viewThemeOf, type Root } from "./usage";

const tangrams = {
  lamp: {
    file: "lamp.yaml",
    definition: { tangram: "lamp", level: "card", render: { type: "button" } },
  },
  room: {
    file: "room.yaml",
    definition: {
      tangram: "room",
      level: "section",
      render: {
        type: "section",
        cards: [{ type: "tangram", tangram: "lamp", params: { light: { $param: "l" } } }],
      },
    },
  },
} as unknown as Tangrams;

const roots: Root[] = [
  {
    where: "Home",
    url: "/home",
    config: { type: "custom:tangram-card", tangram: "lamp", params: { light: "light.a" } },
  },
  {
    where: "Home",
    url: "/home",
    config: {
      type: "custom:tangram-card",
      tangram: "lamp",
      params: { light: "light.b", name: "B" },
    },
  },
];

describe("instancesOf", () => {
  it("finds each instance, on dashboards and in tangrams, with its values", () => {
    expect(instancesOf("lamp", roots, tangrams)).toEqual([
      { where: "Home", url: "/home", params: { light: "light.a" }, slots: {} },
      { where: "Home", url: "/home", params: { light: "light.b", name: "B" }, slots: {} },
      {
        where: "Tangram room",
        url: "/tangram-studio/room",
        params: { light: { $param: "l" } },
        slots: {},
      },
    ]);
  });
});

describe("viewThemeOf", () => {
  const dashboards = (themes: (string | undefined)[]) => [
    {
      title: "Home",
      url: "/home",
      config: {
        views: themes.map((theme, index) => ({
          path: `v${index}`,
          ...(theme && { theme }),
          cards: [{ type: "custom:tangram-card", tangram: index ? "room" : "lamp" }],
        })),
      },
    },
  ];

  it("reads a view's theme", () => {
    expect(rootsOf(dashboards(["trial"]))[0]!.theme).toBe("trial");
  });

  it("gives the views' theme when they share one, through other tangrams too", () => {
    expect(viewThemeOf("lamp", rootsOf(dashboards(["trial", "trial"])), tangrams)).toBe("trial");
    expect(viewThemeOf("room", rootsOf(dashboards(["other", "trial"])), tangrams)).toBe("trial");
  });

  it("gives none when they differ, or have none", () => {
    expect(viewThemeOf("lamp", rootsOf(dashboards(["trial", "other"])), tangrams)).toBeUndefined();
    expect(
      viewThemeOf("lamp", rootsOf(dashboards(["trial", undefined])), tangrams),
    ).toBeUndefined();
    expect(viewThemeOf("lamp", [], tangrams)).toBeUndefined();
  });
});

describe("rootsOf", () => {
  const views = (cards: unknown[]) => [
    { title: "Home", url: "/home", config: { views: [{ path: "v", cards }] } },
  ];

  it("finds tangrams inside any card of ours, as a group's or a tab's", () => {
    for (const type of ["group", "tabs", "stack", "popup", "section-card"]) {
      const card =
        type === "tabs"
          ? {
              type: "custom:tangram-tabs",
              tabs: [{ cards: [{ type: "tangram", tangram: "lamp" }] }],
            }
          : { type: `custom:tangram-${type}`, cards: [{ type: "tangram", tangram: "lamp" }] };
      const found = rootsOf(views([card]));
      expect(
        instancesOf("lamp", found, tangrams).map(({ where }) => where),
        type,
      ).toEqual(["Home › v", "Tangram room"]);
    }
  });

  it("checks a group's tangrams before a change", () => {
    const card = { type: "custom:tangram-group", cards: [{ type: "tangram", tangram: "lamp" }] };
    const without = { room: tangrams.room! } as Tangrams;
    const found = breaks(rootsOf(views([card])), tangrams, without, []);
    expect(found.map(({ where }) => where)).toContain("Home › v");
  });

  it("counts a card of ours inside another one's Home Assistant card once", () => {
    const card = {
      type: "custom:tangram-group",
      cards: [
        {
          type: "ha_card",
          card: {
            type: "vertical-stack",
            cards: [{ type: "custom:tangram-card", tangram: "lamp" }],
          },
        },
      ],
    };
    const found = rootsOf(views([card]));
    expect(instancesOf("lamp", found, tangrams)).toHaveLength(2);
    expect(usagesOf("lamp", found, tangrams)).toHaveLength(2);
  });
});
