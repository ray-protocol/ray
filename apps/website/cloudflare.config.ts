import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ray-website",
    compatibilityDate: "2026-12-16",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
    },
    observability: { enabled: true, logs: { enabled: true } },
  },
});
