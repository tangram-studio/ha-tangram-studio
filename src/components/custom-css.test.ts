import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cssProblems, drawsAfter, PIECES, piecesOf, sheetText, wrongIn } from "./custom-css";

const HOST = ":host(:not(#tgs))";
/** Said first where something is drawn before or after the part, which is then placed in the part. */
const IN = ":where(:host) { position: relative }\n";

describe("a part's own CSS", () => {
  it("is about the part itself where it names nothing", () => {
    expect(sheetText("color: red; padding: 0", "button", ":host")).toBe(
      `${HOST} { color: red; padding: 0 }`,
    );
    expect(sheetText("color: red;", "button", "ha-card")).toBe(`${HOST} ha-card { color: red }`);
  });

  it("puts what draws a piece in the place of its name", () => {
    expect(sheetText(".title { color: red }", "button", ":host")).toBe(
      `${HOST} #title { color: red }`,
    );
    expect(sheetText(".title, .subtitle { color: red }", "badge", "button")).toBe(
      `${HOST} button .title { color: red }\n${HOST} button .subtitle { color: red }`,
    );
  });

  it("knows the part's states, and what is drawn before and after it", () => {
    expect(sheetText("&:hover { color: red }", "button", ":host")).toBe(
      ":host(:not(#tgs):hover) { color: red }",
    );
    expect(sheetText("&:hover::before { content: 'a;}' }", "button", ":host")).toBe(
      `${IN}:host(:not(#tgs):hover)::before { content: 'a;}' }`,
    );
    expect(sheetText("&::after { content: '' }", "button", "ha-card")).toBe(
      `:where(:host ha-card) { position: relative }\n${HOST} ha-card::after { content: '' }`,
    );
  });

  it("takes rules within rules, on their own and in a query", () => {
    expect(sheetText("&:hover { color: red; .icon { color: blue } }", "text", ":host")).toBe(
      ":host(:not(#tgs):hover) { color: red }",
    );
    expect(sheetText("&:hover { .title { color: blue } }", "text", ":host")).toBe(
      ":host(:not(#tgs):hover) .title { color: blue }",
    );
    expect(sheetText("@media (width > 600px) { .title { color: red } }", "text", ":host")).toBe(
      `@media (width > 600px) { ${HOST} .title { color: red } }`,
    );
  });

  it("stops what moves for those who ask for less motion", () => {
    const text = sheetText(
      "@keyframes run { to { left: 0 } } .title { animation: run 1s }",
      "text",
      ":host",
    );
    expect(text).toContain("@keyframes run { to { left: 0 } }");
    expect(text).toContain(
      `@media (prefers-reduced-motion: reduce) { ${HOST} .title { animation: none !important`,
    );
    expect(sheetText("color: red", "text", ":host")).not.toContain("reduced-motion");
  });

  it("hands on what is about the pieces alone, which says the same there", () => {
    const css = "color: red; &:hover { top: 0; .title { left: 0 } } .icon { top: 1px }";
    const inside = piecesOf(css)!;
    expect(inside).not.toContain("color");
    expect(sheetText(inside, "button", ":host")).toBe(
      `:host(:not(#tgs):hover) #title { left: 0 }\n${HOST} ${PIECES.button!.icon} { top: 1px }`,
    );
    expect(piecesOf("color: red")).toBeUndefined();
  });

  it("says what it cannot use, and leaves the rest", () => {
    expect(cssProblems("color: red; .title { top: 0 }", "button")).toEqual([]);
    expect(cssProblems(".heading { top: 0 }", "text")).toEqual([
      "css: there is no piece .heading: a text has .title, .subtitle",
    ]);
    expect(cssProblems("ha-card { top: 0 }", "text")).toEqual([
      'css: "ha-card" cannot be used: a rule is about & or one piece, and their states; a text has .title, .subtitle',
    ]);
    expect(cssProblems("#title { top: 0 }", "text")[0]).toContain('"#title" cannot be used');
    expect(cssProblems(".title { top: 0 }", "stack")[0]).toContain("only & for itself");
    expect(cssProblems("@import url(a.css) {}", "text")).toEqual([
      "css: @import is not taken here",
    ]);
    for (const open of [
      ".title { top: 0",
      "top: 0 }",
      "content: 'a",
      "content: 'a\n; color: 'b",
      "top: calc(1px",
      "top: [a; left: 0",
      "top: calc([1px); left: 0]",
    ])
      expect(cssProblems(open, "text"), open).toEqual(["css: a bracket or a quote is not closed"]);
    expect(sheetText("ha-card { top: 0 } color: red", "text", ":host")).toBe(
      `${HOST} { color: red }`,
    );
  });

  it("reaches what has a name, and nothing by the way it is drawn", () => {
    for (const reach of [
      "*",
      "[class=card] .title",
      ".title > *",
      "& > .title",
      ".title + .subtitle",
      ".icon .title",
      ".title:not(.subtitle)",
      "&:has(.icon)",
      "&:not(ha-card)",
      "&:nth-child(1 of .title)",
      ":host",
      "&::before .title",
      "& &",
    ]) {
      expect(cssProblems(`${reach} { top: 0 }`, "button")[0], reach).toContain("cannot be used");
      expect(sheetText(`${reach} { top: 0 }`, "button", ":host"), reach).toBe("");
    }
  });

  it("takes a state on its own as the part's, and states within states", () => {
    const at = (css: string) => sheetText(`${css} { top: 0 }`, "button", ":host");
    expect(at(":hover")).toBe(":host(:not(#tgs):hover) { top: 0 }");
    expect(at("::before")).toBe(`${IN}${HOST}::before { top: 0 }`);
    expect(at("&:before")).toBe(at("::before"));
    expect(at("&:not(:is(:hover, :focus))")).toBe(
      ":host(:not(#tgs):not(:is(:hover, :focus))) { top: 0 }",
    );
    expect(at(".title:nth-child(2n+1)::first-letter")).toBe(
      `${HOST} #title:nth-child(2n+1)::first-letter { top: 0 }`,
    );
    expect(sheetText(".title { :hover { top: 0 } }", "button", ":host")).toBe(
      `${HOST} #title:hover { top: 0 }`,
    );
  });

  it("leaves out an at-rule it does not take, and keeps the rest", () => {
    const css = "@import url(x.css); @layer a { top: 0 } @font-face { top: 0 } color: red";
    expect(cssProblems(css, "text")).toEqual([
      "css: @import is not taken here",
      "css: @layer is not taken here",
      "css: @font-face is not taken here",
    ]);
    expect(sheetText(css, "text", ":host")).toBe(`${HOST} { color: red }`);
    expect(sheetText("@starting-style { opacity: 0 }", "text", ":host")).toBe(
      `@starting-style { ${HOST} { opacity: 0 } }`,
    );
    expect(sheetText("@media print { @keyframes a { to { top: 0 } } }", "text", ":host")).toBe(
      "@media print { @keyframes a { to { top: 0 } } }",
    );
  });

  it("knows a comment from what looks like one", () => {
    expect(cssProblems("color: red; /* oops", "text")).toEqual(["css: a comment is not closed"]);
    expect(sheetText("color: red; /* oops", "text", ":host")).toBe("");
    for (const says of ["content: '/* x */'", "background: url(//a.b/*.png)"])
      expect(sheetText(`/* a } */ ${says}`, "text", ":host")).toBe(`${HOST} { ${says} }`);
  });

  it("stops each thing that moves by itself, so that one unknown to a browser takes no other", () => {
    const text = sheetText(
      ".title { ANIMATION: a 1s } &::-moz-x { transition: top 1s }",
      "text",
      ":host",
    );
    expect(text.match(/prefers-reduced-motion/g)).toHaveLength(2);
  });

  it("says that an icon's colour is an option", () => {
    const said = ["css: the colour of an icon is an option, not CSS"];
    expect(cssProblems(".icon { color: red }", "button")).toEqual(said);
    expect(cssProblems(".icon { opacity: 0.5 } .title { color: red }", "button")).toEqual([]);
  });

  it("does not take an input of a tangram for a bracket", () => {
    expect(cssProblems("height: ${size}px;", "button")).not.toEqual([]);
    for (const css of [
      "&::before { height: ${size}px }",
      "top: ${a};",
      "${all}",
      ".${piece} { top: 0 }",
    ])
      expect(wrongIn(css, "button"), css).toEqual({ problems: [], unknown: [] });
    expect(wrongIn(".heading { top: ${a} }", "text").problems).toHaveLength(1);
    const hazard = readFileSync(join(__dirname, "../../dev/config/tangram/hazard.yaml"), "utf8");
    const written = [...hazard.matchAll(/^( +)css: \|\n((?:\1 +.*\n)+)/gm)];
    expect(written.length).toBe(4);
    for (const [, , css] of written) expect(wrongIn(css!, "button").problems).toEqual([]);
  });

  it("stops where rules within rules would stop the page", () => {
    const many = "&,&{".repeat(30) + "top: 0" + "}".repeat(30);
    expect(cssProblems(many, "text")).toEqual(["css: more than 500 rules"]);
  });

  it("knows what is drawn where a card has its border", () => {
    for (const css of ["&::after { top: 0 }", "&:hover:after { top: 0 }"])
      expect(drawsAfter(css), css).toBe(true);
    for (const css of ["&::before { top: 0 }", ".title::after { top: 0 }", undefined])
      expect(drawsAfter(css), css).toBe(false);
  });

  it("cannot reach out of its rule", () => {
    expect(sheetText("color: red } * { color: blue", "text", ":host")).toBe("");
  });

  it("has every piece in the docs, and no other", () => {
    const docs = readFileSync(join(__dirname, "../../docs/common.md"), "utf8");
    const rows = Object.entries(PIECES).map(
      ([type, pieces]) =>
        `| \`${type}\` | ${Object.keys(pieces)
          .map((name) => `\`.${name}\``)
          .join(", ")} |`,
    );
    expect(docs).toContain(`|---|---|\n${rows.join("\n")}\n\n`);
  });

  it("names pieces that are drawn", () => {
    const drawnIn: Record<string, string> = { sub_button: "sub-button", text: "render" };
    for (const [type, pieces] of Object.entries(PIECES)) {
      const source = readFileSync(join(__dirname, `${drawnIn[type] ?? type}.ts`), "utf8");
      for (const [name, selector] of Object.entries(pieces))
        for (const [, sign, word] of selector.matchAll(/(^|[.#]|[\s(>])([a-z][\w-]*)/g)) {
          if (word === "is") continue;
          const written =
            sign === "#"
              ? `id="${word}"`
              : sign === "."
                ? new RegExp(`class=("|\\$\\{)[^>]*\\b${word}\\b`)
                : `<${word}`;
          expect(source, `${type} .${name}: ${word}`).toMatch(written);
        }
    }
  });
});
