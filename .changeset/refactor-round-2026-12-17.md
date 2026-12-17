---
"adr-kit": minor
---

Internal simplification round plus one creation-time guard:

- `adrkit propose` and `adrkit record` now reject a title that starts with a
  decision number (such as `1 Use SQLite`) or is empty: ADR Kit assigns
  decision numbers itself, and the CLI layer already required a title. The
  parse-time empty-title rejection is unchanged.
- The record inventory scan, the corrupt-sibling fallback for lookups, the
  staged promotion/rejection completion, and the CLI dispatch were
  consolidated (about 430 lines removed). Command names, options, output, and
  exit codes are unchanged.
- The example atlas shipped by `adrkit init/update` fixes the Signal hero
  dial clipping on wide displays and carries the skewed equalizer home mark
  described in the 0.41.0 notes.
