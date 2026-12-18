---
name: functional-typescript
description: Pragmatic functional TypeScript with `better-result`, without fp-ts, Effect or ramda. Use when writing, refactoring or reviewing TypeScript domain logic, data pipelines or error handling, or when asked to sweep a codebase into this style.
---

# Functional TypeScript

Write TypeScript as a **functional core inside an imperative shell**: pure functions over readonly data in the core, I/O at the edges, and failure returned as a `Result` from `better-result`. Native language features carry everything else. Worked examples for every rule are in [`references/patterns.md`](references/patterns.md). Oxlint enforces rules 1, 2, 4, 6 and 7, and the clock, randomness and environment part of rule 3; [`references/lint.md`](references/lint.md) maps each rule to its lint rules and installs them.

## Rules

1. **Immutable data.** Type data with `readonly` fields, `ReadonlyArray<T>` and `Readonly<T>`. Make changes with spread, `.map`, `.filter`, `.flatMap`, `.toSorted`, `.toReversed`, `.with` and `Object.fromEntries`, so inputs keep their value after a call. Mutation stays **local**: a `let` or a loop whose state never leaves the function is fine when it reads more clearly than a `reduce`, such as a character scanner.
2. **Errors are values.** A function that can fail on a recoverable condition returns `Result<T, E>`, where `E` is a union of `TaggedError` classes. Wrap throwing APIs (`JSON.parse`, `fetch`, SDK calls) in `Result.try` or `Result.tryPromise` where they are called. The `adopt-better-result` skill owns the detail: how to name and fill a tagged error, recoverable failure versus defect (`panic`), user-safe messages, and codecs at serialized boundaries. Read its `references/tagged-errors.md` before designing a new error, and `references/result-boundaries.md` before a `Result` crosses a process or network boundary.
3. **Functional core, imperative shell.** Core functions are deterministic: output depends only on input, with no I/O, no `Date.now()`, no `Math.random()` and no `process.env`. The shell reads the world, calls the core, and writes the result. Pass effects into the core as arguments or one `deps` record.
4. **Impossible states are unrepresentable.** Model exclusive states as a discriminated union on `status` or `_tag`. Check exhaustiveness with a `default` branch that assigns the value to `never`, or with `.match()` on a `TaggedError` union.
5. **Flat composition.** Name small pure functions and chain them with `.map`, `.mapError`, `.andThen`, `.andThenAsync` and `.match`. Use `Result.gen` when three or more fallible steps run in sequence. Return early instead of nesting `if`/`else` or ternaries.
6. **Narrow types by evidence.** Use type guards (`value is T`), parsers that return `Result`, and `unknown` for untrusted input, so `as` casts and `!` assertions are unnecessary.
7. **Plain functions and records.** Export functions. A `class` appears only to declare a `TaggedError`.

`better-result` is the only functional dependency. Optional values are `T | undefined`; async failure is `Promise<Result<T, E>>`.

## Applying the style to existing code

When asked to sweep a path or package into this style, work one module at a time. This skill moves code onto rules 1 and 3 to 7. Moving code from exceptions to `Result` (rule 2) changes what every caller must handle, so it goes through `adopt-better-result`, one approved vertical slice at a time.

### 1. Scope

Take the paths the user names. If none are named, ask. Read the repository's agent instructions and its check and test commands. Confirm `better-result` is installed, adding it with the repository's package manager if the user agrees, and read its installed types (`node_modules/better-result/dist/index.d.mts`) before relying on an API in this skill.

If the repository lints with Oxlint and lacks the rules in `references/lint.md`, propose installing them, with the paths that can't comply yet listed in overrides as that file describes.

**Done when** the modules in scope, the commands that verify them, the installed `better-result` version, and whether the lint rules are installed are known.

### 2. Survey

For each module in scope, record every place that breaks a rule: `file:line`, the rule number, and the fix. Start from the lint output, with the overrides for the module removed, then read the module for rule 5 and for the core/shell split of rule 3, which no lint rule checks. Mark each fix that changes a public signature (a class that becomes functions, a mutated argument that becomes a returned value) as **breaking**, and list its callers and tests.

Record rule 2 findings (`throw`, `try`/`catch`, failure sentinels such as `null` or `false`) in the same table, with the failure source and its nearest handling boundary. They become slices for `adopt-better-result`, not fixes in this sweep.

**Done when** every module in scope has been read and every finding is in the table.

### 3. Confirm breaking changes

Show the table. Non-breaking fixes go ahead. A breaking fix goes ahead only when the user approves it, since it changes what callers must handle.

For the rule 2 findings, propose slices, each one failure source through its callers to a handling boundary. If they span more than a few modules, propose running `adopt-better-result`'s audit branch instead, which maps every failure path first.

**Done when** each finding is approved, deferred, or dropped, and each rule 2 finding belongs to a proposed slice or to the audit.

### 4. Refactor

Change one module at a time, in dependency order (leaves first). Change a module's callers and tests in the same step as the module, so the code compiles and passes after each module.

Then run each approved rule 2 slice through `adopt-better-result`'s named-slice branch, which writes the characterization tests, migrates the path inside-out and verifies it. Tests assert on `Result` values: `isOk()` with `.value`, or `isErr()` with the error's `_tag` and fields.

Remove each fixed module from the lint overrides as it complies, so the rules guard it from then on.

**Done when** every approved finding and slice is done, no override names a module that complies, and the repository's checks and tests pass after the last one.

### 5. Report

Give the survey table with the outcome for each finding (fixed, deferred, or dropped, with the reason), the rule 2 slices done and still open, and the commands that passed.
