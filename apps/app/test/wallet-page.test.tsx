import { describe, expect, it } from "vite-plus/test";
import { WalletDetail } from "../src/components/views/wallet-detail.tsx";
import { renderPage } from "./render-page.tsx";
import { BUYER, testWorld } from "./world.ts";

describe("the Unified Wallet page", () => {
  it("shows the name, balance, Receiving addresses, a received payment and the code with its Wallet ID", async () => {
    const world = testWorld();
    const wallet = (await world.owners.createUnifiedWallet(world.owner, "Weather API")).unwrap();
    (await world.owners.createApiKey(world.owner)).unwrap();
    world.pages.receive(wallet.receivingAddress, "base-sepolia", 25_000_000n);

    const page = await renderPage(
      <WalletDetail
        index={wallet.index}
        data={await world.pages.ownerData()}
        activity={world.pages.walletActivity(wallet.index)}
        refresh={() => world.pages.walletActivity(wallet.index)}
      />,
    );

    expect(page.text).toContain("Weather API");
    expect(page.text).toContain("Balance 52.00 USDC");
    expect(page.text).toContain(wallet.walletId);
    expect(page.text).toContain(wallet.receivingAddress);
    expect(page.text).toContain(wallet.stellarReceivingAddress);
    expect(page.rows).toHaveLength(2);
    expect(page.rows[1]).toMatch(/Base Sepolia .*25\.00/);
    expect(page.html).toContain(`title="${BUYER}"`);
    expect(page.text).toContain("Code for your x402 server");
    expect(page.text).not.toContain("You have no API key yet");
  });
});
