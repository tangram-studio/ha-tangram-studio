import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { checkComponent, normalize, schemaAt } from "./check";
import { deprecations, RENAMED, upgrade, useTable } from "./deprecated";

// A made-up table: the real one is empty until something is renamed after 1.0.
const TABLE = [
  { type: "button", from: "heading", to: "heading_level" },
  { type: "button", from: "stepper.show", to: "stepper.show_value" },
  { type: "button", from: "steps", to: "stepper.step" },
  { type: "sub_button", from: "layout", to: "icon_position" },
] as const;

describe("renamed options", () => {
  beforeEach(() => {
    useTable(TABLE);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    useTable();
    vi.restoreAllMocks();
  });

  it("is empty before 1.0", () => {
    expect(RENAMED).toEqual([]);
  });

  it("renames each old name to an option its component takes, and the old one it no longer takes", () => {
    const takes = ({ type }: { type: string }, name: string) =>
      schemaAt(type, name.split(".")) !== undefined;
    for (const table of [RENAMED, TABLE]) {
      for (const rename of table) {
        expect(takes(rename, rename.to), `${rename.type}.${rename.to}`).toBe(true);
        expect(takes(rename, rename.from), `${rename.type}.${rename.from}`).toBe(false);
      }
    }
  });

  it("moves an old name's value to the new one, and says what to write", () => {
    const said = deprecations(() => {
      const config = normalize({ type: "button", name: "Hall", heading: 2 });
      expect(config).toEqual({ type: "button", name: "Hall", heading_level: 2 });
      expect(checkComponent(config)).toEqual([]);
    });
    expect(said).toEqual([
      "button: heading was replaced by heading_level; write heading_level instead",
    ]);
  });

  it("keeps the new name where both are set", () => {
    const said = deprecations(() => {
      expect(upgrade({ type: "button", heading: 2, heading_level: 3 })).toEqual({
        type: "button",
        heading_level: 3,
      });
    });
    expect(said[0]).toMatch(/also set; heading is ignored/);
  });

  it("renames inside a block, and into one", () => {
    expect(
      upgrade({ type: "button", stepper: { enabled: true, show: "never" }, steps: 5 }),
    ).toEqual({ type: "button", stepper: { enabled: true, show_value: "never", step: 5 } });
    expect(upgrade({ type: "button", steps: 5 })).toEqual({
      type: "button",
      stepper: { step: 5 },
    });
  });

  it("leaves a block that is a template alone", () => {
    const stepper = { template: "{{ {} }}" };
    expect(upgrade({ type: "button", stepper })).toEqual({ type: "button", stepper });
  });

  it("reaches sub-buttons that state no type, and when entries", () => {
    const said = deprecations(() => {
      const config = normalize({
        type: "button",
        sub_buttons: [{ icon: "mdi:fan", layout: "top" }],
        when: [{ condition: "state", entity: "light.a", state: "on", set: { heading: 3 } }],
      });
      expect(config.sub_buttons).toEqual([
        { type: "sub_button", icon: "mdi:fan", icon_position: "top" },
      ]);
      expect((config.when as { set: unknown }[])[0]!.set).toEqual({ heading_level: 3 });
    });
    expect(said).toEqual([
      "button: when.0.set.heading was replaced by heading_level; write heading_level instead",
      "sub_button: layout was replaced by icon_position; write icon_position instead",
    ]);
  });

  it("warns in the console once for each message", () => {
    upgrade({ type: "button", heading: 1 });
    upgrade({ type: "button", heading: 1 });
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it("leaves other components alone", () => {
    const config = { type: "heading", heading: 2 };
    expect(upgrade(config)).toBe(config);
  });
});
