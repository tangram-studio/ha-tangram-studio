// The Tangram Studio documentation site (S15). Most pages are made by scripts/gather.mjs from the
// repository's docs and dev tangrams; the rest are in src/content/docs/.
import { readdirSync } from "node:fs";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";

/**
 * The example pages for the tangrams in one folder of the repository, by name (their pages keep
 * their address): the standard ones ship with the integration, the rest are the dev tangrams.
 */
const examplesIn = (folder) =>
  readdirSync(new URL(`../${folder}`, import.meta.url))
    .filter((file) => file.endsWith(".yaml"))
    .sort()
    .map((file) => ({ slug: `examples/${file.slice(0, -5)}` }));

export default defineConfig({
  // A GitHub Pages project site.
  site: "https://tangram-studio.github.io",
  base: "/ha-tangram-studio",
  integrations: [
    starlight({
      title: "Tangram Studio",
      logo: { src: "./src/assets/logo.svg", alt: "" },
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
        "./src/styles/cards.css",
      ],
      sidebar: [
        {
          label: "Start",
          items: [
            { label: "Introduction", link: "/" },
            { slug: "getting-started" },
            { slug: "updating" },
            { slug: "designing" },
            { slug: "studio" },
          ],
        },
        { label: "Components", items: [{ autogenerate: { directory: "components" } }] },
        { slug: "theming" },
        { slug: "accessibility" },
        { label: "Compared with", items: [{ autogenerate: { directory: "compare" } }] },
        {
          label: "Examples",
          collapsed: true,
          items: [
            { label: "All examples", link: "/examples/" },
            {
              label: "Standard cards",
              collapsed: true,
              items: examplesIn("custom_components/tangram_studio/shipped/tangrams"),
            },
            { label: "Worked examples", collapsed: true, items: examplesIn("dev/config/tangram") },
          ],
        },
        { slug: "credits" },
      ],
    }),
  ],
});
