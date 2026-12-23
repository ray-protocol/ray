import { describe, expect, it } from "vite-plus/test";
import { Payments } from "../src/components/views/payments.tsx";
import { renderPage } from "./render-page.tsx";
import { BUYER, testWorld } from "./world.ts";

describe("the Payments page", () => {
  it("lists the payments to every Unified Wallet with the wallet, chain, sender and amount, and their total", async () => {
    const world = testWorld();
    const weather = (await world.owners.createUnifiedWallet(world.owner, "Weather API")).unwrap();
    const search = (await world.owners.createUnifiedWallet(world.owner, "Search API")).unwrap();
    world.pages.receive(weather.receivingAddress, "base-sepolia", 25_000_000n);
    world.pages.receive(search.receivingAddress, "arc-testnet", 10_500_000n);

    const page = await renderPage(
      <Payments
        data={await world.pages.ownerData()}
        wallet={undefined}
        chain={undefined}
        onFilter={() => undefined}
        activity={world.pages.ownerActivity()}
        refresh={world.pages.ownerActivity}
      />,
    );

    expect(page.text).toContain("Payments");
    expect(page.rows).toHaveLength(3);
    expect(page.rows.find((row) => row.includes("Weather API"))).toMatch(/Base Sepolia .*25\.00/);
    expect(page.rows.find((row) => row.includes("Search API"))).toMatch(/Arc testnet .*10\.50/);
    expect(page.html).toContain(`title="${BUYER}"`);
    expect(page.text).toContain("2 payments");
    expect(page.text).toContain("35.50 USDC");
    expect(page.text).not.toContain("No payments yet");
  });
});
