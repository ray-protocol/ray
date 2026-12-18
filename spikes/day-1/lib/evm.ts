import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createPublicClient, createWalletClient, http, parseAbi, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import solc from "solc";
import { BASE_SEPOLIA } from "./config.ts";
import { ROOT, need } from "./env.ts";

export const publicClient = createPublicClient({ chain: baseSepolia, transport: http(BASE_SEPOLIA.rpcUrl) });

export function evmWallet() {
  const account = privateKeyToAccount(need("EVM_PRIVATE_KEY") as Hex);
  return createWalletClient({ account, chain: baseSepolia, transport: http(BASE_SEPOLIA.rpcUrl) });
}

export const erc20 = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address,uint256) returns (bool)",
]);

export const tokenMessenger = parseAbi([
  "function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes hookData)",
]);

export const messageTransmitter = parseAbi([
  "function receiveMessage(bytes message, bytes attestation) returns (bool)",
  "function usedNonces(bytes32) view returns (uint256)",
]);

/** Compiles one contract with solc-js. Pinned settings, no metadata hash. */
export function compile(file: string, name: string) {
  const source = readFileSync(join(ROOT, "contracts", file), "utf8");
  const out = JSON.parse(
    solc.compile(
      JSON.stringify({
        language: "Solidity",
        sources: { [file]: { content: source } },
        settings: {
          optimizer: { enabled: true, runs: 200 },
          evmVersion: "cancun",
          metadata: { bytecodeHash: "none" },
          outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } },
        },
      }),
    ),
  );
  const errors = (out.errors ?? []).filter((e: any) => e.severity === "error");
  if (errors.length) throw new Error(errors.map((e: any) => e.formattedMessage).join("\n"));
  const c = out.contracts[file][name];
  return { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` as Hex, runtime: `0x${c.evm.deployedBytecode.object}` as Hex };
}

export const evmTx = (hash: string) => `${BASE_SEPOLIA.explorer}/tx/${hash}`;
