---
name: delete-comment
description: "Sort the code comments in part of the repo into Tautology, Stale, Excuse or Decision Record, act on each, and tighten the comment ratchet."
disable-model-invocation: true
---

Ray's code has no comments. This skill clears the comments that are already there, one part of the repo at a time, and the ratchet in `comment-baseline.json` locks in each deletion.

## 1. List

The scope is the paths the user names. If they name none, ask. Then run:

- `npm run -s lint:comments -- --list <path>...` to list every comment line in scope.
- `npm run -s lint:comments -- --report` to get the "before" total.

Group the lines into comments: a block, or a run of adjacent line comments, is one comment.

Done when every listed line belongs to a comment on your list.

## 2. Sort

Read the code around each comment, then give it exactly one category:

- **Tautology**: says what the code, a name, a type or a test already shows, or copies a doc that already holds the same meaning (`AGENTS.md`, `docs/ray.md`, an ADR). It is still a Tautology if a better name or a labelled test case would carry its meaning: rename first, then delete.
- **Stale**: describes code, behaviour or plans that are no longer true.
- **Excuse**: makes a shortcut look acceptable. Examples: a value kept in sync by hand, a lint suppression, a TODO, a stub, a workaround. Left in place, the comment lets the shortcut spread.
- **Decision Record**: a non-obvious choice, with a reason that names and tests can't carry. It must pass the ADR bar in `.agents/skills/domain-modeling/ADR-FORMAT.md`. If it fails the bar, it is a Tautology or Stale.

A lint suppression is the code part of an Excuse, and it stays until its issue is fixed. The checker already allows `SPDX-License-Identifier` lines and the version note on a SHA-pinned action.

Done when every comment has one category and a one-line reason in a table.

## 3. Act

- **Tautology or Stale:** delete it. If the meaning would be lost, rename or label first.
- **Excuse:** delete the comment, but keep any directive the build needs. File an issue as in `docs/agents/issue-tracker.md`, labelled `needs-triage`, that quotes the comment, names the shortcut and says what done looks like. If an open issue already covers the shortcut, comment on that issue instead.
- **Decision Record:** move it into `docs/adr/`. Extend the ADR that already covers the decision, or write a new one in ADR-FORMAT. Put several comments about one decision into one ADR. Then delete the comment.

## 4. Ratchet

1. Run the checks and tests of every language you touched, as the jobs in `.github/workflows/ci.yml` do.
2. Run `npm run lint:comments -- --update`, then `npm run lint:comments` until it passes.
3. Commit the code, the ADRs and `comment-baseline.json` together.

Done when every CI check passes locally and the baseline total is lower than before.

## 5. Report

Give:

- The table from step 2, with the action taken for each comment: deleted, the ADR path, or the issue link.
- The lines shed, from the `--report` totals before and after.
