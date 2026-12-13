---
status: implemented
date: 2026-12-13
description: "Read when changing how adrkit relevant acquires a directory's files, or defining which files a repository-wide scan reads."
raised-by: agent
decided-by: human
created: 2026-12-13
paths:
  - src/core/relevant.ts
  - src/commands/relevant.ts
---

# ADR: 56 Read directory scope retrieval as Git carries the repository

## Problem

ADR 23 gave directory retrieval a fixed walk: every file under the directory,
skipping only `.git` and `node_modules`, capped per directory. ADR 46 later
defined the repository for citation validation as what Git carries — tracked
files plus untracked files no ignore rule excludes — because an ignored build
output or a local archive is not part of what anyone checks out. After that,
two reads of the whole repository disagreed about what the repository is.

The disagreement is not only inconsistent; it fails in use. Running
`adrkit relevant .` in adr-kit's own repository exited non-zero with a
truncated search: ignored build output and a local archive held more files
than the budget allows, and they spent it before the source tree was reached.
Asking which decisions govern a project is the commonest way to use the
command, and it returned a partial answer on a healthy repository while the
citation scan read the same tree without trouble (reproduced in
`docs/reviews/2026-12-13-worth-fix.md`).

## Decision

Where Git can describe the repository, an explicit directory input to
`adrkit relevant` is read as Git carries it: tracked files plus untracked
files no ignore rule excludes, under that directory. That is the corpus
`--base` and `--staged` already compare and the citation scan already reads,
so the three agree on what the repository is.

- The per-directory budget and its diagnostic are unchanged; they now count
  what Git carries. A truncated search still returns the matches found, names
  the truncation, and exits non-zero.
- A directory outside the ADR root is absent from that listing, and a tree
  without Git has none. Both are walked as before, with the `.git` and
  `node_modules` exclusions.
- An explicit file path is unchanged: it remains a planned-file query whether
  or not Git ignores it.
- The output's first line names the corpus whenever a directory was read this
  way, so an empty result over an ignored directory is not mistaken for an
  exhaustive search.

ADR 23's "known exclusions" therefore mean Git's ignore rules where Git
exists and the two named folders where it does not. ADR 46's definition of the
repository is extended from citation validation to scope retrieval; citation
validation itself is unchanged.

## Alternatives considered

- **Keep the walk and let callers narrow the path**: pushes a cost onto every
  caller that the tool can remove once, and leaves the repository-root query —
  the common one — failing on any repository with sizable ignored output.
- **Add more hard-coded exclusions (`dist`, `build`, `coverage`, …)**: the
  citation scan's folder list shows where that ends — a list of guesses that
  each repository's own `.gitignore` already states exactly, and that is
  wrong for a repository that tracks what another one ignores.
- **Walk the filesystem and apply `.gitignore` by parsing the rules**: a
  second, partial implementation of Git's matching (negations, nested rule
  files, per-directory patterns), when `git ls-files` already answers the
  question.
- **Fail or warn when a directory cannot be read through Git**: without Git
  there is nothing for the walk to be incomplete against; it is the whole
  tree, so it stays the reader there.

## Consequences

`adrkit relevant <dir>` now matches what the rest of the repository sees:
`adrkit relevant .` completes in adr-kit's own repository, and a decision
scoped to ignored output no longer surfaces for a directory that Git does not
carry.

### Verification

`test/relevant.test.ts` covers the contract: a Git-described repository
returns the untracked-but-not-ignored file and not the ignored one, prints the
corpus line, and still answers an explicit path into the ignored directory;
the budget truncates Git's listing at the same limit with the same diagnostic;
a tree without Git keeps matching its ignored-pattern directory and prints no
corpus line; a directory outside the ADR root is still walked. The earlier
walk tests — truncation, an unreadable directory, a planned missing path —
run without Git and so cover the fallback.

### Trade-offs

- A decision scoped only to ignored paths no longer matches a directory input
  in a Git repository. Asking for the file itself still matches it, which is
  what `--base` and `--staged` already do.
- The first directory input of a query costs two Git invocations, however
  small the directory; plain-file inputs never pay it.
- A tracked file deleted from the working tree but not yet staged is still
  listed, so it still matches. Retrieval treats it as the planned file a
  missing explicit path already is.
