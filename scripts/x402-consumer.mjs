import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const sdk = await import("@rayprotocol/x402");

const SPIKE_WALLET_ID = "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a";
const SPIKE_RECEIVING_ADDRESS = "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB";
const SPIKE_STELLAR_RECEIVING_ADDRESS = "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL";

const installed = new URL("node_modules/@rayprotocol/x402/", import.meta.url);
const read = (path) => readFileSync(new URL(path, installed), "utf8");
const manifest = JSON.parse(read("package.json"));
const dependencies = { ...manifest.dependencies, ...manifest.peerDependencies };

assert.equal(manifest.version, "0.1.0");
assert.equal(manifest.private, undefined);
assert.deepEqual(
  Object.keys(dependencies).filter((name) => name.startsWith("@rayprotocol/")),
  [],
);
assert.deepEqual(
  Object.values(dependencies).filter((range) => /^(workspace|catalog):/.test(range)),
  [],
);

const entry = manifest.exports["."];
assert.match(read(entry.types), /\baccepts\b/);
const shipped = readdirSync(new URL("dist/", installed)).map((file) => read(`dist/${file}`));
assert.deepEqual(
  shipped.filter((source) => source.includes("@rayprotocol/")),
  [],
);

assert.equal("createFacilitator" in sdk, false);
assert.deepEqual(
  sdk.RAY_CHAINS.testnet.map(({ name, network }) => [name, network]),
  [
    ["Base Sepolia", "eip155:84532"],
    ["Arbitrum Sepolia", "eip155:421614"],
    ["Arc testnet", "eip155:5042002"],
    ["Stellar testnet", "stellar:testnet"],
  ],
);

const supported = JSON.parse(
  readFileSync(new URL("ray-testnet-supported.json", import.meta.url), "utf8"),
);
const options = await sdk.accepts({
  walletId: SPIKE_WALLET_ID,
  price: "$0.01",
  env: "testnet",
  facilitator: { getSupported: () => Promise.resolve(supported) },
});
assert.deepEqual(options, [
  { scheme: "exact", network: "eip155:84532", price: "$0.01", payTo: SPIKE_RECEIVING_ADDRESS },
  { scheme: "exact", network: "eip155:421614", price: "$0.01", payTo: SPIKE_RECEIVING_ADDRESS },
  { scheme: "exact", network: "eip155:5042002", price: "$0.01", payTo: SPIKE_RECEIVING_ADDRESS },
  {
    scheme: "exact",
    network: "stellar:testnet",
    price: "$0.01",
    payTo: SPIKE_STELLAR_RECEIVING_ADDRESS,
  },
]);

await assert.rejects(
  sdk.accepts({
    walletId: SPIKE_WALLET_ID,
    price: "$0.01",
    env: "testnet",
    facilitator: { getSupported: () => Promise.resolve({ ...supported, kinds: [] }) },
  }),
  sdk.NoRayChainError,
);

process.stdout.write(
  `${manifest.name}@${manifest.version} from its tarball: accepts() offered ${options
    .map(({ network }) => network)
    .join(", ")}; createFacilitator is absent; dependencies: ${Object.entries(dependencies)
    .map(([name, range]) => `${name}@${range}`)
    .join(", ")}\n`,
);
