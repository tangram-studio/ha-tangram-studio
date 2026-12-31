import { afterEach, describe, expect, it, vi } from "vitest";
import { registry } from "../tangram/registry-client";
import { saysElse } from "./base";

// What draws a part makes its options anew each time. A view of a hundred cards drew every text three
// times and every icon twice for it.
describe("a part given its options anew", () => {
  const options = () => ({ entity: "light.a", line: ["state", { text: "on" }] });
  afterEach(() => void vi.restoreAllMocks());

  it("is drawn again only when they say something else", () => {
    const first = options();
    expect(saysElse(first, undefined)).toBe(true);
    expect(saysElse(options(), first)).toBe(false);
    expect(saysElse({ ...options(), name: "Lamp" }, first)).toBe(true);
    expect(saysElse({ ...options(), line: ["state"] }, first)).toBe(true);
  });

  it("is drawn again when the themes or the words are others by now", () => {
    const current = vi.spyOn(registry, "current", "get");
    current.mockReturnValue({ tangrams: {} } as never);
    const first = options();
    saysElse(first, undefined);
    current.mockReturnValue({ tangrams: {} } as never);
    const second = options();
    expect(saysElse(second, first)).toBe(true);
    expect(saysElse(options(), second)).toBe(false);
  });
});
