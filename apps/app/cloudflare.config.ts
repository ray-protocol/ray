import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "ray-website",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({ name: "ray" }),
      SEP10_SIGNING_KEY: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      HOME_DOMAIN: bindings.text("localhost"),
      WEB_AUTH_DOMAIN: bindings.text("localhost:5173"),
    },
  },
});
