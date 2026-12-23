import { expect, it } from "vitest";
import type { Hass } from "../types";
import { provideStates } from "./states-context";

type Callback = (value: unknown, unsubscribe?: () => void) => void;
const ask = (host: EventTarget, callback: Callback) =>
  host.dispatchEvent(
    Object.assign(new Event("context-request"), { context: "states", subscribe: true, callback }),
  );

it("keeps a consumer that lets go of its old subscription when it is given another", () => {
  // As @lit/context's ContextConsumer does.
  const seen: unknown[] = [];
  let held: (() => void) | undefined;
  const consumer: Callback = (value, unsubscribe) => {
    if (held && held !== unsubscribe) held();
    held = unsubscribe;
    seen.push(value);
  };
  let states = { a: 1 } as unknown as Hass["states"];
  const host = new EventTarget() as HTMLElement;
  const provider = provideStates(host, () => states);
  ask(host, consumer);
  for (let n = 2; n < 5; n++) {
    states = { a: n } as unknown as Hass["states"];
    provider.update();
  }
  expect(seen).toEqual([{ a: 1 }, { a: 2 }, { a: 3 }, { a: 4 }]);
  held?.();
  provider.update();
  expect(seen).toHaveLength(4);
});
