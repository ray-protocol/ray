---
name: functional-typescript
description: Pragmatic functional TypeScript with `better-result`, without fp-ts, Effect or ramda. Use when writing, refactoring or reviewing TypeScript domain logic, data pipelines or error handling, or when asked to sweep a codebase into this style.
---

# Functional TypeScript

Write TypeScript as a **functional core inside an imperative shell**: pure functions over readonly data in the core, I/O at the edges, and failure returned as a `Result` from `better-result`. Native language features carry everything else. Worked examples for every rule are in [`references/patterns.md`](references/patterns.md).

## Rules

1. **Immutable data.** Type data with `readonly` fields, `ReadonlyArray<T>` and `Readonly<T>`. Make changes with spread, `.map`, `.filter`, `.flatMap`, `.toSorted`, `.toReversed`, `.with` and `Object.fromEntries`, so inputs keep their value after a call. Mutation stays **local**: a `let` or a loop whose state never leaves the function is fine when it reads more clearly than a `reduce`, such as a character scanner.
2. **Errors are values.** A function that can fail on a recoverable condition returns `Result<T, E>`, where `E` is a union of `TaggedError` classes, one per distinct failure. Wrap throwing APIs (`JSON.parse`, `fetch`, SDK calls) in `Result.try` or `Result.tryPromise` where they are called, with a `catch` that maps the cause to a tagged error. A broken invariant is a defect: call `panic(message, cause)`.
3. **Functional core, imperative shell.** Core functions are deterministic: output depends only on input, with no I/O, no `Date.now()`, no `Math.random()` and no `process.env`. The shell reads the world, calls the core, and writes the result. Pass effects into the core as arguments or one `deps` record.
4. **Impossible states are unrepresentable.** Model exclusive states as a discriminated union on `status` or `_tag`. Check exhaustiveness with a `default` branch that assigns the value to `never`, or with `.match()` on a `TaggedError` union.
5. **Flat composition.** Name small pure functions and chain them with `.map`, `.mapError`, `.andThen`, `.andThenAsync` and `.match`. Use `Result.gen` when three or more fallible steps run in sequence. Return early instead of nesting `if`/`else` or ternaries.
6. **Narrow types by evidence.** Use type guards (`value is T`), parsers that return `Result`, and `unknown` for untrusted input, so `as` casts and `!` assertions are unnecessary.
7. **Plain functions and records.** Export functions. A `class` appears only to declare a `TaggedError`.

`better-result` is the only functional dependency. Optional values are `T | undefined`; async failure is `Promise<Result<T, E>>`.

## Applying the style to existing code

When asked to sweep a path or package into this style, work one module at a time.

### 1. Scope

Take the paths the user names. If none are named, ask. Read the repository's agent instructions and its check and test commands. Confirm `better-result` is installed, adding it with the repository's package manager if the user agrees, and read its installed types (`node_modules/better-result/dist/index.d.mts`) before relying on an API in this skill.

**Done when** the modules in scope, the commands that verify them, and the installed `better-result` version are known.

### 2. Survey

For each module in scope, record every place that breaks a rule: `file:line`, the rule number, and the fix. Mark each fix that changes a public signature (a `throw` that becomes a `Result`, a class that becomes functions) as **breaking**, and list its callers and tests.

**Done when** every module in scope has been read and every finding is in the table.

### 3. Confirm breaking changes

Show the table. Non-breaking fixes go ahead. A breaking fix goes ahead only when the user approves it, since it changes what callers must handle. For a repository-wide move from exceptions to `Result`, hand over to the `adopt-better-result` skill, which audits failure paths and boundaries in depth.

**Done when** each finding is approved, deferred, or dropped.

### 4. Refactor

Change one module at a time, in dependency order (leaves first). Change a module's callers and tests in the same step as the module, so the code compiles and passes after each module. Tests assert on `Result` values: `isOk()` with `.value`, or `isErr()` with the error's `_tag` and fields.

**Done when** every approved finding is fixed and the repository's checks and tests pass after the last module.

### 5. Report

Give the survey table with the outcome for each finding (fixed, deferred, or dropped, with the reason) and the commands that passed.
