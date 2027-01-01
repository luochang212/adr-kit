import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, posix, relative, resolve, sep } from 'node:path';
import { ADR_DIR, CONFIG_FILE, configPath } from './config.js';
import { decisionNumberFromFileName, parseAdrFile, type AdrFolder, type AdrRecord } from './adr.js';
import { readRegularText } from './files.js';

/** Lifecycle folders are the repository inventory. */
export const FOLDERS: AdrFolder[] = ['proposed', 'implemented', 'rejected', 'archived'];

/**
 * One line stating the inventory's reading cost: implemented records are read
 * in full when they govern a task, so the sizes are named where records get
 * chosen and kept rather than buried in per-file listing.
 */
export function inventoryTotalsLine(records: AdrRecord[]): string {
  const size = (n: number): string => (n >= 1000 ? `~${(n / 1000).toFixed(1)}k` : `${n}`);
  const chars = (record: AdrRecord): number =>
    (record.introProse?.length ?? 0) + record.sections.reduce((sum, section) => sum + section.body.length, 0);
  const sum = (list: readonly AdrRecord[]): number => list.reduce((total, record) => total + chars(record), 0);
  const implemented = records.filter((record) => record.folder === 'implemented');
  return `Implemented guidance: ${size(sum(implemented))} of ${size(sum(records))} characters ` +
    `across ${implemented.length} of ${records.length} records — read in full when it governs`;
}

export interface InitResult {
  root: string;
  created: string[];
  /** True when an existing adr/ tree was completed instead of created. */
  repaired?: boolean;
}

function initConfig(tools: string[], workflows?: string[]): string {
  // The list spacing must match the yaml library's own emission byte for byte
  // (`[ a, b ]`, empty as `[]`), or a bare `adrkit update` would reformat the
  // config init wrote; test/integrations.test.ts holds the two emitters to it.
  const list = (values: string[]): string =>
    values.length === 0 ? '[]' : `[ ${values.join(', ')} ]`;
  // `tools` is always written as a top-level key: a fully commented-out YAML
  // document parses to null, and readConfig's mapping check would reject it.
  const toolsYaml = `tools: ${list(tools)}\n`;
  // `workflows` is written only when a subset was chosen: absent means all.
  const workflowsYaml =
    workflows === undefined ? '' : `\n# Workflow subset written by adrkit init --workflows.\nworkflows: ${list(workflows)}\n`;
  return `# ADR Kit configuration
# Fill in \`context\` and it is injected as a comment into every new
# proposal/decision template (adrkit propose / adrkit record).
# context: |
#   Tech stack: TypeScript
#   Conventions that decision records should respect.

# AI tool integrations written by adrkit init --tools.
${toolsYaml}${workflowsYaml}
# Optional per-status conventions. These are hints for writers and agents;
# validate does not enforce them (it cannot check prose).
# rules:
#   proposal:
#     - Keep proposals under 500 words.
#   decision:
#     - Always name the owning team.
`;
}

