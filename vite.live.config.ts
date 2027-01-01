import { defineConfig } from "vite";
import base from "./vite.config";

// The documentation site's live examples and theme editor (src/live/index.ts): one module, written into the site's
// public folder, where the site's build puts tangrams.json beside it.
export default defineConfig((env) => {
  const shared = typeof base === "function" ? base(env) : base;
  return {
    define: shared.define,
    build: {
      outDir: "site/public/live",
      emptyOutDir: true,
      target: "es2022",
      minify: true,
      lib: { entry: "src/live/index.ts", formats: ["es"], fileName: () => "live.js" },
      rollupOptions: { output: { inlineDynamicImports: true } },
    },
  };
});
