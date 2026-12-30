import { describe, expect, it } from "vitest";
// @ts-expect-error A script of the site's, without types.
import { folderOf, kept, moved, withVersions } from "../site/scripts/versions.mjs";
import { docsFolder } from "./version";

const PAGE =
  '<html><head><link rel="sitemap" href="/s.xml"/></head><body><a href="/ha-tangram-studio/" class="site-title sl-flex">T</a>' +
  '<main data-x><a href="https://github.com/tangram-studio/ha-tangram-studio/edit/main/a.md">Edit page</a></main></body></html>';
const links = [
  { folder: "0.8", latest: true, href: "/ha-tangram-studio/a/" },
  { folder: "0.7", latest: false, href: "/ha-tangram-studio/0.7/a/" },
];

describe("the documentation of several versions", () => {
  it("is kept once for each version that may break something, from its last release", () => {
    expect(kept(["0.5.1", "0.6.0", "0.10.0", "0.7.0", "0.7.2", "next"])).toEqual([
      "0.10.0",
      "0.7.2",
      "0.6.0",
    ]);
  });

  it("leaves out what came before 1.0 once that is out", () => {
    expect(kept(["0.7.0", "0.9.0", "1.0.0", "1.2.1", "2.0.0"])).toEqual(["2.0.0", "1.2.1"]);
  });

  it("is where the Studio's links go", () => {
    for (const version of ["0.7.2", "0.10.0", "1.4.0", "12.0.1"])
      expect(docsFolder(version)).toBe(`${folderOf(version)}/`);
    expect(docsFolder("0.0.0")).toBe("");
  });

  it("moves the site's addresses into the folder, and not the repository's", () => {
    expect(
      moved('"/ha-tangram-studio/a/" "https://tangram-studio.github.io/ha-tangram-studio"', "0.7"),
    ).toBe('"/ha-tangram-studio/0.7/a/" "https://tangram-studio.github.io/ha-tangram-studio/0.7"');
    const repository = "https://github.com/tangram-studio/ha-tangram-studio/issues";
    expect(moved(repository, "0.7")).toBe(repository);
  });

  it("has a menu on every page, and says on an old one that there is a newer", () => {
    const now = withVersions(PAGE, { folder: "0.8", links });
    expect(now).toContain('<a href="/ha-tangram-studio/a/" aria-current="true">0.8');
    expect(now).not.toContain("noindex");
    expect(now).toContain("Edit page");
    const old = withVersions(PAGE, { folder: "0.7", links });
    expect(old).toContain('This is for version 0.7. <a href="/ha-tangram-studio/a/">');
    expect(old).toContain('content="noindex"');
    expect(old).not.toContain("sitemap");
    expect(old).not.toContain("Edit page");
  });
});
