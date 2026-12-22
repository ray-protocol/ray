import { EVM_TESTNETS, evmTestnet } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { Result, TaggedError } from "better-result";

export class PaymentsFileError extends TaggedError("PaymentsFileError")<{
  chain: string;
  message: string;
}> {}

export class PaymentsJsonError extends TaggedError("PaymentsJsonError")<{
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ cause: unknown }>) {
    super({ ...args, message: "The Buyer's payments file isn't JSON" });
  }
}

export type Payment = {
  readonly chain: EvmChainName;
  readonly payTo: string;
  readonly amount: string;
  readonly transaction: string;
  readonly explorer: string;
};

export type Evidence = {
  readonly ranAt: string;
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
  readonly price: string;
  readonly payments: ReadonlyArray<Payment>;
  readonly withdrawal: WithdrawalView;
};

export type Row = { readonly step: string; readonly chain: string; readonly url: string };

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPaid = (
  saved: unknown,
): saved is Readonly<{ payTo: string; amount: string; transaction: string; explorer: string }> =>
  isObject(saved) &&
  "payTo" in saved &&
  typeof saved.payTo === "string" &&
  "amount" in saved &&
  typeof saved.amount === "string" &&
  "transaction" in saved &&
  typeof saved.transaction === "string" &&
  "explorer" in saved &&
  typeof saved.explorer === "string";

function paymentOf(chain: EvmChainName, file: unknown): Result<Payment, PaymentsFileError> {
  const saved: unknown = isObject(file)
    ? Object.getOwnPropertyDescriptor(file, chain)?.value
    : undefined;
  const { name } = evmTestnet(chain);
  if (!isObject(saved)) {
    return Result.err(
      new PaymentsFileError({ chain, message: `The Buyer saved no payment on ${name}` }),
    );
  }
  if (!isPaid(saved)) {
    return Result.err(
      new PaymentsFileError({
        chain,
        message: `The Buyer's payment on ${name} has no payTo, amount, transaction or explorer link`,
      }),
    );
  }
  const { payTo, amount, transaction, explorer } = saved;
  return Result.ok({ chain, payTo, amount, transaction, explorer });
}

export function parsePayments(saved: unknown): Result<ReadonlyArray<Payment>, PaymentsFileError> {
  return Result.all(EVM_TESTNETS.map(({ slug }) => paymentOf(slug, saved)));
}

export function evidenceRows({ payments, withdrawal }: Evidence): ReadonlyArray<Row> {
  return [
    ...payments.map(({ chain, explorer }) => ({
      step: "x402 payment",
      chain: evmTestnet(chain).name,
      url: explorer,
    })),
    { step: "RayController.withdraw", chain: "Stellar testnet", url: withdrawal.withdraw.url },
    ...withdrawal.legs.flatMap((leg) => [
      ...(leg.receiveMessage === undefined
        ? []
        : [{ step: "receiveMessage and burn", chain: leg.name, url: leg.receiveMessage.url }]),
      ...(leg.mintAndForward === undefined
        ? []
        : [
            {
              step: `mint_and_forward from ${leg.name}`,
              chain: "Stellar testnet",
              url: leg.mintAndForward.url,
            },
          ]),
    ]),
  ];
}

export const isFinished = ({ status }: Pick<WithdrawalView, "status">): boolean =>
  status !== "In progress";

export const parsePaymentsJson = (
  json: string,
): Result<ReadonlyArray<Payment>, PaymentsJsonError | PaymentsFileError> =>
  Result.try({
    try: () => parsePayments(JSON.parse(json)),
    catch: (cause) => new PaymentsJsonError({ cause }),
  }).andThen((payments) => payments);
