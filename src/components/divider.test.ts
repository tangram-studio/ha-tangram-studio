import { expect, it, vi } from "vitest";

vi.stubGlobal("customElements", { define: () => {}, get: () => undefined });
vi.mock("./base", () => ({ Part: class {}, shared: "" }));
const { placeDividers } = await import("./divider");

/** As much of an element as `placeDividers` reads. */
const part = (...given: string[]) => {
  const attributes = new Set(given);
  return {
    hidden: false,
    hasAttribute: (name: string) => attributes.has(name),
    toggleAttribute: (name: string, on: boolean) => {
      if (on) attributes.add(name);
      else attributes.delete(name);
    },
  } as unknown as HTMLElement;
};
const idle = (parts: HTMLElement[]) => parts.map((one) => one.hasAttribute("idle"));

it("draws a divider only between two shown parts", () => {
  const parts = [
    part("divider"),
    part(),
    part("divider"),
    part("divider"),
    part(),
    part("divider"),
  ];
  placeDividers(parts);
  expect(idle(parts)).toEqual([true, false, false, true, false, true]);
});

it("shows a part whose element was an idle divider before", () => {
  const parts = [part(), part("idle")];
  placeDividers(parts);
  expect(idle(parts)).toEqual([false, false]);
});
