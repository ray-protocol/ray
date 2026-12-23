import { describe, expect, it } from "vite-plus/test";
import { ApiKeys } from "../src/components/views/api-keys.tsx";
import { renderPage } from "./render-page.tsx";
import { testWorld } from "./world.ts";

describe("the API keys page", () => {
  it("shows the key the Owner just created in full, and every key as a hint", async () => {
    const world = testWorld();
    const older = (await world.owners.createApiKey(world.owner)).unwrap();
    world.advanceClock(60_000);
    const created = (await world.owners.createApiKey(world.owner)).unwrap();

    const page = await renderPage(<ApiKeys data={await world.pages.ownerData(created)} />);

    expect(page.text).toContain("API keys");
    expect(page.text).toContain("Copy this key now");
    expect(page.text).toContain(created.apiKey);
    expect(page.text).toContain(`ray_sk_…${created.hint}`);
    expect(page.text).toContain(`ray_sk_…${older.hint}`);
    expect(page.text).not.toContain(older.apiKey);
    expect(page.text).toContain("Use a key");
  });
});
