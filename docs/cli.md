# CLI reference

Run from anywhere inside a project; ADR Kit discovers the nearest `adr/`.
Records live in `proposed/`, `implemented/`, `rejected/`, and `archived/`.
The npm package is `adr-kit`; the command it installs is `adrkit`.

Use `adrkit init` for a new project and `adrkit update` when an initialized
project needs its integrations refreshed. `update` also removes the files of
workflows that earlier releases installed and later retired (`adrkit-accept`,
`adrkit-decide`) and reports them; a file of your own under the same name is
kept. `adrkit instructions` also offers to
add the awareness section to `AGENTS.md` — in Chinese or English — when
integrations are installed but `AGENTS.md` does not mention `adrkit`; an
explicit `--tools none` opt-out stays quiet. The CLI never rewrites
`AGENTS.md`.

| Command | Purpose |
| --- | --- |
| `adrkit init [path] [--tools <list>] [--workflows <list>]` | Create four lifecycle directories, config, README, and integrations |
| `adrkit propose <title>` | Create dated, unnumbered unshipped proposal |
| `adrkit note <text>` | Append a timestamped one-line decision note to `adr/notes.md`; outside the lifecycle, ignored by validation, counted by `list` and `instructions` |
| `adrkit implement <name> --raised-by <human\|agent> --decided-by <human\|agent>` | Promote a shipped proposal; assign stable ADR number |
| `adrkit record <title> --raised-by <human\|agent> --decided-by <human\|agent>` | Record an already-shipped choice |
| `adrkit reject <name> --reason <text>` | Record a declined proposal's anti-pattern in `rejected/` |
| `adrkit archive <name> --reason <text>` | Retire implemented guidance to `archived/` |
| `adrkit supersede <old> --by <new>` | Replace and archive a fully superseded implemented decision |
| `adrkit delete <name>` | Remove a record that should never have existed; refuses while code cites it or other records reference it, and applies the same checks to an archived record |
| `adrkit list` | List records grouped by lifecycle |
| `adrkit relevant [<path>... | --base <git-ref> | --staged]` | Retrieve scoped records for explicit paths, an exact base-to-working-tree change, or staged files; input modes are exclusive |
| `adrkit show <name>` | Show a record's main content, omitting `## Deliberation`, by title, filename, slug, or ADR number |
| `adrkit status` | Count lifecycle folders and report validity |
| `adrkit instructions` | Show pending proposals and the next valid action |
| `adrkit validate [<name> \| --all]` | Validate one record, or the whole repository with its closed lifecycle inventory; a name and `--all` are exclusive |
| `adrkit update [--tools <list>] [--workflows <list>]` | Refresh installed agent integrations |
| `adrkit config` | Show current config |
| `adrkit hook <install\|uninstall\|run>` | Install, remove, or run the managed pre-commit check: fail on invalid staged records and citations, on a staged deletion that strands a decision's references — archived records included — on one that strands a record's literal `paths` entry, then show which active decisions govern the staged files |
| `adrkit atlas [--out <path>] [--map \| --record <name>] [--lang <en\|zh>] [--theme <folio\|signal\|random>] [--format <mermaid\|dot\|text\|html>] [--formal-only]` | Write the decision atlas; no flags writes the full atlas (English chrome by default, `--lang zh` for Chinese), `--record` is one deliberation tree, and `--map` selects the decision map. `--format` sets the selected object's format; the full atlas supports only HTML |
| `adrkit completion <bash\|zsh\|fish>` | Print shell completion |
| `adrkit version` | Print version |
| `adrkit help` | Print help |

The full atlas offers two independent themes: **Folio** uses warm paper and editorial typography; **Signal** uses dark surfaces, cyan accents and a compact layout. An AI can choose `--theme folio` or `--theme signal`; omitting `--theme` renders Signal, and `--theme random` rolls a fair 50/50 coin between the two once at generation. The HTML keeps that theme across reloads, with no system appearance detection or theme switch. `--theme` applies only to the full atlas, not `--map` or `--record`.

