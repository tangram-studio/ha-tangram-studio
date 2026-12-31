import type { ReactiveControllerHost } from "lit";
import { describe, expect, it } from "vitest";
import type { Hass } from "../ha/types";
import { resolveInstance, type Tangrams } from "../tangram/resolve";
import { Dynamics } from "./dynamic";
import { popupOf, requestOf } from "./popup-model";

type Send = (message: unknown) => void;

function setup(states: Record<string, string> = {}) {
  const subscriptions = new Map<string, Send>();
  const stopped: string[] = [];
  const hass = {
    states: Object.fromEntries(
      Object.entries(states).map(([id, state]) => [
        id,
        { entity_id: id, state, attributes: {}, last_changed: "", last_updated: "" },
      ]),
    ),
    connection: {
      subscribeMessage: (callback: Send, { template }: { template: string }) => {
        subscriptions.set(template, callback);
        return Promise.resolve(() => void stopped.push(template));
      },
    },
  } as unknown as Hass;
  const controllers: { hostConnected?(): void; hostDisconnected?(): void }[] = [];
  const host = {
    addController: (c: object) => void controllers.push(c),
    requestUpdate: () => undefined,
  } as unknown as ReactiveControllerHost;
  const dynamics = new Dynamics(host);
  controllers.forEach((c) => c.hostConnected?.());
  return {
    hass,
    subscriptions,
    stopped,
    controllers,
    compute: (config: Record<string, unknown>) => dynamics.compute(hass, config),
    give: (template: string, result: unknown) => subscriptions.get(template)!({ result }),
    fail: (template: string, error: string) => subscriptions.get(template)!({ error }),
  };
}

const button = (extra: object) => ({ type: "button", entity: "switch.a", ...extra });
const locked = { condition: "state", entity: "switch.lock", state: "on" };

describe("cards given to a pop-up (HA-78)", () => {
  const card = {
    type: "button",
    entity: "sensor.z",
    subtitle: { template: "Since {{ states('sensor.z') }}" },
    color: { map: { on: "red" } },
  };
  const cards = [card];
  const tangrams = {
    holder: {
      file: "holder.yaml",
      definition: {
        tangram: "holder",
        slots: { cards: { accepts: "card" } },
        render: { type: "group", cards: [{ $slot: "cards" }] },
      },
    },
  } as unknown as Tangrams;

  it.each([
    ["popup", { action: "popup", tangram: "holder", slots: { cards } }],
    [
      "fire-dom-event",
      { action: "fire-dom-event", tangram_popup: { tangram: "holder", slots: { cards } } },
    ],
  ])("keep their templates and maps, and it opens: %s", (_, tap_action) => {
    const { compute, subscriptions } = setup({ "switch.a": "on" });
    const { config, problems } = compute(button({ tap_action }));
    expect(config.tap_action).toEqual(tap_action);
    expect(problems).toEqual([]);
    expect([...subscriptions.keys()]).toEqual([]);
    const given = config.tap_action as { tangram_popup?: unknown };
    const request = requestOf(given.tangram_popup ?? given)!;
    const { tangram, params, slots } = request;
    expect(popupOf(resolveInstance({ tangram, params, slots }, tangrams))).toHaveProperty("ok");
  });

  it("while a template in its inputs is still worked out by the button", () => {
    const { compute, give } = setup();
    const config = button({
      tap_action: {
        action: "popup",
        tangram: "holder",
        params: { title: { template: "{{ 1 }}" } },
      },
    });
    compute(config);
    give("{{ 1 }}", "One");
    expect(compute(config).config.tap_action).toMatchObject({ params: { title: "One" } });
  });
});

describe("when", () => {
  it("lays options over the rest while the condition holds, later entries winning", () => {
    const { compute } = setup({ "switch.lock": "on" });
    const { config } = compute(
      button({
        tap_action: { action: "toggle" },
        slider: { min: 1, step: 5 },
        when: [
          {
            if: locked,
            set: {
              tap_action: { action: "none" },
              double_tap_action: { action: "toggle" },
              slider: { step: 10 },
              color: "red",
            },
          },
          { if: [locked], set: { color: "blue" } },
        ],
      }),
    );
    expect(config).toEqual({
      type: "button",
      entity: "switch.a",
      tap_action: { action: "none" },
      double_tap_action: { action: "toggle" },
      slider: { min: 1, step: 10 },
      color: "blue",
    });
  });

  it("changes nothing while it doesn't hold", () => {
    const { compute } = setup({ "switch.lock": "off" });
    expect(compute(button({ when: [{ if: locked, set: { disabled: true } }] })).config).toEqual(
      button({}),
    );
  });

  it("hides and shows", () => {
    const { compute } = setup({ "switch.lock": "on" });
    expect(compute(button({ when: [{ if: locked, set: { hidden: true } }] })).hidden).toBe(true);
    expect(
      compute(button({ hidden: true, when: [{ if: locked, set: { hidden: false } }] })).hidden,
    ).toBe(false);
    expect(compute(button({ visibility: [locked] })).hidden).toBe(false);
    expect(compute(button({ visibility: [{ ...locked, state: "off" }] })).hidden).toBe(true);
  });

  it("says what hides it", () => {
    const { compute } = setup({ "switch.lock": "on" });
    expect(compute(button({ visibility: [{ ...locked, state: "off" }] })).hiddenBy).toBe(
      "visibility",
    );
    expect(compute(button({ hidden: true })).hiddenBy).toBe("hidden");
    expect(compute(button({})).hiddenBy).toBeUndefined();
  });
});

