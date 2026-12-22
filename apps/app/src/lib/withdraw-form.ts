import { RAY_CHAINS, STELLAR_TESTNET } from "@rayprotocol/core/chains";
import type { RayChainName } from "@rayprotocol/core/chains";
import { isWithdrawalRecipient } from "@rayprotocol/core/relayer";
import { parseUsdc, usdcDecimalsOn, usdcOn } from "@rayprotocol/core/usdc";
import { MIN_LEG_AMOUNT, MIN_STELLAR_LEG_AMOUNT } from "@rayprotocol/core/withdrawals";
import type { LegRequest } from "@rayprotocol/core/withdrawals";
import { Result, TaggedError } from "better-result";
import { formatUsdc } from "./usdc.ts";

export type Amounts = Readonly<Record<RayChainName, string>>;

export type RecipientChoice =
  | { readonly kind: "owner" }
  | { readonly kind: "other"; readonly address: string };

export class WithdrawFormError extends TaggedError("WithdrawFormError")<{
  field: RayChainName | "recipient" | "legs";
  message: string;
}> {}

export const EMPTY_AMOUNTS: Amounts = {
  "base-sepolia": "",
  "arbitrum-sepolia": "",
  "arc-testnet": "",
  "stellar-testnet": "",
};

export const minimumOn = (chain: RayChainName): bigint =>
  chain === STELLAR_TESTNET.slug ? MIN_STELLAR_LEG_AMOUNT : MIN_LEG_AMOUNT;

const fail = (field: WithdrawFormError["field"], message: string) =>
  Result.err(new WithdrawFormError({ field, message }));

function legFor(
  chain: RayChainName,
  text: string,
  balance: bigint | undefined,
): Result<ReadonlyArray<LegRequest>, WithdrawFormError> {
  if (text.trim() === "") {
    return Result.ok([]);
  }
  const decimals = usdcDecimalsOn(chain);
  const amount = parseUsdc(text, decimals);
  if (amount === undefined) {
    return fail(chain, `Enter an amount with up to ${decimals} decimals, like 25 or 12.5.`);
  }
  const minimum = minimumOn(chain);
  if (amount < minimum) {
    return fail(
      chain,
      `Enter at least ${formatUsdc(usdcOn(chain, minimum))} USDC, or leave this chain empty.`,
    );
  }
  if (balance !== undefined && amount > balance) {
    return fail(
      chain,
      `Enter at most ${formatUsdc(usdcOn(chain, balance))} USDC, the balance on this chain.`,
    );
  }
  return Result.ok([{ chain, amount }]);
}

export function legRequests(
  amounts: Amounts,
  balances: Readonly<Partial<Record<RayChainName, bigint>>>,
): Result<ReadonlyArray<LegRequest>, WithdrawFormError> {
  return Result.all(
    RAY_CHAINS.testnet.map(({ slug }) => legFor(slug, amounts[slug], balances[slug])),
  ).andThen((legs) => {
    const flat = legs.flat();
    if (flat.length === 0) {
      return fail("legs", "Enter an amount for at least one chain.");
    }
    const stellar = flat.some(({ chain }) => chain === STELLAR_TESTNET.slug);
    return stellar && flat.length > 1
      ? fail("legs", "Withdraw Stellar USDC on its own. Clear the other chains or Stellar.")
      : Result.ok(flat);
  });
}

export function recipientOf(
  choice: RecipientChoice,
  owner: string,
): Result<string, WithdrawFormError> {
  if (choice.kind === "owner") {
    return Result.ok(owner);
  }
  const address = choice.address.trim();
  return isWithdrawalRecipient(address)
    ? Result.ok(address)
    : fail(
        "recipient",
        "Enter a Stellar address that starts with G, C or M. It can’t be the USDC contract or the CctpForwarder.",
      );
}
