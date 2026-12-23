import { describe, expect, it } from "vite-plus/test";
import { SignInScreen } from "../src/components/sign-in-screen.tsx";
import { renderPage } from "./render-page.tsx";

describe("the sign-in page", () => {
  it("invites the Owner to connect a Stellar wallet, with no error showing", async () => {
    const page = await renderPage(
      <SignInScreen
        server={{
          challenge: () => Promise.resolve({ ok: false, message: "Not asked." }),
          signIn: () => Promise.resolve({ ok: false, message: "Not asked." }),
        }}
        onSignedIn={() => undefined}
      />,
    );

    expect(page.text).toContain("Charge AI agents for your API, on any chain");
    expect(page.text).toContain("Connect a Stellar wallet");
    expect(page.html).not.toContain('disabled=""');
    expect(page.text).not.toContain("Sign-in stopped");
  });
});