describe("templates", () => {
  it("leaves an option out until its template is known, then gives it the option's type", () => {
    const s = setup();
    const raw = button({
      icon: { template: "I" },
      disabled: { template: "D" },
      name: { template: "N" },
      style: { border_radius: { template: "R" } },
    });
    expect(s.compute(raw).config).toEqual(button({ style: {} }));
    s.give("I", "mdi:lamp");
    s.give("D", "on");
    s.give("N", 5);
    s.give("R", "12");
    expect(s.compute(raw).config).toEqual(
      button({ icon: "mdi:lamp", disabled: true, name: "5", style: { border_radius: 12 } }),
    );
  });

  it("works out where a part stands with its own state and conditions, not its holder's", () => {
    const s = setup({ "light.a": "on", "light.b": "off" });
    const lamp = { type: "icon", entity: "light.a", place: { template: "T" } };
    s.compute({ type: "picture", entity: "light.b", elements: [lamp] });
    expect([...s.subscriptions.keys()]).toEqual([]);
    s.compute(lamp);
    s.give("T", "bottom");
    expect(s.compute(lamp).config.place).toBe("bottom");
    const place = { at: "left", x: { map: { on: 40 }, default: 0 } };
    expect(s.compute({ ...lamp, place }).config.place).toEqual({ at: "left", x: 40 });
    const when = [{ if: { condition: "state", state: "on" }, set: { place: "top" } }];
    expect(s.compute({ ...lamp, place, when }).config.place).toBe("top");
  });

  it("says when a template fails or gives what the option cannot be, and goes on without it", () => {
    const s = setup();
    const raw = button({ icon: { template: "I" }, color: { template: "C" } });
    s.compute(raw);
    s.give("I", "not an icon");
    s.fail("C", "boom");
    const { config, problems } = s.compute(raw);
    expect(config).toEqual(button({}));
    expect(problems).toHaveLength(2);
    expect(problems.join()).toContain("not an icon");
    expect(problems.join()).toContain("boom");
    // It comes good again without a reload.
    s.give("C", "red");
    s.give("I", "mdi:lamp");
    expect(s.compute(raw)).toMatchObject({ problems: [], config: { color: "red" } });
  });

  it("fills in actions deeply, and leaves text lines to the line that draws them", () => {
    const s = setup();
    const raw = button({
      title: { template: "T" },
      tap_action: { action: "perform-action", data: { level: { template: "L" } } },
    });
    s.compute(raw);
    expect([...s.subscriptions.keys()]).toEqual(["L"]);
    s.give("L", 7);
    expect(s.compute(raw).config).toMatchObject({
      title: { template: "T" },
      tap_action: { data: { level: 7 } },
    });
  });

  it("leaves a stack's parts, and a list's rows from an attribute, to work out their own", () => {
    const s = setup();
    const render = { type: "row", bullet: { template: "{{ item }}" } };
    const rows = [{ $each: { entity: "sensor.a", attribute: "x" }, render }];
    s.compute({ type: "stack", parts: [{ type: "list", rows }] });
    s.compute({ type: "list", rows });
    expect([...s.subscriptions.keys()]).toEqual([]);
  });

  it("stays hidden until a hidden template is known", () => {
    const s = setup();
    const raw = button({ hidden: { template: "H" } });
    expect(s.compute(raw).hidden).toBe(true);
    s.give("H", false);
    expect(s.compute(raw).hidden).toBe(false);
  });

  it("subscribes to nothing off the page, and ends what it had when it leaves", async () => {
    const s = setup();
    s.compute(button({ name: { template: "N" } }));
    s.controllers.forEach((c) => c.hostDisconnected?.());
    await Promise.resolve();
    await Promise.resolve();
    expect(s.stopped).toEqual(["N"]);
    s.compute(button({ name: { template: "M" } }));
    expect([...s.subscriptions.keys()]).toEqual(["N"]);
  });
});
