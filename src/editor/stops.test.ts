import { expect, it } from "vitest";
import { sliderForm, templateTexts, fromTemplateTexts } from "./forms";
import { fromStopRows, stopRows } from "./stops";

it("shows a slider's stops as rows, and writes them as short as they can be", () => {
  const stops = [1, "red", { value: 2700, name: "Warm" }];
  const rows = [{ value: "1" }, { value: "red" }, { value: "2700", name: "Warm" }];
  expect(stopRows(stops)).toEqual(rows);
  expect(fromStopRows(rows)).toEqual(stops);
  expect(fromStopRows([{ value: "" }])).toBeUndefined();
});

it("does so in a form of several fields", () => {
  const form = sliderForm("light");
  const shown = templateTexts(form, { stops: [1, 50] });
  expect(shown.stops).toEqual([{ value: "1" }, { value: "50" }]);
  expect(fromTemplateTexts(form, { stops: [1, 50] }, shown).stops).toEqual([1, 50]);
});
