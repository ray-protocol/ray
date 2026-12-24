import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import appCss from "#/index.css?url";
import geist from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "dark" },
      { name: "theme-color", content: "#141414" },
      { name: "page-type", content: "software" },
      { name: "site-kind", content: "software" },
    ],
    links: [
      { rel: "preload", href: geist, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", href: "/favicon.png" },
    ],
    scripts: [{ children: "document.documentElement.classList.add('m-enter')" }],
  }),
  component: RootDocument,
});

function RootDocument() {
  return (
    <html lang="en" className="dark" data-type="software">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
