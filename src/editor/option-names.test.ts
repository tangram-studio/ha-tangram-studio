import { describe, expect, test } from "vitest";
import { COMPONENT_HELP } from "../schema/help";
import { optionTables } from "../schema/tables";
import { alsoCalled } from "../studio/words";
import { inStudio } from "./option-names";

describe("an option in the documentation", () => {
  test("has the name and the tab the Studio has it under", () => {
    expect(inStudio("button", "wrap")).toEqual({ name: "Long text", tab: "Appearance" });
    expect(inStudio("button", "tap_action")).toEqual({ name: "Tap action", tab: "Actions" });
    expect(inStudio("list", "rows")).toEqual({ name: "Rows", tab: "On the card" });
    expect(inStudio("", "stops", "slider")).toEqual({ name: "Stops" });
  });

  test.each(Object.entries(COMPONENT_HELP))("%s: is there for each", (type, help) => {
    // `when` of one tab is written in the YAML of its tabs.
    const lacking = Object.keys(help).filter((option) => !inStudio(type, option));
    expect(lacking.filter((option) => !(type === "tab" && option === "when"))).toEqual([]);
  });

  test("is in a table for each tab, with what people call it for the search", () => {
    const { button } = optionTables(inStudio, alsoCalled);
    expect(button).toMatch(/^### Actions$/m);
    expect(button).toMatch(/^\| Tap action<br>`tap_action`<span data-also="press click"/m);
  });
});
