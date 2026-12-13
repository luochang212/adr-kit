---
"adr-kit": minor
---

Worth-fix round following the 2026-12-13 whole-repository review:

- `adrkit relevant <dir>` reads a directory as Git carries it — tracked files
  plus untracked files no ignore rule excludes — the corpus `--base`,
  `--staged`, and the citation scan already use. Without Git, or for a
  directory outside the ADR root, the filesystem walk is unchanged, and the
  output names the corpus when Git supplied it (ADR 56). Breaking for a
  decision scoped only to an ignored path asked for as a directory; asking
  for the file itself still matches.
- Validation reads a required section holding only markup as empty and rejects
  a `paths` entry starting with `./`; the citation scan also reads common
  infrastructure, script, and commented-configuration file types. Breaking
  for records with such a section or path, and for stale citations in those
  file types: run `adrkit validate --all` and fix what it reports.
- `adrkit reject` checks body references before writing; `archive`,
  `supersede`, and `delete` refuse while a scanned file cannot be read. An
  unreadable `adr/.decision-sequence` refuses allocation, and a failed
  journal append removes the record it just wrote.
- `adrkit update` removes the command file and skill of the retired
  `adrkit-accept` and `adrkit-decide` workflows and reports them, keeping a
  user's own file under the same name.
- Smaller fixes: deliberation markers parse in either order, the atlas keeps
  the prose before a record's first section and names the year when records
  span more than one, the map page title no longer repeats "decision map",
  record file names no longer end on a dash, and the deliberation-tree error
  names the layout to write.
- The generated `adr/README` separates bookkeeping from retired guidance.
