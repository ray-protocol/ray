import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { ThemeProvider, useThemeState } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import appCss from "@/index.css?url";

const APPLY_SAVED_THEME = `try {
  const choice = localStorage.getItem("ray.theme");
  const dark = choice === "dark" || (choice !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
} catch {}`;

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { name: "color-scheme", content: "light dark" },
      { title: "Ray: x402 payments on EVM chains for Stellar sellers" },
      {
        name: "description",
        content:
          "Sign in with your Stellar wallet, create a Unified Wallet and an API key, and take x402 payments on Base Sepolia, Arbitrum Sepolia and Arc testnet.",
      },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
    ],
    scripts: [{ children: APPLY_SAVED_THEME }],
  }),
  component: RootDocument,
});

function RootDocument() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ThemeProvider>
          <Outlet />
          <ThemedToaster />
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}

function ThemedToaster() {
  return <Toaster theme={useThemeState().theme} position="bottom-right" />;
}