const INIT_README = `# Architecture Decision Records

This directory is the repository's memory against two agent failure modes:
drifting from long-term decisions while deep in a task, and forgetting settled
choices until they resurface as inconsistencies.

Use this as an agent notebook, not a change log. Preserve important reasons
or constraints that code, tests, and existing documents cannot reliably explain.
Weigh importance, impact breadth, longevity, resistance to becoming stale, and
how hidden the context is. Routine upgrades and visual tweaks usually need no
record. Skipping is valid; notes are candidates, not obligations. Use the
propose/record workflows for the selection questions and examples.

Records follow the lifecycle folders proposed/, implemented/, rejected/, and
archived/. The folders are a context budget as well as a lifecycle:
implemented/ is current authority and is read in full; proposed/ is intent and
is checked; rejected/ is anti-pattern memory and is checked;
archived/ is lowest-value retired history and is not read by default. The four
folders are the whole record inventory: no other folder may sit under adr/ or
inside one of them, and a Markdown record at the adr/ root fails validation
rather than disappearing from the list command.

A proposal is unshipped even when its direction has been settled. Implemented
records describe shipped decisions and receive stable ADR numbers. A rejection
is a durable terminal record of a declined proposal: it is removed only when
another record owns the warning it blocks, never for appearing stale —
rejections are unnumbered, so removing a redundant one cannot reuse a number.
Archived records are retired history, not current authority. They are ordinary
Git-tracked records: adrkit validate checks them like the rest of the
inventory, and Git history shows any later change.

Implemented records may refresh facts they actually claim; changes within a
decision's implementation freedom need no update. Existing records are not
precedent for recording similar edits. A changed recorded choice needs a new
record. Supersede a replaced decision; retire one whose current behavior has
another authoritative owner.

A record earns its reading cost by vetoing work: it must name a future change
it would stop that the code and tests would not stop anyway. A record that
never vetoed a change is bookkeeping: delete it, never archive it.
A record that once guided work and no longer does is archived, not deleted.
Deletion is for records that should never have existed. Deletion always goes
through adrkit delete, never by hand: the command refuses while code cites the
record or another record references it.
It applies the same checks to an archived record, so the repository stays
valid after every deletion. Decision numbers form an append-only journal at
adr/.decision-sequence: allocation and removal both append to it, so a removed
number is never reallocated and deleting even the highest number cannot hand it
to a later decision. Removing a rejection is a deliberate edit: its warning must
be owned by another record first. Git history retains every removed record, as
it retains every archived one.

The canonical header includes status, date, and created: YYYY-MM-DD (the
birth date, never re-stamped). Numbered records declare raised-by: human | agent
and decided-by: human | agent; these are provenance declarations, not proof
of approval. A required description explains when to read the record; optional
paths: [src/payments/**] scope a record to the files it governs.

Use adrkit propose for unshipped work, adrkit implement after it ships, and
adrkit record for an already-shipped decision. Use adrkit reject with a reason
for a proposal that will not ship. A full replacement archives the old
implemented record through adrkit supersede; adrkit archive also retires
implemented guidance whose rationale is no longer needed in the active set.

Run adrkit list to discover records. Read the relevant implemented/ records in
full, check the relevant proposed/ records for intent and the rejected/ records
for the bad cases they warn against, and consult archived/ only when a task
cites history. Do not decide relevance by title alone; when a task targets
specific files, adrkit relevant <path> retrieves the records scoped to them.
For actual changes, use adrkit relevant --base <review-base> or --staged.
Supplement scope matches with inventory reading for unscoped decisions and
resolve incomplete-search diagnostics; no match does not mean no constraints.
Run adrkit validate to check the repository.
`;

/**
 * Whether an existing adr/ directory is an unfinished ADR Kit tree that init
 * may complete: empty (init stopped before its first folder) or carrying at
 * least one lifecycle folder. Anything else is a foreign directory, and init
 * keeps refusing rather than adding repository files to it.
 */
function repairableAdrRoot(adrRoot: string): boolean {
  let entries: string[];
  try {
    entries = readdirSync(adrRoot);
  } catch {
    return false;
  }
  if (entries.length === 0) return true;
  return FOLDERS.some((folder) => existsSync(join(adrRoot, folder)));
}

/**
 * Create a repository, or complete a partially initialized one. A missing
 * config.yaml is the state an interrupted init or a bad merge leaves behind:
 * the records are intact, but every command refuses to discover the root.
 * Repair writes only missing pieces, so records, an edited README, and any
 * file a user added all survive.
 */
