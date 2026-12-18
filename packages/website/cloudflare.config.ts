import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ray-website",
    compatibilityDate: "2026-12-16",
    assets: { notFoundHandling: "single-page-application" },
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
  },
});
