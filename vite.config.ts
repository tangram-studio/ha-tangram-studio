import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as {
  version: string;
};

// One ES module, loaded on every Home Assistant page by the integration
// (frontend.add_extra_js_url). The Studio is a lazily loaded chunk.
export default defineConfig(({ mode }) => ({
  define: {
    __TANGRAM_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    outDir: "custom_components/tangram_studio/frontend",
    emptyOutDir: true,
    target: "es2022",
    sourcemap: mode === "development",
    minify: mode !== "development",
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "tangram-studio.js",
    },
    rollupOptions: {
      output: {
        chunkFileNames: "chunks/[name]-[hash].js",
      },
    },
  },
}));
