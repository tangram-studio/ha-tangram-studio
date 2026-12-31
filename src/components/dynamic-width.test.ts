import type { ReactiveControllerHost } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hass } from "../ha/types";
import { Dynamics, expectWidth } from "./dynamic";

let tell: ((entries: unknown[]) => void) | undefined;

/** A card on the page, as wide as `width`; `reads` counts how often it was asked. */
class Card {
  reads = 0;
  draws = 0;
  /** How often it was asked for its root: first for the card it is in, then for what it fills. */
  asked = 0;
  isConnected = true;
  width: number;
  constructor(width: number) {
    this.width = width;
  }
  addController(): void {}
  requestUpdate(): void {
    this.draws++;
  }
  getRootNode(): unknown {
    return {};
  }
  getBoundingClientRect() {
    this.reads++;
    return { width: this.width };
  }
}

const hass = { states: {} } as unknown as Hass;
const narrow = { condition: "width", below: 275 };
const setup = (width: number) => {
  const card = new Card(width);
  return { card, dynamics: new Dynamics(card as unknown as ReactiveControllerHost) };
};

describe("a width condition", () => {
  beforeEach(() => {
    tell = undefined;
    vi.stubGlobal("HTMLElement", Card);
    vi.stubGlobal("ShadowRoot", class {});
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: (entries: unknown[]) => void) {
          tell = callback;
        }
        observe(): void {}
        disconnect(): void {}
      },
    );
  });
  afterEach(() => void vi.unstubAllGlobals());

  // Reading it there lays the page out once for each card, which held up a view of a hundred.
  it("that sets options does not read the width while drawing", () => {
    const { card, dynamics } = setup(200);
    const raw = { type: "button", when: [{ if: [narrow], set: { name: "Narrow" } }] };
    expect(dynamics.compute(hass, raw).config.name).toBeUndefined();
    expect(card.reads).toBe(0);
    tell!([{ contentRect: { width: 200 } }]);
    expect(card.draws).toBe(1);
    expect(dynamics.compute(hass, raw).config.name).toBe("Narrow");
  });

  it("draws again only when an answer changes", () => {
    const { card, dynamics } = setup(400);
    dynamics.compute(hass, { type: "button", when: [{ if: [narrow], set: { name: "Narrow" } }] });
    tell!([{ contentRect: { width: 400 } }]);
    tell!([{ contentRect: { width: 300 } }]);
    expect(card.draws).toBe(0);
  });

  it("goes by the width told for the card it fills, so it is drawn once", () => {
    const outer = {} as Element;
    const { card, dynamics } = setup(200);
    class Root {
      host = outer;
    }
    vi.stubGlobal("ShadowRoot", Root);
    card.getRootNode = () => (card.asked++ ? new Root() : {});
    expectWidth(outer, 200);
    const raw = { type: "button", when: [{ if: [narrow], set: { name: "Narrow" } }] };
    expect(dynamics.compute(hass, raw).config.name).toBe("Narrow");
    tell!([{ contentRect: { width: 200 } }]);
    expect([card.reads, card.draws]).toEqual([0, 0]);
    // The observer still has the last word.
    tell!([{ contentRect: { width: 400 } }]);
    expect(card.draws).toBe(1);
  });

  // A hidden card has no size, so nothing would ever say that it fits.
  it("that decides whether the part is there reads it at once", () => {
    for (const raw of [
      { type: "button", visibility: [narrow] },
      { type: "button", hidden: true, when: [{ if: [narrow], set: { hidden: false } }] },
    ]) {
      const { card, dynamics } = setup(200);
      expect(dynamics.compute(hass, raw).hidden).toBe(false);
      expect(card.reads).toBe(1);
    }
  });
});
