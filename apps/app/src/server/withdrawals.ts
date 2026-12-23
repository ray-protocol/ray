import type { QuoteView, WithdrawalView } from "@rayprotocol/core/relayer";
import { createServerFn } from "@tanstack/react-start";
import type { Wire } from "@/lib/wire";
import { ray } from "./ray.ts";
import { currentOwner } from "./session.ts";
import {
  quoteWithdrawal,
  submitWithdrawal,
  withdrawalHistory,
  withdrawalStatus,
} from "./withdrawing.ts";

export const getWithdrawalQuote = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<QuoteView>> =>
    quoteWithdrawal(ray().withdrawing, await currentOwner(), data),
  );

export const sendWithdrawal = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<WithdrawalView>> =>
    submitWithdrawal(ray().withdrawing, await currentOwner(), data),
  );

export const getWithdrawal = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<WithdrawalView>> =>
    withdrawalStatus(ray().withdrawing, await currentOwner(), data),
  );

export const getWithdrawals = createServerFn({ method: "GET" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<ReadonlyArray<WithdrawalView>>> =>
    withdrawalHistory(ray().withdrawing, await currentOwner(), data),
  );
