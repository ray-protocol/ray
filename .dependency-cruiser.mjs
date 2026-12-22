const PACKAGE_INTERNALS = String.raw`^packages/[^/]+/[^/]+/`;

export default {
  forbidden: [
    {
      name: "db-is-the-bottom-layer",
      comment: "packages/db holds tables and migrations only, so it imports no other Ray package.",
      severity: "error",
      from: { path: "^packages/db/" },
      to: { path: "^(packages/(?!db/)|apps/)" },
    },
    {
      name: "core-sits-on-db-only",
      comment:
        "Core holds the business logic and the ports. It imports db, never an adapter, the SDK or an app.",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { path: "^(packages/(evm|stellar|circle|relayer-client|x402)/|apps/)" },
    },
    {
      name: "adapters-sit-on-core",
      comment:
        "An adapter implements a port of core. It never reads the tables or uses another adapter or an app.",
      severity: "error",
      from: { path: "^packages/(evm|stellar|circle|relayer-client)/" },
      to: { path: "^(packages/(db|x402)/|apps/)" },
    },
    {
      name: "adapters-stay-apart",
      comment: "Each adapter wraps one outside system, so adapters don't import each other.",
      severity: "error",
      from: { path: "^packages/(evm|stellar|circle|relayer-client)/" },
      to: { path: "^packages/(evm|stellar|circle|relayer-client)/", pathNot: "^packages/$1/" },
    },
    {
      name: "sdk-sits-on-core",
      comment: "The Seller's SDK uses core's derivations, never the tables, an adapter or an app.",
      severity: "error",
      from: { path: "^packages/x402/" },
      to: { path: "^(packages/(db|evm|stellar|circle|relayer-client)/|apps/)" },
    },
    {
      name: "apps-compose-core",
      comment:
        "Apps compose core with adapters. They never read the tables themselves; only tests and dev tooling use the migrations.",
      severity: "error",
      from: { path: "^apps/" },
      to: { path: String.raw`^packages/db/schema\.ts$` },
    },
    {
      name: "apps-stay-apart",
      comment: "An app never imports another app. Apps share code through packages.",
      severity: "error",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "network-sdks-in-adapters",
      comment: "Only an adapter talks to Stellar RPC or settles x402 on a chain.",
      severity: "error",
      from: {
        path: "^(apps|packages|examples|scripts)/",
        pathNot: "^(packages/(evm|stellar|circle)/|apps/[^/]+/test/|examples/)",
      },
      to: { path: "node_modules/.*(@stellar/stellar-sdk|@x402/evm|@x402/stellar)/" },
    },
    {
      name: "entry-points-only-from-outside",
      comment:
        "Apps, examples and root files may import a package's entry points (its root files), but nothing in its subfolders.",
      severity: "error",
      from: { pathNot: "^packages/" },
      to: { path: PACKAGE_INTERNALS },
    },
    {
      name: "entry-points-only-across-packages",
      comment:
        "A package's own files import each other freely, but reach another package only through its entry points.",
      severity: "error",
      from: { path: "^packages/([^/]+)/", pathNot: "^packages/[^/]+/tests/" },
      to: { path: PACKAGE_INTERNALS, pathNot: "^packages/$1/" },
    },
    {
      name: "tests-through-entry-points",
      comment:
        "A package's tests import entry points and their own fixtures, never a package's internals, not even their own.",
      severity: "error",
      from: { path: "^packages/([^/]+)/tests/" },
      to: { path: PACKAGE_INTERNALS, pathNot: "^packages/$1/tests/" },
    },
    {
      name: "tests-folder-is-private",
      comment: "Only a package's own tests may import from its tests folder.",
      severity: "error",
      from: { pathNot: "^packages/[^/]+/tests/" },
      to: { path: "^packages/[^/]+/tests/" },
    },
    {
      name: "no-circular",
      comment:
        "No dependency cycles, except through TanStack Router's generated routeTree.gen.ts (ADR 0012).",
      severity: "error",
      from: {},
      to: { circular: true, viaOnly: { pathNot: String.raw`/routeTree\.gen\.ts$` } },
    },
  ],
  options: {
    parser: "swc",
    doNotFollow: { path: "node_modules" },
    exclude: { path: String.raw`(^|/)(\.cloudflare|dist)/` },
    tsConfig: { fileName: "apps/app/tsconfig.json" },
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".js", ".jsx", ".json"],
    },
  },
};
