import type { RayChainName } from "@rayprotocol/core/chains";
import { sumUsdc, usdcOn } from "@rayprotocol/core/usdc";
import type { UsdcAmount } from "@rayprotocol/core/usdc";

type Leg = { readonly chain: RayChainName; readonly amount: string };

type WithLegs = { readonly legs: ReadonlyArray<Leg>; readonly stellarLeg: Leg | undefined };

export function withdrawalTotal({ legs, stellarLeg }: WithLegs): UsdcAmount {
  return sumUsdc(
    [...legs, ...(stellarLeg === undefined ? [] : [stellarLeg])].map(({ chain, amount }) =>
      usdcOn(chain, amount),
    ),
  );
}
