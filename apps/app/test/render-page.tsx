import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { prerender } from "react-dom/static";

const LINKED_PATHS = ["/wallets", "/wallets/$walletIndex", "/api-keys", "/payments", "/withdraw"];

export type Page = {
  readonly html: string;
  readonly text: string;
  readonly rows: ReadonlyArray<string>;
};

const textOf = (html: string): string =>
  html
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&#x27;", "'")
    .replaceAll(/\s+/g, " ")
    .trim();

const rowsOf = (html: string): ReadonlyArray<string> =>
  Array.from(html.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs), (row) => textOf(row[1] ?? ""));

export async function renderPage(page: ReactNode): Promise<Page> {
  const root = createRootRoute({ component: () => page });
  const router = createRouter({
    routeTree: root.addChildren(
      LINKED_PATHS.map((path) => createRoute({ getParentRoute: () => root, path })),
    ),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  const { prelude } = await prerender(<RouterProvider router={router} />, {
    progressiveChunkSize: Number.POSITIVE_INFINITY,
  });
  const html = await new Response(prelude).text();
  return { html, text: textOf(html), rows: rowsOf(html) };
}