export function initRepository(targetDir: string, tools: string[] = [], workflows?: string[]): InitResult {
  const root = resolve(targetDir);
  const adrRoot = join(root, ADR_DIR);
  const config = configPath(root);
  const existing = existsSync(adrRoot);
  if (existing && (existsSync(config) || !repairableAdrRoot(adrRoot))) {
    throw new Error(
      `an ADR Kit repository already exists at ${adrRoot}` +
      (existsSync(config)
        ? '; run "adrkit list" to read existing decisions, or "adrkit update" to refresh integrations'
        : ''),
    );
  }

  const created: string[] = [];
  if (!existing) {
    mkdirSync(adrRoot, { recursive: true });
    created.push(ADR_DIR);
  }
  for (const folder of FOLDERS) {
    const path = join(adrRoot, folder);
    if (!existsSync(path)) {
      mkdirSync(path, { recursive: true });
      created.push(`${ADR_DIR}/${folder}`);
    }
    const keep = join(path, '.gitkeep');
    if (!existsSync(keep)) writeFileSync(keep, '');
  }

  if (!existsSync(config)) {
    writeFileSync(config, initConfig(tools, workflows));
    created.push(`${ADR_DIR}/${CONFIG_FILE}`);
  }

  const readme = join(adrRoot, 'README.md');
  if (!existsSync(readme)) {
    writeFileSync(readme, INIT_README);
    created.push(`${ADR_DIR}/README.md`);
  }

  const result: InitResult = { root, created };
  if (existing) result.repaired = true;
  return result;
}

export function adrRoot(root: string): string {
  return join(root, ADR_DIR);
}

export function folderPath(root: string, folder: AdrFolder): string {
  return join(adrRoot(root), folder);
}

export function listRecords(root: string, folders: readonly AdrFolder[] = FOLDERS): AdrRecord[] {
  return scanRecords(root, folders).records;
}

// Targeted reads tolerate broken siblings. Keep the first failure for callers
// that subsequently need a complete inventory for reference checks.
function scanRecords(root: string, folders: readonly AdrFolder[], needle?: string) {
  const records: AdrRecord[] = [];
  let failure: Error | undefined;
  for (const folder of folders) {
    const dir = folderPath(root, folder);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (!entry.endsWith('.md')) continue;
      const path = join(dir, entry);
      try {
        const record = parseAdrFile(path);
        record.folder = folder;
        records.push(record);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const problem = new Error(`failed to parse ${relative(root, path)}: ${message}`);
        const number = folder === 'implemented' || folder === 'archived'
          ? decisionNumberFromFileName(entry.replace(/\.md$/, ''))
          : undefined;
        if (needle === undefined || fileNameMatchesQuery(entry, needle, folder) ||
            (number !== undefined && String(number) === needle)) throw problem;
        failure ??= problem;
      }
    }
  }
  if (failure) return { records, failure };
  records.sort((a, b) => {
    const folderOrder = (folder: AdrFolder) => FOLDERS.indexOf(folder);
    const folderDelta = folderOrder(a.folder) - folderOrder(b.folder);
    if (folderDelta !== 0) return folderDelta;
    if (a.number !== undefined && b.number !== undefined) return a.number - b.number;
    return a.fileName.localeCompare(b.fileName);
  });
  return { records, failure };
}

export function listProposals(root: string): AdrRecord[] {
  return listRecords(root).filter((record) => record.folder === 'proposed');
}

function fileNameMatchesQuery(fileName: string, needle: string, folder: AdrFolder): boolean {
  const bareName = fileName.replace(/\.md$/, '');
  const slug = folder === 'proposed' || folder === 'rejected'
    ? bareName.replace(/^\d{4}-\d{2}-\d{2}-/, '')
    : bareName.replace(/^\d+-/, '');
  return fileName === needle || bareName === needle || slug === needle;
}

/**
 * The single candidate a query must resolve to, or the matching error: zero
 * candidates name the label that has none, several name every match so the
 * caller can disambiguate.
 */
function exactlyOne<T extends Pick<AdrRecord, 'path'>>(root: string, query: string, candidates: T[], label: string): T {
  if (candidates.length === 0) {
    throw new Error(`no ${label} matches "${query}"; run "adrkit list" to see names`);
  }
  if (candidates.length > 1) {
    const paths = candidates.map((record) => relative(root, record.path)).join(', ');
    throw new Error(`"${query}" is ambiguous; matches: ${paths}`);
  }
  return candidates[0]!;
}

