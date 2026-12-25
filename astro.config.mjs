import { defineConfig } from "astro/config";
import vue from "@astrojs/vue";
import { createRequire } from "node:module";

const { site, pages, games } = createRequire(import.meta.url)("./site.config.js");
const paths = [
  ...pages.filter(p => p.route !== "error").map(p => p.path),
  ...games.map(g => "/game/" + g.id + "/"),
];

export default defineConfig({
  site: site.url,
  srcDir: "./theme",
  output: "static",
  experimental: { incrementalBuild: true },
  build: { format: "file", inlineStylesheets: "never" },
  integrations: [vue()],
  vite: {
    build: { assetsInlineLimit: 0 },
    plugins: [{
      name: "site-config",
      resolveId: id => id === "site:config" ? "\0site-config" : null,
      load: id => id === "\0site-config"
        ? "export const paths=" + JSON.stringify(paths) + ",music=" + JSON.stringify(site.music)
        : null,
    }],
  },
});