For a new atlas without a clear visual preference, the agent omits `--theme` and proceeds without asking the user to choose. Honor explicit theme or visual requests; when updating an existing file, preserve its selected theme unless the user requests a change or a fresh random choice. Do not infer style from the operating system or project category.

`adrkit atlas --format html --out adr.html` writes the full atlas, just like
omitting `--format`. To generate only the decision map, use
`adrkit atlas --map --out map.html` (HTML by default), or add
`--format mermaid|dot|text|html`. The `--formal-only` filter requires `--map`; `--map` and `--record` are mutually exclusive. `--lang`
applies to the full atlas, including explicit `--format html`.

A non-HTML format selects no object by itself: without an explicit `--map` or
`--record` it fails with a hint. HTML without `--map` generates the full atlas.

All three objects default to HTML. `atlas --record <name>` and
`atlas --record <name> --format html` produce the same deliberation tree;
`--format mermaid|text` exports its source. The old `--diagram` flag is removed.
Positional arguments are rejected; use `--record <name>` for a record.
With `--out`, the receipt names the object, format, and absolute destination,
for example `wrote deliberation tree (html) to /path/tree.html`.
Without `--out`, stdout contains only the artifact.

`-h, --help` prints help; `-V, --version` prints the version. Unsupported
options fail rather than being ignored. Positional arguments follow each
command's synopsis: `record`, `propose`, and `note` join unquoted shell words
into one title or text, so quoting is optional, and a record title must stay on
one line; every other command takes at most the positional arguments its
synopsis shows, and extras fail rather than being ignored. Command output and error messages are English only; `--lang`
affects only the atlas page. `--raised-by` says who introduced
a shipped choice; `--decided-by` says whose judgment settled it. Both are
declarations, not CLI inferences. `--reason` is required for rejection and
archival. The CLI cannot verify that code shipped or another authoritative
owner exists. `--tools claude` adds `.claude/` copies alongside the default
`.agents/`; `--tools none` installs no integrations.

`reject` validates the rejection's problem, proposal, and alternatives; it
requires a reason but does not require an abandoned proposal's acceptance
criteria or risks to be finished. Existing notes in those sections are kept.
It applies the body-reference rule below as well and refuses a proposal whose
prose names a decision that does not exist, so the rejection it writes passes
`validate`. When another record in the tree fails to parse, the move still
proceeds and its output says that body references were not checked.

Repository-wide validation also checks `@adr <number>` citations in code and
configuration files. The scan reads the files Git carries — tracked files plus
untracked files no ignore rule excludes — and walks the directory only when Git
cannot describe it, so an ignored build output or a local copy of another
checkout is not read. Only files with a source or configuration extension are
read: `.ts .tsx .js .jsx .mjs .cjs`, `.py .go .rs .java .kt .kts .cs .rb .php`,
`.c .h .cc .cpp .hpp .swift .scala`, `.sh .bash .zsh .ps1 .sql .proto`,
`.tf .dart .lua .gradle .groovy`, `.clj .ex .exs .fs .fsx .vb .r .jl .zig .sol`,
`.vue .svelte .astro`, and `.yml .yaml .toml .jsonc .json5`; a citation written
in a file of any other extension is not checked. A citation must name an
implemented decision; when that decision declares `paths`, the citing file must
match one of them. A citation to a missing, archived, or superseded decision
fails and names the line and, for a superseded decision, its successor. Markdown
and the root `site/` documentation copy are not scanned, and citations are
optional: only the ones that exist are checked.

`archive` and `supersede` apply the same rule before moving anything: while code
still cites the decision they refuse, list each `path:line`, and leave the tree
untouched, because the move would strand those citations and fail the very next
`validate`. Repoint or remove the citations first. The same commands refuse
while a file the scan reads cannot be read, naming it: a citation can hide
behind a read error, which `validate` fails on for the same reason. Restore
access and re-run. `supersede` also refuses a `--by` decision numbered lower
than the record it replaces, since numbers follow creation order and a
lower-numbered successor can only write a backwards chain.

