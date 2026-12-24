import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { defineConfig } from "vite-plus";
import { SITE } from "./src/lib/site.ts";

export default defineConfig({
  plugins: [
    tailwindcss(),
    tanstackStart({
      prerender: { enabled: true, crawlLinks: true, failOnError: true },
      pages: [
        { path: "/", sitemap: { priority: 1, changefreq: "weekly" } },
        { path: "/404", prerender: { outputPath: "/404.html" }, sitemap: { exclude: true } },
      ],
      sitemap: { enabled: true, host: SITE.url },
    }),
    react(),
    svgr({ include: "**/*.svg?react" }),
  ],
  server: { port: 5174, strictPort: true },
});
