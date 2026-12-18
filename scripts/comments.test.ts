import { describe, expect, it } from "vite-plus/test";
import { findComments, ratchet } from "./comments.ts";

const lines = (path: string, source: string) =>
  (findComments(path, source) ?? []).map((c) => c.line);

describe("findComments", () => {
  it("finds TypeScript line and block comments, one entry per line", () => {
    const source = [
      "/**",
      " * Doc.",
      " */",
      "const a = 1; // trailing",
      "// own line",
      "const b = 2;",
    ].join("\n");

    const comments = findComments("a.ts", source) ?? [];

    expect(comments.map((c) => c.line)).toStrictEqual([1, 2, 3, 4, 5]);
    expect(comments.map((c) => c.fullLine)).toStrictEqual([true, true, true, false, true]);
    expect(comments[3]?.text).toBe("// trailing");
  });

  it("ignores comment markers inside TypeScript strings, templates and regexes", () => {
    const source = [
      'const url = "https://example.com";',
      "const s = 'a // b /* c';",
      "const t = `x ${'//'} // y ${`/*`}`;",
      String.raw`const r = /\/\/"/;`,
      "const d = 4 / 2; // real",
    ].join("\n");

    expect(lines("a.ts", source)).toStrictEqual([5]);
  });

  it("handles Rust doc comments, nested block comments, lifetimes, chars and raw strings", () => {
    const source = [
      "//! crate",
      "/// item",
      "/* a /* nested */ still */ fn f<'a>(x: &'a str) -> char { '\"' }",
      'let s = r##"// not a "# comment"##;',
      'let b = br"/* nope */";',
      String.raw`let c = '\'';`,
    ].join("\n");

    expect(lines("lib.rs", source)).toStrictEqual([1, 2, 3]);
  });

  it("allows the Solidity SPDX line and counts lint suppressions", () => {
    const source = [
      "// SPDX-License-Identifier: MIT",
      "pragma solidity 0.8.39;",
      'bytes constant X = hex"2f2f";',
      'string constant Y = "//";',
      "// forge-lint: disable-next-line(unsafe-typecast)",
    ].join("\n");

    expect(lines("A.sol", source)).toStrictEqual([5]);
  });

  it("finds TOML comments outside strings", () => {
    const source = ["# head", 'a = "x#y" # tail', "b = '#'", 'c = """', "# inside", '"""'].join(
      "\n",
    );

    expect(lines("foundry.toml", source)).toStrictEqual([1, 2]);
  });

  it("finds YAML comments but allows the version note on a SHA-pinned action", () => {
    const source = [
      "# head",
      "steps:",
      "  - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1",
      "  - name: a#b",
      '    run: echo "a # b" # tail',
      "  - name: Don't stop # tail",
    ].join("\n");

    expect(lines("ci.yml", source)).toStrictEqual([1, 5, 6]);
  });

  it("returns undefined for a file type it doesn't lint", () => {
    expect(findComments("README.md", "# Title")).toBe(undefined);
  });
});

describe("ratchet", () => {
  it("flags a file whose comments grew, including a new file", () => {
    const result = ratchet({ "a.ts": 3, "new.ts": 1, "same.ts": 2 }, { "a.ts": 2, "same.ts": 2 });

    expect(result.grown).toStrictEqual([
      { path: "a.ts", now: 3, allowed: 2 },
      { path: "new.ts", now: 1, allowed: 0 },
    ]);
    expect(result.shrunk).toStrictEqual([]);
  });

  it("flags a file whose comments shrank or that is gone, so the baseline is tightened", () => {
    const result = ratchet({ "a.ts": 1 }, { "a.ts": 2, "gone.ts": 4 });

    expect(result.grown).toStrictEqual([]);
    expect(result.shrunk).toStrictEqual([
      { path: "a.ts", now: 1, allowed: 2 },
      { path: "gone.ts", now: 0, allowed: 4 },
    ]);
    expect(result.tightened).toStrictEqual({ "a.ts": 1 });
  });

  it("never raises the baseline when tightening", () => {
    const result = ratchet({ "a.ts": 5, "b.ts": 0 }, { "a.ts": 2, "b.ts": 1 });

    expect(result.tightened).toStrictEqual({ "a.ts": 2 });
  });
});
