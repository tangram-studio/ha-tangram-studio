import { describe, expect, it, vi } from "vitest";
import type { Hass } from "../ha/types";
import { mockedHass } from "../studio/mock";
import { graphHass } from "./graph";

const DAY = 24 * 3600 * 1000;
const real = {
  entity_id: "sensor.real",
  state: "3",
  attributes: {},
  last_changed: "",
  last_updated: "",
};

/** What the graph is told of an entity, and whether Home Assistant was asked. */
async function historyOf(id: string, state: string) {
  const subscribeMessage = vi.fn(() => Promise.resolve(() => undefined));
  const hass = { states: { "sensor.real": real }, connection: { subscribeMessage } };
  const shown = graphHass(mockedHass(hass as unknown as Hass, { [id]: { state } }, () => {}));
  const told: { states: Record<string, { s: string; lu: number }[]> }[] = [];
  const start = new Date(Date.now() - DAY).toISOString();
  await shown.connection.subscribeMessage<(typeof told)[0]>((one) => told.push(one), {
    type: "history/stream",
    entity_ids: [id],
    start_time: start,
  });
  return { line: told[0]?.states[id], asked: subscribeMessage.mock.calls.length, start };
}

describe("the history of an entity made up in the Studio", () => {
  it("is made up too, round its value, within the hours asked for", async () => {
    const { line, asked, start } = await historyOf("sensor.made_up", "20");
    expect(asked).toBe(0);
    expect(line!.length).toBeGreaterThan(5);
    for (const { s, lu } of line!) {
      expect(Math.abs(Number(s) - 20)).toBeLessThanOrEqual(10);
      expect(lu * 1000).toBeGreaterThan(Date.parse(start));
      expect(lu * 1000).toBeLessThanOrEqual(Date.now());
    }
  });
  it("is there while the entity has no number", async () => {
    const { line } = await historyOf("sensor.made_up", "unavailable");
    expect(line!.every(({ s }) => Number.isFinite(Number(s)))).toBe(true);
  });
  it("is Home Assistant's own for an entity it has", async () => {
    const { line, asked } = await historyOf("sensor.real", "20");
    expect(line).toBeUndefined();
    expect(asked).toBe(1);
  });
  it("leaves the page's own `hass` alone", () => {
    const hass = { states: {}, connection: {} } as unknown as Hass;
    expect(graphHass(hass)).toBe(hass);
  });
});
