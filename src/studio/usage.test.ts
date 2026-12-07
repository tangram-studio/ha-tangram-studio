import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import { instancesOf, rootsOf, viewThemeOf, type Root } from "./usage";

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
    config: {
      type: "custom:tangram-section",
      cards: [
        { type: "custom:tangram-card", tangram: "lamp", params: { light: "light.a" } },
        { type: "custom:tangram-card", tangram: "lamp", params: { light: "light.b", name: "B" } },
      ],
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