export function lookupRecord(root: string, query: string, kind: 'ADR' | 'proposal' = 'ADR') {
  const needle = query.trim();
  const { records, failure } = scanRecords(root, FOLDERS, needle);
  const scope = kind === 'proposal' ? records.filter(record => record.folder === 'proposed') : records;
  return {
    record: resolveRecordFromInventory(root, query, scope, kind),
    allRecords() {
      if (failure) throw failure;
      return records;
    },
  };
}

export function resolveRecord(root: string, query: string): AdrRecord {
  return lookupRecord(root, query).record;
}

/** The records a CLI query can name: file name, bare slug, title, or number. */
function recordMatchesQuery(
  record: Pick<AdrRecord, 'fileName' | 'title' | 'folder' | 'number'>,
  needle: string,
): boolean {
  if (fileNameMatchesQuery(record.fileName, needle, record.folder)) return true;
  if (record.title === needle || `# ADR: ${record.title}` === needle) {
    return true;
  }
  if (record.folder === 'implemented' || record.folder === 'archived') {
    // Zero is never a decision number; leaving it matchable let `show 0`
    // resolve to whatever malformed record lacked a title number.
    if (record.number !== undefined && String(record.number) === needle) {
      return true;
    }
    // list prints "[N] Title" and prose references quote the title without
    // its number, while the H1 stores "N Title"; accept the stripped form.
    if (record.title.replace(/^\d+\s+/, '') === needle) {
      return true;
    }
  }
  return false;
}

export function resolveRecordFromInventory<T extends Pick<AdrRecord, 'path' | 'fileName' | 'title' | 'folder' | 'number'>>(
  root: string, query: string, records: readonly T[], label = 'ADR',
): T {
  const needle = query.trim();
  return exactlyOne(root, query, records.filter((record) => recordMatchesQuery(record, needle)), label);
}

/**
 * Resolution for the retirement commands. An interrupted archive or supersede
 * leaves the implemented source and the archived copy its dead run staged
 * sharing one number, which ordinary resolution must report as ambiguous;
 * the source is the move's subject, so this resolver drops the staged twin
 * and lets `retireRecord` converge the pair or refuse on bytes it did not
 * stage. Everything else resolves exactly as `resolveRecord` does.
 */
export function resolveRecordForRetirement(root: string, query: string): AdrRecord {
  const needle = query.trim();
  const { records } = scanRecords(root, FOLDERS, needle);
  const candidates = records.filter((record) => recordMatchesQuery(record, needle));
  const sources = candidates.filter((record) => record.folder === 'implemented');
  const pared = candidates.filter((record) =>
    record.folder !== 'archived' || !sources.some((source) => source.number === record.number));
  return exactlyOne(root, query, pared, 'ADR');
}

/**
 * The decision-number line is an append-only journal at the `adr/` root; the
 * numbered file names are its current projection. Every number event is
 * journaled — a numbered record write journals the number it lands, removal
 * journals one that must never return — so the next allocation is a maximum
 * over the journal and the surviving files, and no deletion, however high,
 * can hand its number to a later decision (ADR 48). A dotfile keeps the
 * journal out of the record inventory, the citation scan, and `adrkit list`.
 * Lines are numbers; blank lines and `#` comments are ignored. Writers only
 * append, so no lock is needed beyond the small O_APPEND write.
 */
const DECISION_SEQUENCE_FILE = '.decision-sequence';

export function decisionSequencePath(root: string): string {
  return join(adrRoot(root), DECISION_SEQUENCE_FILE);
}

