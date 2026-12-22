import { EVM_TESTNETS } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import { isWithdrawalRecipient } from "@rayprotocol/core/relayer";
import { parseUsdc, usdcOn } from "@rayprotocol/core/usdc";
import { MIN_LEG_AMOUNT } from "@rayprotocol/core/withdrawals";
import type { LegRequest } from "@rayprotocol/core/withdrawals";
import { Result, TaggedError } from "better-result";
import { formatUsdc } from "./usdc.ts";

export type Amounts = Readonly<Record<EvmChainName, string>>;

export type RecipientChoice =
  | { readonly kind: "owner" }
  | { readonly kind: "other"; readonly address: string };

export class WithdrawFormError extends TaggedError("WithdrawFormError")<{
  field: EvmChainName | "recipient" | "legs";
  message: string;
}> {}

export const EMPTY_AMOUNTS: Amounts = {
  "base-sepolia": "",
  "arbitrum-sepolia": "",
  "arc-testnet": "",
};

const fail = (field: WithdrawFormError["field"], message: string) =>
  Result.err(new WithdrawFormError({ field, message }));

function legFor(
  chain: EvmChainName,
  text: string,
  balance: bigint | undefined,
): Result<ReadonlyArray<LegRequest>, WithdrawFormError> {
  if (text.trim() === "") {
    return Result.ok([]);
  }
  const amount = parseUsdc(text);
  if (amount === undefined) {
    return fail(chain, "Enter an amount with up to 6 decimals, like 25 or 12.5.");
  }
  if (amount < MIN_LEG_AMOUNT) {
    return fail(
      chain,
      `Enter at least ${formatUsdc(usdcOn(chain, MIN_LEG_AMOUNT))} USDC, or leave this chain empty.`,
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
  balances: Readonly<Partial<Record<EvmChainName, bigint>>>,
): Result<ReadonlyArray<LegRequest>, WithdrawFormError> {
  return Result.all(
    EVM_TESTNETS.map(({ slug }) => legFor(slug, amounts[slug], balances[slug])),
  ).andThen((legs) => {
    const flat = legs.flat();
    return flat.length > 0
      ? Result.ok(flat)
      : fail("legs", "Enter an amount for at least one chain.");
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
