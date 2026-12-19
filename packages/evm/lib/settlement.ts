import { EVM_TESTNETS } from "@rayprotocol/core/chains";
import type { EvmChainName, EvmTestnet } from "@rayprotocol/core/chains";
import type { Settlement } from "@rayprotocol/core/payments";
import { x402Facilitator } from "@x402/core/facilitator";
import { toFacilitatorEvmSigner } from "@x402/evm";
import type { FacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { panic } from "better-result";
import type { Result } from "better-result";
import { createWalletClient, http, publicActions } from "viem";
import type { Chain, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { privateKey } from "./private-key.ts";
import type { PrivateKeyError } from "./private-key.ts";
import { VIEM_CHAINS } from "./viem-chains.ts";

const POLLING_INTERVAL_MS = 2000;
const CONFIRMATION_TIMEOUT_MS = 60_000;

export type RpcUrls = Readonly<Record<EvmChainName, string>>;

export type SettlementChain = {
  readonly testnet: EvmTestnet;
  readonly chain: Chain;
  readonly rpcUrl: string;
};

export type EvmSettlementOptions = {
  readonly privateKey: string;
  readonly rpcUrls: RpcUrls;
};

export function settlementWith(
  signerFor: (chain: SettlementChain) => FacilitatorEvmSigner,
  rpcUrls: RpcUrls,
): Settlement {
  return EVM_TESTNETS.reduce(
    (facilitator, testnet) =>
      facilitator.register(
        testnet.network,
        new ExactEvmScheme(
          signerFor({ testnet, chain: VIEM_CHAINS[testnet.slug], rpcUrl: rpcUrls[testnet.slug] }),
        ),
      ),
    new x402Facilitator(),
  );
}

export function createEvmSettlement({
  privateKey: key,
  rpcUrls,
}: EvmSettlementOptions): Result<Settlement, PrivateKeyError> {
  return privateKey("FACILITATOR_PRIVATE_KEY", key).map((hex) =>
    settlementWith(({ chain, rpcUrl }) => signer(hex, chain, rpcUrl), rpcUrls),
  );
}

function signer(key: Hex, chain: Chain, rpcUrl: string): FacilitatorEvmSigner {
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
  return panic("@x402/evm called verifyTypedData, which 2.34.0 never does. Wire it to viem");
}
