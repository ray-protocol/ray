import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findComments, ratchet } from "./comments.ts";

const lines = (path: string, source: string) => (findComments(path, source) ?? []).map((c) => c.line);

describe("findComments", () => {
  it("finds TypeScript line and block comments, one entry per line", () => {
    const source = ['/**', ' * Doc.', ' */', 'const a = 1; // trailing', '// own line', 'const b = 2;'].join("\n");

    const comments = findComments("a.ts", source) ?? [];

    assert.deepEqual(comments.map((c) => c.line), [1, 2, 3, 4, 5]);
    assert.deepEqual(comments.map((c) => c.fullLine), [true, true, true, false, true]);
    assert.equal(comments[3]?.text, "// trailing");
  });

  it("ignores comment markers inside TypeScript strings, templates and regexes", () => {
    const source = [
      'const url = "https://example.com";',
      "const s = 'a // b /* c';",
      "const t = `x ${'//'} // y ${`/*`}`;",
      "const r = /\\/\\/\"/;",
      "const d = 4 / 2; // real",
    ].join("\n");

    assert.deepEqual(lines("a.ts", source), [5]);
  });

  it("handles Rust doc comments, nested block comments, lifetimes, chars and raw strings", () => {
    const source = [
      "//! crate",
      "/// item",
      "/* a /* nested */ still */ fn f<'a>(x: &'a str) -> char { '\"' }",
      'let s = r##"// not a "# comment"##;',
      "let b = br\"/* nope */\";",
      "let c = '\\'';",
    ].join("\n");

    assert.deepEqual(lines("lib.rs", source), [1, 2, 3]);
  });

  it("allows the Solidity SPDX line and counts lint suppressions", () => {
    const source = [
      "// SPDX-License-Identifier: MIT",
      "pragma solidity 0.8.39;",
      'bytes constant X = hex"2f2f";',
      'string constant Y = "//";',
      "// forge-lint: disable-next-line(unsafe-typecast)",
    ].join("\n");

    assert.deepEqual(lines("A.sol", source), [5]);
  });

  it("finds TOML comments outside strings", () => {
    const source = ['# head', 'a = "x#y" # tail', "b = '#'", 'c = """', "# inside", '"""'].join("\n");

    assert.deepEqual(lines("foundry.toml", source), [1, 2]);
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

    assert.deepEqual(lines("ci.yml", source), [1, 5, 6]);
  });

  it("returns undefined for a file type it doesn't lint", () => {
    assert.equal(findComments("README.md", "# Title"), undefined);
  });
});

describe("ratchet", () => {
  it("flags a file whose comments grew, including a new file", () => {
    const result = ratchet({ "a.ts": 3, "new.ts": 1, "same.ts": 2 }, { "a.ts": 2, "same.ts": 2 });

    assert.deepEqual(result.grown, [
      { path: "a.ts", now: 3, allowed: 2 },
      { path: "new.ts", now: 1, allowed: 0 },
    ]);
    assert.deepEqual(result.shrunk, []);
  });

  it("flags a file whose comments shrank or that is gone, so the baseline is tightened", () => {
    const result = ratchet({ "a.ts": 1 }, { "a.ts": 2, "gone.ts": 4 });

    assert.deepEqual(result.grown, []);
    assert.deepEqual(result.shrunk, [
      { path: "a.ts", now: 1, allowed: 2 },
      { path: "gone.ts", now: 0, allowed: 4 },
    ]);
    assert.deepEqual(result.tightened, { "a.ts": 1 });
  });

  it("never raises the baseline when tightening", () => {
    const result = ratchet({ "a.ts": 5, "b.ts": 0 }, { "a.ts": 2, "b.ts": 1 });

    assert.deepEqual(result.tightened, { "a.ts": 2 });
  });
});
