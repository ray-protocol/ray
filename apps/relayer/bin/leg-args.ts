import { EVM_TESTNETS, evmTestnet, isEvmChainName } from "@rayprotocol/core/chains";
import type { LegRequest } from "@rayprotocol/core/withdrawals";
import { Result, TaggedError } from "better-result";

export class LegArgumentError extends TaggedError("LegArgumentError")<{
  arg: string;
  message: string;
}> {}

const LEG_ARG = /^([a-z-]+)(?:=(\d+))?$/;

export function parseLegArgs(
  args: ReadonlyArray<string>,
): Result<ReadonlyArray<LegRequest>, LegArgumentError> {
  return Result.all(args.map(parseLegArg)).andThen((requests) => {
    const repeated = requests.findIndex(
      (request, at) => requests.findIndex((other) => other.chain === request.chain) !== at,
    );
    const request = requests[repeated];
    return request === undefined
      ? Result.ok(requests)
      : Result.err(
          new LegArgumentError({
            arg: args[repeated] ?? "",
            message: `--leg ${args[repeated] ?? ""} names ${evmTestnet(request.chain).name} a second time, and a Withdrawal has one Leg per chain`,
          }),
        );
  });
}

function parseLegArg(arg: string): Result<LegRequest, LegArgumentError> {
  const [, name = "", amount] = LEG_ARG.exec(arg) ?? [];
  if (!isEvmChainName(name)) {
    return Result.err(
      new LegArgumentError({
        arg,
        message: `--leg ${arg} isn't a Ray chain with an optional amount in USDC subunits, such as arc-testnet=5000000. The chains are ${EVM_TESTNETS.map((chain) => chain.slug).join(", ")}`,
      }),
    );
  }
  return Result.ok({ chain: name, amount: amount === undefined ? undefined : BigInt(amount) });
}
