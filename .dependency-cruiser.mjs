const PACKAGE_INTERNALS = String.raw`^packages/[^/]+/[^/]+/`;

export default {
  forbidden: [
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
