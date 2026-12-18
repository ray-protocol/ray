import { x402Facilitator } from "@x402/core/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { Result, TaggedError } from "better-result";
import { createWalletClient, http, isHex, parseGwei, publicActions } from "viem";
import type { Chain, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { estimateMaxPriorityFeePerGas } from "viem/actions";
import { arbitrumSepolia, arcTestnet, baseSepolia } from "viem/chains";

export class FacilitatorKeyError extends TaggedError("FacilitatorKeyError")<{
  message: string;
}> {}

export const ARC_MIN_MAX_FEE_PER_GAS = parseGwei("20");
const POLLING_INTERVAL_MS = 2000;
const CONFIRMATION_TIMEOUT_MS = 60_000;

const arcWithFeeFloor: Chain = {
  ...arcTestnet,
  fees: {
    estimateFeesPerGas: async ({ block, client, multiply, type }) => {
      if (type !== "eip1559" || typeof block.baseFeePerGas !== "bigint") {
        return null;
      }
      const maxPriorityFeePerGas = await estimateMaxPriorityFeePerGas(client, {
        chain: arcTestnet,
      });
      const estimate = multiply(block.baseFeePerGas) + maxPriorityFeePerGas;
      return {
        maxFeePerGas: estimate > ARC_MIN_MAX_FEE_PER_GAS ? estimate : ARC_MIN_MAX_FEE_PER_GAS,
        maxPriorityFeePerGas,
      };
    },
  },
};

type RpcUrls = Pick<
  Env,
  "BASE_SEPOLIA_RPC_URL" | "ARBITRUM_SEPOLIA_RPC_URL" | "ARC_TESTNET_RPC_URL"
>;

export function rayFacilitator(
  env: Readonly<RpcUrls & Pick<Env, "FACILITATOR_PRIVATE_KEY">>,
): Result<x402Facilitator, FacilitatorKeyError> {
  const key = env.FACILITATOR_PRIVATE_KEY;
  if (!isPrivateKey(key)) {
    return Result.err(
      new FacilitatorKeyError({
        message: "FACILITATOR_PRIVATE_KEY must be a 32-byte hex private key with 0x",
      }),
    );
  }
  const chains = [
    { network: "eip155:84532", chain: baseSepolia, rpcUrl: env.BASE_SEPOLIA_RPC_URL },
    { network: "eip155:421614", chain: arbitrumSepolia, rpcUrl: env.ARBITRUM_SEPOLIA_RPC_URL },
    { network: "eip155:5042002", chain: arcWithFeeFloor, rpcUrl: env.ARC_TESTNET_RPC_URL },
  ] as const;
  return Result.ok(
    chains.reduce(
      (facilitator, { network, chain, rpcUrl }) =>
        facilitator.register(network, new ExactEvmScheme(signer(key, chain, rpcUrl))),
      new x402Facilitator(),
    ),
  );
}

function signer(key: Hex, chain: Chain, rpcUrl: string) {
  const account = privateKeyToAccount(key);
  const client = createWalletClient({
    account,
    chain,
    transport: http(rpcUrl),
    pollingInterval: POLLING_INTERVAL_MS,
  }).extend(publicActions);
  return toFacilitatorEvmSigner(
    {
      address: account.address,
      getCode: (args) => client.getCode(args),
      readContract: (args) => client.readContract({ ...args, args: args.args ?? [] }),
      verifyTypedData: refuseTypedDataUnusedByExactEvm,
      writeContract: (args) => client.writeContract(args),
      sendTransaction: (args) => client.sendTransaction(args),
      waitForTransactionReceipt: (args) => client.waitForTransactionReceipt(args),
    },
    { confirmationTimeoutMs: CONFIRMATION_TIMEOUT_MS },
  );
}

function refuseTypedDataUnusedByExactEvm(): Promise<boolean> {
  return Promise.resolve(false);
}

function isPrivateKey(key: string): key is Hex {
  return isHex(key, { strict: true }) && key.length === 66;
}
