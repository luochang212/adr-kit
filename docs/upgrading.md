# Upgrading

ADR Kit is pre-stable and breaks on purpose: a release may change the record
format or the command surface, and nothing promises forward compatibility. The
[README](../README.md#stability) states the stance; this guide carries the
upgrade notes. Every change, breaking or not, is listed in the
[changelog](../CHANGELOG.md).

## The supported path

1. `npm install -g adr-kit` — install the latest release.
2. `adrkit update` — refresh the installed agent integrations.
3. `adrkit validate --all` — run in each repository; validation errors name
   what changed.

A migration is never assumed to exist. When a note below says to migrate
active records, do it where the change is mechanical and report a record the
migration cannot carry over instead of forcing a rewrite. Archived records
change only through a deliberate, explained commit.

## Upgrade notes

Newest first. Each note names what changed and what to do. A heading names the
decision behind the note where there is one; the changelog entries carry the
same numbers, so which release carried a note is looked up there.

### `paths` scopes reject shapes that never match a file

Validation now also rejects `paths` entries that can never match a repository
file: leading or trailing whitespace, doubled slashes (`src//core/**`), the
bare `.`, and a literal directory name such as `src` (use `src/**`; `**`
scopes the whole repository). Each entry used to validate and then silently
govern no file, which inverted `@adr` citation checks. Run
`adrkit validate --all` and rewrite what it reports; the migration is
mechanical.

### ADR 56: directory retrieval reads a directory as Git carries it

Where Git can describe the repository, `adrkit relevant <dir>` now searches
the files Git carries under that directory — tracked files plus untracked
files no ignore rule excludes — instead of walking the filesystem. This is the
corpus `--base`, `--staged`, and the citation scan already use, and the
output's first line says when a directory was read this way. A decision scoped
only to ignored paths therefore no longer matches a directory input; asking
for the file itself still matches. Without Git, or for a directory outside the
ADR root, the walk is unchanged.

### The citation scan reads more file types

`adrkit validate` and the pre-commit hook now also read citations in
Terraform, PowerShell, Dart, Lua, Gradle, Groovy, Clojure, Elixir, F#, VB, R,
Julia, Zig, Solidity, JSONC, and JSON5 files; `docs/cli.md` lists the complete
set. A stale `@adr N` citation in one of these files used to be invisible and
now fails validation — repoint or remove it.

### Validation and the lifecycle commands close the gaps a record could slip through

Four checks tighten. Each refusal is a state `adrkit validate` already failed
on, or one that silently lost something.

- `adrkit reject` refuses a proposal whose visible prose references a decision
  that does not exist, the same readiness gate `implement` applies. Such a
  rejection used to land and then fail `validate` and the pre-commit hook.
- `adrkit archive`, `supersede`, and `delete` refuse while a file the citation
  scan reads cannot be read, naming it. They used to pass over such a file, and
  a citation could hide behind the read error.
- A required section that holds only markup — an HTML tag or entity, a
  horizontal rule, a blockquote marker — now fails validation as empty. Run
  `adrkit validate --all`; such a section needs the author's substance, as the
  note on written consequences below requires.
- A `paths` entry starting with `./` now fails validation: `./src/**`
  validated and then never matched a repository-relative path. Write
  `src/**`.

Smaller fixes need no migration: an unreadable `adr/.decision-sequence` stops
number allocation instead of numbering from the surviving files, and a failed
journal append removes the record it had written; the atlas carries the prose
between a record's title and its first section and names the year when records
span more than one; a deliberation-tree marker parses the same in either order
(`[rejected] (recommended)`); record file names no longer end on the dash left
by the length cap.

### `adrkit update` removes the files of retired workflows

`adrkit update` now deletes the command file and the skill of the workflows an
earlier release installed and a later one retired (`adrkit-accept`,
`adrkit-decide`) in every target, and reports them. Those skills kept telling
agents to run commands that no longer exist. The retired command file and skill
are removed; any other file of yours in the same folder is kept.

### The adr/README.md template separates bookkeeping from retired guidance

The generated `adr/README.md` now states the two outcomes separately: a record
that never vetoed a change is bookkeeping and is deleted; a record that once
guided work and no longer does is archived, not deleted. It also says that
`adrkit delete` applies the same checks to an archived record. A copy that
still says to delete any record that vetoes nothing needs that paragraph
edited by hand.

### ADR 54–55: the recording guidance ends in a veto test and archived records become deletable

The shared recording guidance (refresh integrations with `adrkit update`)
now asks for the concrete future change a record would veto before one is
written: a reason that stops nothing a failing test or the compiler would
not stop anyway is taste or completion, not constraint, and is not
recorded, and user-ruled interface forms and interaction details stay
code-held (ADR 54).

`adrkit delete` now removes archived records under the same reference
checks as numbered ones, retiring the frozen-archive refusal the
checked-deletion note below documented (ADR 55): it refuses while a code citation, a `superseded-by`
field, or another record's prose still references the number, and the
pre-commit hook checks a staged archived deletion for stranded references
instead of failing it categorically. The `adr/README.md` template now
states the record-worthiness bar and names `adrkit delete` as the only
deletion path; a copy that still says the archive is never deleted needs
that paragraph edited by hand.
Stock recorded under an older bar can be regraded through the checked
path — the workflow guide names deletion as the below-line outcome — and
`adrkit list` and `adrkit status` report the inventory's reading cost.

### ADR 52: the AGENTS.md section is awareness-only, multilingual, and unmarked

The section your agent pastes into `AGENTS.md` no longer mandates reading:
it now names the tool, its entry commands (`adrkit list`, `adrkit show`,
`adrkit relevant`), and the record-worthiness criteria condensed — whether or
when an agent runs the commands is the agent's judgment. The template ships
in Chinese and English, translated from
the Chinese source; the `adrkit-init` skill carries both and asks for the one
matching the repository's language. The `<!-- adrkit: standing-orders <id>
-->` generation marker and its drift note are removed — markers left in your
`AGENTS.md` are inert HTML comments you can delete at will, and no command
compares your section against a template anymore. Template changes are
announced here and in the release notes instead (ADR 52). Refresh
integrations with `adrkit update`, then paste or keep the section as you like;
omitting it entirely is supported.

### ADR 51: the atlas theme default is Signal

Omitting `--theme` no longer rolls a weighted coin: it renders Signal
deterministically, so regenerating the same atlas keeps its theme. `--theme
random` stays as an opt-in feature and now rolls a fair 50/50 coin between
Folio and Signal once at generation. Workflows that relied on re-running
`adrkit atlas` to re-roll the theme must pass `--theme random` explicitly;
agent integrations installed before this release should be refreshed with
`adrkit update` so their guidance matches.

### ADR 49: the commit field is removed

Records no longer carry git provenance: `adrkit record` and `adrkit implement`
stop stamping `commit`, validation no longer checks its shape, and a record
still carrying the field reports `unknown front matter field "commit"`. Delete
the line from every record — the migration is mechanical and needs no author
judgment. Where a decision was recorded against is Git history's to tell: the
parent of the commit that added the record file names the same state. This
repository deliberately migrates archived front matter in the same change while
preserving archived bodies; use an explained migration commit for your archives
too.

### ADR 47–48: checked record deletion

`adrkit delete <name>` is the checked removal path for a record that should
never have existed. It refuses while code cites the record (`@adr N`) or
another record names the number in prose or `superseded-by`, and it never
deletes archived records (ADR 55, above, lifts that). Decision numbers now form an append-only journal at
`adr/.decision-sequence`: a removed number is never reallocated, so commit
that file together with the deletion. The pre-commit hook stopped failing
every staged deletion of a numbered decision — it fails only when the
deletion strands a citation or a record reference, and still fails any staged
deletion of an archived record or of a file a record's literal `paths` entry
names.

### Node.js floor raised to 24.22

The CLI now requires Node.js 24.22 or later, and `@types/node` follows the
same line. Node.js 22 has entered maintenance (its end-of-life is April 2027),
Node 24 is the active LTS line this project tracks, and CI verifies the floor
at 24.22.0 with Node 26 as the newest LTS. Upgrade Node.js before installing;
earlier Node.js lines are no longer supported.

### ADR 45: selective agent memory

Refresh skills with `adrkit update`, then reconcile your user-owned `AGENTS.md`
section against the current `adrkit-init` template before updating its marker.
Grilling no longer requires every settled choice to become a record: the same
information-value judgment now applies to direct capture and grilling. Preserve
a full session tree with a qualifying record, or summarize in conversation when
none qualifies. Existing records are not precedent for routine upgrade or visual
adjustment records. No record format migration or automatic retirement is added;
review burdensome records with their owner rather than deleting or archiving them
without authorization. See [when to record](workflow.md#when-to-record).

### show omits deliberation

`adrkit show <name>` now omits the optional `## Deliberation` section while retaining the rest of the record. Read the file at the printed source path for the original deliberation. Scripts that need the complete source must read that file instead of capturing `show`. Records and atlas rendering need no migration.

### ADR 44: descriptions replace tags

Remove `tags` from every record and write a non-empty single-line `description` explaining the subject and circumstances in which it should be read. Titles name the choice; descriptions help select records. Fresh templates leave the field blank and fail validation until it is authored. Existing labels cannot reliably supply a description, so an upgrade needs author judgment; report records whose applicability cannot be established. This repository deliberately migrates archived front matter in the same change while preserving archived bodies; use an explained migration commit for your archives too.

Remove `--tag` from map commands. The option has no replacement filter or alias. Current decisions share one accent and archived decisions retain gray dashed styling and explicit lifecycle text. Relationships, dates, sources and full archived bodies remain available. Refresh integrations with `adrkit update`, then run `adrkit validate --all`.

### path scope correction

`paths` entries may no longer end with `/`. A scope such as `src/` validated
but could never match a file, so validation now rejects it; write `src/**` to
scope a directory. The
atlas title, Chinese map labels, completion, and config output fixes need no
migration.

### Validation requires written consequences, acceptance criteria, and risks

Validation tightened: `Consequences` must contain written content in
implemented and archived decisions, and proposals must also fill
`Acceptance criteria` and `Risks`. Empty headings, HTML comments, and fenced
examples do not satisfy these requirements. Run `adrkit validate --all` and
have the author supply the missing substance; this is not a mechanical
migration, and placeholder prose is not a remedy. Explain any archived edits
in their commit. Rejecting a proposal still requires only its problem,
proposal, alternatives, and a reason; an abandoned implementation plan need
not be completed.

### ADR 33, 36: visualization consolidated

`adrkit atlas` is the one visualization command: `adrkit atlas` writes the
full atlas, `--map` selects the decision map, and `--record <N>` renders one
decision's deliberation tree. Trees default to HTML and support
`--format html`; `--diagram` is removed, `adrkit graph` and `adrkit tree`
are gone, extra positional arguments to `atlas` are rejected, and map exports
in any format must explicitly add `--map`.

### Package, command, and runtime

The npm package is `adr-kit` and the CLI is `adrkit` (there is no `adrkit`
package on npm). The CLI requires Node.js 24.22 or later; earlier Node.js
lines are no longer supported.

### CLI strictness

Every command rejects extra positional arguments instead of ignoring them,
except that `record`, `propose`, and `note` join unquoted shell words into
one title or text. `validate` takes either a record name or `--all`, not
both.

### Archived manifest (0.23.0 and earlier)

An `adr/archived/MANIFEST.json` written by 0.23.0 or earlier is no longer
read; delete it.
