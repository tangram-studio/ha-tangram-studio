import { describe, expect, it, vi } from "vitest";
import { ADAPTERS } from ".";
import { fallbacks, fellBack } from "./status";

describe("adapters", () => {
  it("each says what it relies on, what uses it and what happens without it", () => {
    const names = ADAPTERS.map((adapter) => adapter.name);
    expect(new Set(names).size).toBe(names.length);
    for (const adapter of ADAPTERS) {
      expect(adapter.relies.length).toBeGreaterThan(0);
      expect(adapter.used).not.toBe("");
      expect(adapter.fallback).not.toBe("");
    }
  });

  it("says a fallback once, with the adapter's name, and keeps it for the Studio", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    fellBack("Test adapter", "it is missing");
    fellBack("Test adapter", "it is missing again");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith("Tangram Studio: Test adapter: it is missing");
    expect(fallbacks().get("Test adapter")).toBe("it is missing");
    warn.mockRestore();
  });
});