`delete` removes a record that should never have existed — noise, a duplicate, a
routine change recorded as a decision. It is not a lifecycle stage: `reject`
keeps a declined direction and `archive` retires guidance that once governed.
`delete` applies the retirement rule to removal: while code cites the record
it refuses with the `path:line` list, and while another record names the number
in prose or `superseded-by` it refuses with the record list; update or remove
the references first, then re-run. An unreadable file that may carry a citation
refuses the deletion the same way. Archived records follow the same checks.
Deleting a rejection prints a note that a rejection is durable and leaves only
when another record owns the warning it blocks (ADR 20), then deletes in the
same run: there is no confirmation step, so make that check before running the
command. Mentions it cannot verify —
`AGENTS.md` and `adr/notes.md` — are reported as notes, never rewritten. Decision
numbers form an append-only journal at `adr/.decision-sequence`: allocation and
removal both append to it, so a removed number is never reallocated, not even
when the deleted record was the highest; Git history retains every removed
record.

## Validation coverage

`adrkit validate <name>` checks one record. `adrkit validate` (or `--all`)
checks the whole repository, including the corpus checks below; a record name
and `--all` are mutually exclusive. Validation is supposed to fail on fresh
records until their required sections are filled in.

Per record, in every mode, including archived records.

- Front matter: parseable canonical layout, no unknown fields; `created`
  present, a real calendar date, and not after the status date.
- `description`: required, non-empty, single-line text explaining when to read the record.
- `paths` (when present): non-empty, repository-relative, forward slashes,
  no `..`, no leading `./`, no trailing `/`, no duplicates, every static
  directory anchor (or full literal path) still exists in the repository, and
  spelled exactly as the repository spells it — matching is case-sensitive on
  every platform.
- Sections: the required headings per status exist without duplicates, and
  every required section carries written content: `Problem`, `Decision`/
  `Proposal`, `Alternatives considered`, and `Consequences` for a decision;
  `Problem`, `Proposal`, `Alternatives considered`, `Acceptance criteria`,
  and `Risks` for a proposal. HTML comments and fenced code do not count, and
  neither does markup on its own — an HTML tag or entity, a rule or a
  blockquote marker: a required section needs a written word or digit.
- Folder consistency: implemented records are `N-slug.md` with title
  `# ADR: N <title>`, matching numbers, `raised-by` and `decided-by`, and no
  proposal-era sections; proposals are dated `YYYY-MM-DD-slug.md`, unnumbered,
  with no provenance fields; `superseded` names another decision; archive
  metadata appears only in `archived/`.
- Body references (`ADR-12`, `ADR 4`, or `ADR12`) in visible prose resolve to
  existing decisions; a word that merely contains ADR (like `MADR-12`) is not
  a reference, text inside fenced code or HTML comments is not a reference,
  and forward references to numbers not yet assigned to proposals fail too.
- `### Later changes` entries in implemented records open with
  `**Amended by ADR N:**`; a trailing `ADR N later` block, a block that
  loses the opening, or ordinary text before the first entry fails, while a
  paragraph continuing an entry does not.
- Supersession chains resolve without cycles to an implemented decision,
  and every successor is the later decision (a greater number); no backlink
  from the successor is required.
Repository-wide (no name, or `--all`), additionally:

- The four lifecycle folders are the whole inventory: unknown folders,
  records at the `adr/` root, and nested folders fail. `adr/config.yaml`
  exists and its known fields are well-typed.
- Decision numbers are unique across `implemented/` and `archived/`;
  `adrkit validate <name>` reports another record sharing its number.
- `@adr <number>` citations in code and configuration (details above);
  unreadable source files or directories fail with a scan diagnostic.
- Archived records satisfy the same format, path, and reference checks as the
  rest of the inventory.

## Configuration type errors

Repository-wide validation checks known fields in `adr/config.yaml`: `context`
and `installed-with` must be strings; `tools` and `workflows` must be lists of
strings; `rules` must map group names to lists of strings. Present fields with
the wrong type, including `null`, fail validation. Optional fields may be absent,
and unknown keys remain accepted. Rule text is advisory; validation checks its
type, not whether the record follows it.

An unquoted colon followed by a space can make a rule item a YAML mapping:

```yaml
rules:
  proposal:
    - Keep it short
    - max: 500
```

