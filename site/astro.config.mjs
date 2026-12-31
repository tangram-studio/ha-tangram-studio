// The Tangram Studio documentation site (S15). Most pages are made by scripts/gather.mjs from the
// repository's docs and dev tangrams; the rest are in src/content/docs/.
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { GROUPS } from "./examples.mjs";

/** Code is not what someone searches for: the search finds options and guides, not their YAML. */
const outOfSearch = {
  name: "out-of-search",
  hooks: {
    postprocessRenderedBlockGroup: ({ renderData }) => {
      renderData.groupAst.properties["data-pagefind-ignore"] = "all";
    },
  },
};

export default defineConfig({
  // A GitHub Pages project site.
  site: "https://tangram-studio.github.io",
  base: "/ha-tangram-studio",
  integrations: [
    starlight({
      title: "Tangram Studio",
      logo: { src: "./src/assets/logo.svg", alt: "" },
      description:
        "A library of reusable parts for Home Assistant dashboards, and a visual editor to make them your own.",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/tangram-studio/ha-tangram-studio",
        },
      ],
      editLink: { baseUrl: "https://github.com/tangram-studio/ha-tangram-studio/edit/main/site/" },
      lastUpdated: false,
      expressiveCode: { plugins: [outOfSearch] },
      // Beside light and dark: the theme the live examples are drawn in.
      components: { ThemeSelect: "./src/components/ThemeSelect.astro" },
      // Roboto, which Home Assistant draws its cards in, for the live examples (OFL-1.1). Only
      // declared: a page that draws no example downloads none of it.
      customCss: [
        "@fontsource/roboto/latin-400.css",
        "@fontsource/roboto/latin-500.css",
        "@fontsource/roboto/latin-700.css",
        "./src/styles/live.css",
        "./src/styles/cards.css",
      ],
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Introduction", link: "/" },
            { slug: "getting-started" },
            { slug: "first-tangram" },
            { slug: "room-popup" },
            { slug: "several-views" },
            { slug: "designing" },
          ],
        },
        {
          label: "The Studio",
          items: ["studio", "studio/editor", "studio/preview"].map((slug) => ({ slug })),
        },
        {
          label: "Themes",
          items: ["themes", "change-the-look", "studio/themes", "theming", "theme-variables"].map(
            (slug) => ({ slug }),
          ),
        },
        { label: "Components", items: [{ autogenerate: { directory: "components" } }] },
        {
          label: "Help",
          items: ["troubleshooting", "updating", "upgrading", "glossary", "accessibility"].map(
            (slug) => ({ slug }),
          ),
        },
        { label: "Compared with", items: [{ autogenerate: { directory: "compare" } }] },
        {
          label: "Examples",
          collapsed: true,
          items: [
            { label: "All examples", link: "/examples/" },
            ...Object.entries(GROUPS).map(([label, pages]) => ({
              label,
              items: Object.keys(pages).map((id) => ({ slug: `examples/${id}` })),
            })),
          ],
        },
        { slug: "credits" },
      ],
    }),
  ],
});