function readDecisionSequence(root: string): number[] {
  let text: string;
  try {
    text = readFileSync(decisionSequencePath(root), 'utf8');
  } catch (error) {
    // Only an absent journal means no number event has happened yet. One that
    // exists and cannot be read is not empty: reading it as empty would hand a
    // removed number to the next decision, the very reuse ADR 48 rules out.
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error(
      `cannot read ${ADR_DIR}/${DECISION_SEQUENCE_FILE}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  const numbers: number[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
    const number = Number(trimmed);
    if (Number.isSafeInteger(number) && number > 0) numbers.push(number);
  }
  return numbers;
}

function appendDecisionNumber(root: string, number: number): void {
  appendFileSync(decisionSequencePath(root), `${number}\n`, { encoding: 'utf8' });
}

/**
 * Journal a numbered record's write, under the write lock so a competing
 * same-number writer still arbitrates first. A crash after the file lands
 * but before the journal line self-heals: the file maximum keeps the line
 * monotonic until the journal catches up.
 */
function journalWrittenDecisionNumber(root: string, number: number): void {
  appendDecisionNumber(root, number);
}

/**
 * Journal a numbered record's removal: the one event that can lower the
 * surviving-file maximum. Journaling before the removal means a failed
 * removal still cannot hand the number onward; a retry appends a harmless
 * duplicate.
 */
export function journalRemovedDecisionNumber(root: string, number: number): void {
  appendDecisionNumber(root, number);
}

export function nextDecisionNumber(root: string, records = listRecords(root)): number {
  let max = 0;
  for (const record of records) {
    if ((record.folder === 'implemented' || record.folder === 'archived') && (record.number ?? 0) > max) {
      max = record.number ?? 0;
    }
  }
  for (const number of readDecisionSequence(root)) {
    if (number > max) max = number;
  }
  return max + 1;
}

/**
 * Hold a decision number's write lock for the duration of `body`. The lock is
 * the arbitration point for every numbered write: one writer per number across
 * both lifecycle folders, so a concurrent command cannot stage alongside — or
 * converge onto — a live writer's files. A crash inside the window leaves the
 * lock file behind; the error below is the recovery instruction.
 */
export function withDecisionLock<T>(root: string, number: number, body: () => T): T {
  const lockPath = join(adrRoot(root), `.write-${number}.lock`);
  let lock: number;
  try {
    lock = openSync(lockPath, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    throw new Error(
      `decision number ${number} is being written; re-run after the other writer finishes. ` +
      `If it was interrupted, confirm no writer is running before removing ${ADR_DIR}/.write-${number}.lock`,
    );
  }
  try {
    return body();
  } finally {
    closeSync(lock);
    rmSync(lockPath);
  }
}

export function writeRecord(root: string, folder: AdrFolder, fileName: string, content: string): string {
  const path = join(folderPath(root, folder), fileName);
  const number = (folder === 'implemented' || folder === 'archived')
    ? decisionNumberFromFileName(fileName)
    : undefined;
  if (number === undefined) {
    mkdirSync(dirname(path), { recursive: true });
    // Exclusive creation backs the callers' existsSync pre-check through the
    // race window: two concurrent writers of the same unnumbered name must
    // not overwrite each other's draft.
    try {
      writeFileSync(path, content, { flag: 'wx' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error(`record already exists: ${relative(root, path)}`);
      }
      throw error;
    }
    return path;
  }
  return withDecisionLock(root, number, () => writeNumberedRecordLocked(root, folder, fileName, content, number));
}

/**
 * The collision scan, exclusive write, and journal for a caller already
 * holding the number's lock — the body of `writeRecord`'s numbered path and
 * of a retirement move, which keeps the lock across staging and source
 * removal.
 */
export function writeNumberedRecordLocked(
  root: string,
  folder: AdrFolder,
  fileName: string,
  content: string,
  number: number,
): string {
  const path = join(folderPath(root, folder), fileName);
  for (const candidateFolder of ['implemented', 'archived'] as const) {
    const dir = folderPath(root, candidateFolder);
    const collision = existsSync(dir)
      ? readdirSync(dir).find((entry) => {
          if (!entry.endsWith('.md') || decisionNumberFromFileName(entry) !== number) return false;
          // Retirement may stage alongside its implemented source, but must
          // never replace an archive another move already staged. Otherwise
          // that move's rollback could delete this writer's only copy even
          // when both writers generated identical bytes.
          return !(folder === 'archived' && candidateFolder === 'implemented' && entry === fileName);
        })
        : undefined;
    if (collision !== undefined) {
      throw new Error(
        `decision number ${number} is already taken by ${ADR_DIR}/${candidateFolder}/${collision}; re-run to allocate the next number`,
      );
    }
  }
  // A removed lifecycle folder is recreated on write.
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { flag: 'wx' });
  try {
    journalWrittenDecisionNumber(root, number);
  } catch (error) {
    // The file and its journal line are one write. This call created the file
    // exclusively, so removing it leaves no orphan the command just reported
    // as failed holding a number the journal does not know.
    let outcome = 'the record was not kept';
    try {
      rmSync(path, { force: true });
    } catch {
      outcome = `the record ${relative(root, path).split(sep).join('/')} was left in place; remove it by hand`;
    }
    throw new Error(
      `could not journal decision number ${number} in ${ADR_DIR}/${DECISION_SEQUENCE_FILE}; ` +
        `${outcome}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
  return path;
}

export function removeRecord(record: AdrRecord): void {
  // Removal is idempotent: a record that is already gone is a completed move,
  // not a failure. Callers stage the replacement (archived/rejected/implemented)
  // before removing the source, so a vanished source means the move finished.
  // Permission and directory errors still surface; the staging caller owns
  // rolling its staged file back (retireRecord, implementCommand, rejectCommand).
  rmSync(record.path, { force: true });
}

/** Only a readable, byte-matched destination can be resumed or rolled back. */
export function readStagedRecord(path: string): string | undefined {
  try {
    return readRegularText(path, 'record');
  } catch {
    return undefined;
  }
}

/** Finish a staged promotion or rejection. A concurrent completion owns the
 * destination. Otherwise roll back only unchanged bytes from this attempt. */
export function finishProposalMove(
  proposal: AdrRecord, target: string, content: string, command: 'implement' | 'reject',
): 'removed' | 'already-gone' {
  try {
    removeRecord(proposal);
    return 'removed';
  } catch (error) {
    if (!existsSync(proposal.path)) return 'already-gone';
    try {
      if (readStagedRecord(target) === content) rmSync(target, { force: true });
    } catch {
      // Preserve the original removal error if rollback also fails.
    }
    const detail = error instanceof Error ? error.message : String(error);
    const destination = `adr/${basename(dirname(target))}/${basename(target)}`;
    throw new Error(
      `staged ${destination}, but removing the proposal failed: ${detail}. The proposal is still in adr/proposed/; resolve the error and run ${command} again`,
      { cause: error },
    );
  }
}

export function readRecord(record: AdrRecord): string {
  // The same regular-file rule every record reader applies (ADR 16): a record
  // swapped for a device or FIFO between listing and a lifecycle move must
  // fail loudly, not block the move forever on a stream that never ends.
  // The parser accepts a leading UTF-8 BOM; normalize here too so readers that
  // match raw front matter or print the text see the content the parser saw.
  return readRegularText(record.path, 'record').replace(/^\uFEFF/, '');
}

export function displayName(record: Pick<AdrRecord, 'folder' | 'number' | 'title'>): string {
  if ((record.folder === 'implemented' || record.folder === 'archived') && Number.isInteger(record.number)) {
    const titleWithoutNumber = record.title.replace(/^\d+\s+/, '');
    return `[${record.number}] ${titleWithoutNumber}`;
  }
  return record.title;
}

export function relativePath(record: Pick<AdrRecord, 'path' | 'folder'>): string {
  // CLI output is user-visible text: paths stay POSIX-style on every host.
  return posix.join(ADR_DIR, record.folder, basename(record.path));
}