`adrkit validate --all` fails naming `rules.proposal[1]` (indexes start at zero).
Quote the whole item as `- "max: 500"` to make it a string. `list` still discovers
records when config fields are mistyped; `status` and `instructions` report the
repository's validation issues, including when proposals are pending.

## Failed source removal on a lifecycle move

Every lifecycle move stages the target first and removes the source second:
`archive` and `supersede` write the archived file, `implement` writes the
numbered decision, and `reject` writes the rejected record. If source removal
fails, the command removes the staged copy again, exits non-zero, and reports
both paths and the underlying error. The source survives and the move is not
half-completed: no second copy of the record is left behind. A retried
`implement` takes the next number, because the failed attempt's number is
already in the journal and is never reused. Fix the filesystem error and retry;
the replacement in a supersession stays active.

## Scope retrieval for changes

```sh
adrkit relevant src/payments/api.ts       # planned paths; Git is optional
adrkit relevant --base HEAD               # exact commit → working tree + untracked
adrkit relevant --staged                  # index only, including before first commit
```

Choose one input source; flags and explicit paths cannot be combined. `--base`
uses the exact supplied commit, not a merge-base; choose the intended review base
explicitly. It includes staged and unstaged changes plus non-ignored untracked
files. `--staged` excludes unstaged-only and untracked-only changes. Both include
deleted files and both endpoints of renames, normalize paths to the nearest ADR
root, and never expand Git file paths into directory walks. An empty diff is
reported as no changed paths, not proof that no decisions apply. Git or invalid
ref failures exit non-zero rather than returning an empty context.

Explicit directory inputs search at most 2,000 files per directory argument.
Where Git can describe the repository, a directory is read as Git carries it —
tracked files plus untracked files no ignore rule excludes — the same corpus
`--base` uses and the citation scan reads (ADR 56), and the output's first line
says so. An ignored file under the directory is therefore not searched, while
asking for that file itself still matches. Without Git, or for a directory
outside the ADR root, the search walks the filesystem, skipping `.git` and
`node_modules`. Truncation or filesystem read errors retain
acquired matches, name the diagnostic, and exit **1**; narrow the paths or resolve
the error before relying on the result. A nonexistent explicit path remains a
valid planned-file query. Malformed or unreadable active records fail retrieval;
archived records are not read. A count of active records without `paths:` is
advisory even when other records match: use `adrkit list` to judge their relevance.
Successful retrieval is a scope shortlist, not evidence that code complies or
that all architectural constraints were found. Read relevant records in full.

## Repairing a partial repository

`adrkit init` also completes a partially initialized tree. When `adr/` exists
but `adr/config.yaml` is missing (an interrupted init, a bad merge, or a
deleted file), it restores only the missing config, lifecycle folders, and
README, leaving records and edited files untouched. Selected integrations are
also completed: missing commands, skills, and resources are created, while
existing files are reported as `preserved`. Pass the same `--tools` and
`--workflows` you used originally; the restored config records the flags this
command received. A repair that kept any integration file leaves
`installed-with` absent and prompts you to run `adrkit update` to refresh it.
This avoids claiming that preserved files were written by the current version;
without the stamp, later commands do not emit a version-drift notice.
Every command then works again. An existing `adr/` with a config,
or a directory holding unrelated files, is still refused.

## Concurrent decision writes

Numbered writes claim `adr/.write-N.lock` exclusively before checking both
`implemented/` and `archived/` and writing. Competing writers fail and can
re-run to allocate the next available number. New implemented records never
overwrite an existing file; archive staging retains its same-name write behavior.
The lock is removed on success or a handled error. If a process is forcibly
terminated, confirm no writer for that number is running before deleting its
leftover lock file and re-running. This protects decision-number writes only;
run lifecycle commands one at a time.

The journal is read before every allocation. When `adr/.decision-sequence`
cannot be read, the command refuses instead of numbering from the surviving
files alone, which could hand out a removed number. When the number cannot be
appended to the journal, the record the command just wrote is removed again —
or named for removal by hand if that fails — and a removal that cannot append
leaves the record in place. Each error names the journal.
