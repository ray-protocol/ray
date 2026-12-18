// Creates the spike's keys if they are missing, then prints addresses and balances.
// Exit code 0 only when the EVM key holds enough on Base Sepolia for both checks.
//
//   node --env-file-if-exists=.env status.ts [--need=eth|usdc|all] [--quiet]
import { formatEther, formatUnits, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { BASE_SEPOLIA } from "./lib/config.ts";
import { erc20, pub } from "./lib/evm.ts";
import { saveEnv } from "./lib/env.ts";
import { stellarAccount } from "./lib/stellar.ts";

const MIN_ETH = 2_000_000_000_000_000n; // 0.002 ETH: one deploy, two deliveries, two approve + burn pairs
const MIN_USDC = 2_000_000n; // two 1 USDC Fast Transfers

if (!process.env.EVM_PRIVATE_KEY) {
  saveEnv("EVM_PRIVATE_KEY", generatePrivateKey());
  console.log("generated a new Base Sepolia key in .env");
}
const evm = privateKeyToAccount(process.env.EVM_PRIVATE_KEY as Hex).address;
saveEnv("EVM_ADDRESS", evm);
const stellar = (await stellarAccount()).publicKey();

const [eth, usdc] = await Promise.all([
  pub.getBalance({ address: evm }),
  pub.readContract({ address: BASE_SEPOLIA.usdc, abi: erc20, functionName: "balanceOf", args: [evm] }),
]);

const need = process.argv.find((a) => a.startsWith("--need="))?.slice(7) ?? "all";
const ok = (need === "usdc" || eth >= MIN_ETH) && (need === "eth" || usdc >= MIN_USDC);
if (!process.argv.includes("--quiet") || ok) {
  console.log(`Stellar testnet account  ${stellar}`);
  console.log(`Base Sepolia address     ${evm}`);
  console.log(`  ETH   ${formatEther(eth).padEnd(12)} need ≥ ${formatEther(MIN_ETH)}  ${eth >= MIN_ETH ? "✓" : "✗"}`);
  console.log(`  USDC  ${formatUnits(usdc, 6).padEnd(12)} need ≥ ${formatUnits(MIN_USDC, 6)}      ${usdc >= MIN_USDC ? "✓" : "✗"}`);
}
process.exit(ok ? 0 : 1);
