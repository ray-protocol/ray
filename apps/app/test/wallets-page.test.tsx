import { describe, expect, it } from "vite-plus/test";
import { Wallets } from "../src/components/views/wallets.tsx";
import { renderPage } from "./render-page.tsx";
import { testWorld } from "./world.ts";

describe("the Unified Wallets page", () => {
  it("lists each Unified Wallet of the Owner with its link, balance and Wallet ID", async () => {
    const world = testWorld();
    const weather = (await world.owners.createUnifiedWallet(world.owner, "Weather API")).unwrap();
    const search = (await world.owners.createUnifiedWallet(world.owner, "Search API")).unwrap();

    const page = await renderPage(
      <Wallets
        data={await world.pages.ownerData()}
        balances={world.pages.balances()}
        refresh={world.pages.balances}
        onWalletCreated={() => undefined}
      />,
    );

    expect(page.text).toContain("Unified Wallets");
    expect(page.text).toContain("Weather API");
    expect(page.text).toContain("Search API");
    expect(page.html).toContain('href="/wallets/0"');
    expect(page.html).toContain('href="/wallets/1"');
    expect(page.text).toMatch(new RegExp(`Weather API (?:(?!Search API).)*${weather.walletId}`));
    expect(page.text).toMatch(new RegExp(`Search API .*${search.walletId}`));
    expect(page.text).toContain("52.00 USDC");
  });
});
