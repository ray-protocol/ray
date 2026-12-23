import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { checkQuote } from "@rayprotocol/core/relayer";
import type { QuoteView } from "@rayprotocol/core/relayer";
import type { LegRequest } from "@rayprotocol/core/withdrawals";
import { useState } from "react";
import { nowMs } from "./clock.ts";
import { getWithdrawalQuote, sendWithdrawal } from "@/server/withdrawals";
import { callServer } from "./wire.ts";
import { signWithdrawal } from "./wallet.ts";

export type Flow =
  | { readonly step: "form"; readonly problem: string | undefined }
  | { readonly step: "quoting" }
  | { readonly step: "review"; readonly quote: QuoteView; readonly problem: string | undefined }
  | { readonly step: "signing"; readonly quote: QuoteView }
  | { readonly step: "tracking"; readonly id: string };

export type WithdrawRequest = {
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<LegRequest>;
};

export type WithdrawFlow = {
  readonly flow: Flow;
  readonly requestQuote: (request: WithdrawRequest) => void;
  readonly sign: (quote: QuoteView) => void;
  readonly reset: () => void;
};

const FORM: Flow = { step: "form", problem: undefined };

export function useWithdrawFlow(owner: string, onSubmitted: () => void): WithdrawFlow {
  const [flow, setFlow] = useState<Flow>(FORM);

  const requestQuote = async ({ index, recipient, legs }: WithdrawRequest) => {
    setFlow({ step: "quoting" });
    const quoted = await callServer(() =>
      getWithdrawalQuote({
        data: {
          index,
          recipient,
          legs: legs.map(({ chain, amount }) =>
            amount === undefined ? { chain } : { chain, amount: amount.toString() },
          ),
        },
      }),
    );
    if (quoted.isErr()) {
      setFlow({ step: "form", problem: quoted.error.message });
      return;
    }
    const checked = checkQuote(quoted.value);
    setFlow(
      checked.isOk()
        ? { step: "review", quote: checked.value, problem: undefined }
        : { step: "form", problem: checked.error.message },
    );
  };

  const sign = async (quote: QuoteView) => {
    if (quote.expiresAt <= nowMs()) {
      setFlow({
        step: "review",
        quote,
        problem: "This quote lapsed after 5 minutes. Get a new quote.",
      });
      return;
    }
    setFlow({ step: "signing", quote });
    const signed = await signWithdrawal(
      quote.transaction,
      owner,
      STELLAR_TESTNET.networkPassphrase,
    );
    if (signed.isErr()) {
      setFlow({ step: "review", quote, problem: signed.error.message });
      return;
    }
    const submitted = await callServer(() =>
      sendWithdrawal({ data: { transaction: signed.value } }),
    );
    if (submitted.isErr()) {
      setFlow({ step: "review", quote, problem: submitted.error.message });
      return;
    }
    onSubmitted();
    setFlow({ step: "tracking", id: submitted.value.id });
  };

  return {
    flow,
    requestQuote: (request) => void requestQuote(request),
    sign: (quote) => void sign(quote),
    reset: () => setFlow(FORM),
  };
}
