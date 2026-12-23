import { createIris } from "@rayprotocol/circle/iris";
import type { EvmChainName } from "@rayprotocol/core/chains";
import { createRelayerService } from "@rayprotocol/core/relayer";
import type { RelayerService, RelayerServiceDeps } from "@rayprotocol/core/relayer";
import { createEvmChainClient } from "@rayprotocol/evm/chain-client";
import { createStellarClient } from "@rayprotocol/stellar/client";
import { panic } from "better-result";
import type { Result } from "better-result";
import { drizzle } from "drizzle-orm/d1";

export type RelayerPorts = Pick<RelayerServiceDeps, "chains" | "stellar" | "attestations">;

export type PortsFor = (env: Env) => RelayerPorts;

export type RelayerFor = (env: Env) => RelayerService;

const IRIS_WAIT_MS = 45_000;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const unwrap = <T>(result: Result<T, Readonly<{ message: string }>>): T =>
  result.match({ ok: (value) => value, err: (error) => panic(error.message) });

const rpcUrlsOf = (env: Env): Readonly<Record<EvmChainName, string>> => ({
  "base-sepolia": env.BASE_SEPOLIA_RPC_URL,
  "arbitrum-sepolia": env.ARBITRUM_SEPOLIA_RPC_URL,
  "arc-testnet": env.ARC_TESTNET_RPC_URL,
});

export const livePorts: PortsFor = (env) => {
  const rpcUrls = rpcUrlsOf(env);
  const chainClient = (chain: EvmChainName) =>
    unwrap(
      createEvmChainClient({
        chain,
        privateKey: env.RELAYER_EVM_PRIVATE_KEY,
        rpcUrl: rpcUrls[chain],
      }),
    );
  return {
    chains: {
      "base-sepolia": chainClient("base-sepolia"),
      "arbitrum-sepolia": chainClient("arbitrum-sepolia"),
      "arc-testnet": chainClient("arc-testnet"),
    },
    stellar: unwrap(
      createStellarClient({
        feeSourceSecret: env.RELAYER_STELLAR_SECRET,
        rpcUrl: env.STELLAR_TESTNET_RPC_URL,
        sleep,
      }),
    ),
    attestations: createIris({ sleep, now: () => Date.now(), timeoutMs: IRIS_WAIT_MS }),
  };
};

export function composeRelayer(portsFor: PortsFor, now: () => number = Date.now): RelayerFor {
  const known = new WeakMap<Env, RelayerPorts>();
  const portsOf = (env: Env): RelayerPorts => {
    const cached = known.get(env);
    if (cached !== undefined) {
      return cached;
    }
    const ports = portsFor(env);
    known.set(env, ports);
    return ports;
  };
  return (env) =>
    createRelayerService({
      db: drizzle(env.DB),
      now,
      log: () => undefined,
      ...portsOf(env),
    });
}

export const liveRelayer: RelayerFor = composeRelayer(livePorts);
