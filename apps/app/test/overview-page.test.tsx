import { describe, expect, it } from "vite-plus/test";
import { Overview } from "../src/components/views/overview.tsx";
import { renderPage } from "./render-page.tsx";
import { testWorld } from "./world.ts";

describe("the dashboard home page", () => {
  it("shows what the Owner received and the recent payments once a wallet, an API key and a payment exist", async () => {
    const world = testWorld();
    const weather = (await world.owners.createUnifiedWallet(world.owner, "Weather API")).unwrap();
    (await world.owners.createApiKey(world.owner)).unwrap();
    world.pages.receive(weather.receivingAddress, "base-sepolia", 25_000_000n);
    world.pages.receive(weather.receivingAddress, "arbitrum-sepolia", 10_000_000n);

    const page = await renderPage(
      <Overview
        data={await world.pages.ownerData()}
        activity={world.pages.ownerActivity()}
        onWalletCreated={() => undefined}
      />,
    );

    expect(page.text).toContain("Overview");
    expect(page.text).toMatch(/Received 35\.00 USDC/);
    expect(page.text).toContain("Recent payments");
    expect(page.rows).toHaveLength(3);
    expect(page.rows.find((row) => row.includes("Base Sepolia"))).toMatch(/Weather API .*25\.00/);
    expect(page.rows.find((row) => row.includes("Arbitrum Sepolia"))).toMatch(
      /Weather API .*10\.00/,
    );
    expect(page.text).not.toContain("Get started");
  });
});
