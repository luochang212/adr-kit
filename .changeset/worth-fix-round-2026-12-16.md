---
"adr-kit": minor
---

Worth-fix round following the 2026-12-16 whole-repository review (A-tier fixes):

- The atlas reader resolves Markdown links in record prose against the
  record's pinned source URL; code spans stay text, unsafe targets are
  dropped, and records without a pinned source keep links inert. Signal's
  sticky chapter bar guards its backdrop blur for reduced transparency,
  clears AA contrast for chapter numbers, and switches to a scrolling link
  row below 1000px.
- Validation rejects `paths` entries that can never match a file: leading or
  trailing whitespace, doubled slashes (`src//core/**`), the bare `.`, and a
  literal directory name such as `src` (write `src/**`; `**` scopes the whole
  repository). Breaking for records carrying those shapes — run
  `adrkit validate --all` and rewrite what it reports.
- `adrkit hook run` says so when `adr/config.yaml` is missing instead of
  silently skipping the record checks.
- Records saved with a UTF-8 BOM parse instead of failing every command that
  reads the record tree.
- The Save-as-image export stamps its file name and footer with the local
  calendar date, matching record dates.
- Validation no longer enforces a format for `### Later changes` entries: any
  Markdown is accepted (the `**Amended by ADR N:**` opener remains a
  documented convention, not a check).
- `adrkit completion fish` offers command names only in the subcommand
  position.
- The site build imports the CLI's repository URL normalization instead of a
  drifting copy.
- Smaller fixes: the Chinese atlas density note is singular for one record,
  and the docs describe the retired-workflow cleanup accurately.
