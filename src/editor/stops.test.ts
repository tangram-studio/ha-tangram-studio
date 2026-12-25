import { expect, it } from "vitest";
import { fromStopRows, stopRows } from "./stops";

it("shows a slider's stops as rows, and writes them as short as they can be", () => {
  const stops = [1, "red", { value: 2700, name: "Warm" }];
  const rows = [{ value: "1" }, { value: "red" }, { value: "2700", name: "Warm" }];
  expect(stopRows(stops)).toEqual(rows);
  expect(fromStopRows(rows)).toEqual(stops);
  expect(fromStopRows([{ value: "" }])).toBeUndefined();
});
