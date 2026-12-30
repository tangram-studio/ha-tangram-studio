import { describe, expect, it } from "vitest";
import type { Tangrams } from "../tangram/resolve";
import {
  breaks,
  cardsWith,
  firstUse,
  instancesOf,
  rootsOf,
  usagesOf,
  viewThemeOf,
  type Root,
  extendersOf,
} from "./usage";
import { complete, withChanged } from "../tangram/extend";
import { toUse } from "./levels";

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

describe("firstUse: the values a preview starts from", () => {
  it("takes the first use on a dashboard, also inside a section", () => {
    const inSection: Root[] = [
      {
        where: "System",
        url: "/trial/system",
        config: {
          type: "custom:tangram",
          tangram: "room",
          slots: {
            cards: [{ type: "tangram", tangram: "lamp", params: { light: "light.c" } }],
          },
        },
      },
    ];
    expect(firstUse("lamp", inSection, tangrams)).toEqual({
      params: { light: "light.c" },
      slots: {},
    });
    expect(firstUse("lamp", roots, tangrams)?.params).toEqual({ light: "light.a" });
  });

  it("leaves out values that come from another tangram's parameters", () => {
    expect(firstUse("lamp", [], tangrams)).toEqual({ params: {}, slots: {} });
    expect(firstUse("lamp", undefined, tangrams)).toBeUndefined();
  });

  it("takes neither a loop's values nor slots passed on, and a plain use before one with those", () => {
    const made = (tangram: string, render: unknown) => ({
      file: "",
      definition: { tangram, level: "card", render },
    });
    const looped = made("group", {
      type: "group",
      cards: [
        {
          $each: "devices",
          as: "device",
          render: {
            type: "tangram",
            tangram: "plug",
            params: { entity: { $item: "device.entity" }, name: "Plug" },
            slots: { extra: [{ $slot: "extra" }] },
          },
        },
      ],
    });
    const plug = made("plug", { type: "button" });
    expect(firstUse("plug", [], { plug, looped })).toEqual({ params: { name: "Plug" }, slots: {} });
    const slots = { extra: [{ icon: "mdi:star" }] };
    const plain = made("plain", {
      type: "tangram",
      tangram: "plug",
      params: { entity: "switch.a" },
      slots,
    });
    expect(firstUse("plug", [], { plug, looped, plain })).toEqual({
      params: { entity: "switch.a" },
      slots,
    });
    expect(firstUse("plain", [], { plug, plain })).toBeUndefined();
  });

  it("takes what a loop or a parameter gives it on a dashboard, before a use in a tangram alone", () => {
    const plug = {
      file: "",
      definition: {
        tangram: "plug",
        level: "card",
        params: { entity: { type: "entity", required: true }, name: { type: "string" } },
        render: { type: "button", entity: { $param: "entity" } },
      },
    };
    const group = {
      file: "",
      definition: {
        tangram: "group",
        level: "card",
        params: { devices: { type: "list", of: { on: { type: "entity", required: true } } } },
        render: {
          type: "group",
          cards: [
            {
              $each: "devices",
              as: "device",
              render: {
                type: "tangram",
                tangram: "plug",
                params: { entity: { $item: "device.on" }, name: "Plug" },
              },
            },
          ],
        },
      },
    };
    const used: Root[] = [
      {
        where: "Home",
        url: "/home",
        config: {
          type: "custom:tangram-card",
          tangram: "group",
          params: { devices: [{ on: "switch.a" }, { on: "switch.b" }] },
          visibility: [],
        },
      },
    ];
    expect(firstUse("plug", used, { plug, group } as unknown as Tangrams)).toEqual({
      params: { entity: "switch.a", name: "Plug" },
      slots: {},
    });
  });
});

describe("a tangram that extends another", () => {
  const render = { type: "button", entity: "light.a" };
  const made = complete({
    lamp: { file: "", definition: { tangram: "lamp", level: "card", render } },
    reading: {
      file: "",
      definition: { tangram: "reading", extends: "lamp", render: { icon: "mdi:book" } },
    },
  });

  it("is a use of it, and is said to extend it", () => {
    expect(usagesOf("lamp", [], made).map(({ where }) => where)).toEqual(["Tangram reading"]);
    expect(extendersOf("lamp", made)).toEqual(["reading"]);
    expect(extendersOf("reading", made)).toEqual([]);
  });

  it("changes the cards of what holds or extends it, each counted once", () => {
    const all = complete({ ...made, room: tangrams.room! });
    const cards = (...names: string[]) =>
      names.map((tangram) => ({
        where: "Home",
        url: "/home",
        config: { type: "custom:tangram-card", tangram },
      }));
    const found = cards("lamp", "lamp", "reading", "room", "other");
    expect(cardsWith("lamp", found, all)).toBe(4);
    expect(cardsWith("reading", found, all)).toBe(1);
    expect(cardsWith("room", [], all)).toBe(0);
  });

  it("breaks with it when it changes", () => {
    const after = withChanged(made, "lamp", {
      file: "",
      definition: { tangram: "lamp", level: "card", render: { type: "button", nothing: 1 } },
    });
    const use = { type: "custom:tangram-card", tangram: "reading" };
    const roots = [{ where: "Home", url: "/home", config: use }];
    expect(breaks(roots, made, after, [], "lamp").map(({ where }) => where)).toEqual(["Home"]);
  });
});

describe("toUse: where a tangram is added", () => {
  it("names the dashboard editor's entry for its level", () => {
    expect(toUse("dev_server", "card")).toContain('pick "Tangram: dev_server"');
    expect(toUse("rooms", "section")).toContain('Automatic section, and pick "Tangram: rooms"');
    expect(toUse("chip", "part")).toBe("Add it to another tangram here.");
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
