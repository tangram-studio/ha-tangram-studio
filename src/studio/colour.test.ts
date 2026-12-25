import { expect, it } from "vitest";
import { opacityOf, withOpacity, writtenAs } from "./colour";

it("reads how opaque a colour is", () => {
  const read = {
    "#9c9c9c": 100,
    "#9c9c9c80": 50,
    "#0008": 53,
    "rgb(1, 2, 3)": 100,
    "rgba(1, 2, 3, 0.5)": 50,
    "rgb(1 2 3 / 25%)": 25,
    "hsl(120 50% 50% / .1)": 10,
    "var(--primary-color)": 100,
    "color-mix(in srgb, var(--primary-color) 40%, transparent)": 40,
  };
  for (const [text, opacity] of Object.entries(read))
    expect([text, opacityOf(text)]).toEqual([text, opacity]);
});

it("keeps how a colour is written at another opacity, and drops it at 100", () => {
  const faded = {
    "#9c9c9c": "#9c9c9c80",
    "rgb(1 2 3)": "rgb(1 2 3 / 50%)",
    "hsl(120 50% 40%)": "hsl(120 50% 40% / 50%)",
    red: "color-mix(in srgb, red 50%, transparent)",
    "var(--a, var(--b))": "color-mix(in srgb, var(--a, var(--b)) 50%, transparent)",
    "rgb(var(--rgb))": "color-mix(in srgb, rgb(var(--rgb)) 50%, transparent)",
    "rgb(from red r g b)": "color-mix(in srgb, rgb(from red r g b) 50%, transparent)",
  };
  for (const [solid, half] of Object.entries(faded)) {
    expect(withOpacity(solid, 50)).toBe(half);
    expect(withOpacity(half, 100)).toBe(solid);
    expect(withOpacity(withOpacity(half, 0), 50)).toBe(half);
  }
  expect(withOpacity("rgb(1, 2, 3)", 50)).toBe("rgb(1 2 3 / 50%)");
  expect(withOpacity("#abc", 50)).toBe("#aabbcc80");
});

it("reads back every opacity it writes", () => {
  for (const solid of ["#123456", "rgb(1 2 3)", "var(--a)"])
    for (let at = 0; at <= 100; at++) expect(opacityOf(withOpacity(solid, at))).toBe(at);
});

it("writes a picked colour as the one before it", () => {
  const before = {
    "": "#ff8000",
    "#9c9c9c": "#ff8000",
    "#9c9c9c80": "#ff800080",
    "rgb(1, 2, 3)": "rgb(255, 128, 0)",
    "rgb(1 2 3)": "rgb(255 128 0)",
    "rgba(1, 2, 3, 0.5)": "rgb(255 128 0 / 50%)",
    "hsl(0, 0%, 0%)": "hsl(30.1, 100%, 50%)",
    "hsl(0 0% 0% / 20%)": "hsl(30.1 100% 50% / 20%)",
    red: "#ff8000",
    transparent: "#ff8000",
    "var(--primary-color)": "#ff8000",
    "color-mix(in srgb, var(--primary-color) 50%, transparent)": "#ff800080",
  };
  for (const [text, after] of Object.entries(before))
    expect(writtenAs(text, "#ff8000")).toBe(after);
  expect(writtenAs("hsl(0 0% 0%)", "#9c9c9c")).toBe("hsl(0 0% 61.2%)");
});
