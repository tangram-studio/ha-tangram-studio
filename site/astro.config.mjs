// The Tangram Studio documentation site (S15). Most pages are made by scripts/gather.mjs from the
// repository's docs and dev tangrams; the rest are in src/content/docs/.
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

export default defineConfig({
  // A GitHub Pages project site.
  site: "https://tangram-studio.github.io",
  base: "/ha-tangram-studio",
  integrations: [
    starlight({
      title: "Tangram Studio",
      description:
        "Composable Home Assistant dashboard components built on blueprints, with a Studio to build and test them inside Home Assistant.",
      social: [
        {
          icon: "github",
          label: "GitHub",
          href: "https://github.com/tangram-studio/ha-tangram-studio",
        },
      ],
      editLink: { baseUrl: "https://github.com/tangram-studio/ha-tangram-studio/edit/main/site/" },
      lastUpdated: false,
      // Roboto, which Home Assistant draws its cards in, for the live examples (OFL-1.1). Only
      // declared: a page that draws no example downloads none of it.
      customCss: [
        "@fontsource/roboto/latin-400.css",
        "@fontsource/roboto/latin-500.css",
        "@fontsource/roboto/latin-700.css",
        "./src/styles/live.css",
      ],
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Introduction", link: "/" },
            { slug: "getting-started" },
            { slug: "studio" },
          ],
        },
        { label: "Components", items: [{ autogenerate: { directory: "components" } }] },
        { slug: "theming" },
        {
          label: "Examples",
          collapsed: true,
          items: [{ autogenerate: { directory: "examples" } }],
        },
        { slug: "credits" },
      ],
    }),
  ],
});
