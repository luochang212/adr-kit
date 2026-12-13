import { existsSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  DATE_PATTERN,
  hasMeaningfulBody,
  markdownLines,
  NUMBERED_FILE_NAME_PATTERN,
  PROPOSAL_ERA_HEADINGS,
  visibleRecordText,
  writtenHeadings,
  type AdrRecord,
  type AdrSection,
} from './adr.js';
import { ADR_DIR, CONFIG_FILE, inspectConfig } from './config.js';
import { staticPrefix } from './glob.js';
import { citationIssues } from './markers.js';
import { FOLDERS, listRecords } from './repository.js';
import { SLUG_CHARACTERS } from './slug.js';

export interface ValidationIssue {
  path: string;
  message: string;
}

const DECISION_REQUIRED = ['Problem', 'Decision', 'Alternatives considered', 'Consequences'];
const PROPOSED_REQUIRED = ['Problem', 'Proposal', 'Alternatives considered', 'Acceptance criteria', 'Risks'];

/** Proposal file names carry the same slug alphabet the writer produces. */
const PROPOSAL_FILE_NAME_PATTERN = new RegExp(`^(\\d{4})-(\\d{2})-(\\d{2})-[${SLUG_CHARACTERS}]+\\.md$`);


function calendarDateIsValid(year: number, month: number, day: number): boolean {
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/**
 * The parser enforces YYYY-MM-DD when the field exists; this checks calendar
 * validity, presence (the field is required), and the invariant that a record
 * cannot be created after its latest lifecycle date.
 */
function createdIssues(path: string, record: AdrRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const created = record.created;
  if (created === undefined) {
    issues.push({ path, message: 'front matter must include "created"' });
    return issues;
  }
  const match = created.match(DATE_PATTERN);
  if (match === null) return issues;
  if (!calendarDateIsValid(Number(match[1]), Number(match[2]), Number(match[3]))) {
    issues.push({ path, message: 'front matter created contains an invalid calendar date' });
  }
  if (record.date < created) {
    issues.push({ path, message: 'created must not be after the status date' });
  }
  return issues;
}

/**
 * Shape and drift checks for `paths:` scopes. Every folder is checked the same
 * way: an archived record still has to name paths that exist in the live tree.
 */
function pathsIssues(root: string, path: string, record: AdrRecord): ValidationIssue[] {
  const paths = record.paths;
  if (paths === undefined) return [];
  const issues: ValidationIssue[] = [];
  if (paths.length === 0) {
    return [{ path, message: 'paths must not be empty' }];
  }
  const seen = new Set<string>();
  for (const entry of paths) {
    if (entry.trim().length === 0) {
      issues.push({ path, message: 'path entries must not be empty' });
      continue;
    }
    if (seen.has(entry)) {
      issues.push({ path, message: `duplicate path "${entry}"` });
    }
    seen.add(entry);
    if (entry.startsWith('/')) {
      issues.push({ path, message: `path "${entry}" must be repository-relative` });
      continue;
    }
    // The trailing-slash trap one character shorter: `./src/**` validates (the
    // anchor `./src` exists) and then never matches a repository-relative path.
    if (entry.startsWith('./')) {
      issues.push({ path, message: `path "${entry}" must not start with "./"; write "${entry.slice(2)}"` });
      continue;
    }
    if (entry.split('/').includes('..')) {
      issues.push({ path, message: `path "${entry}" must not climb out of the repository` });
      continue;
    }
    if (entry.includes('\\')) {
      issues.push({ path, message: `path "${entry}" must use forward slashes` });
      continue;
    }
    // A directory-looking scope with a trailing slash is a glob for the literal
    // "src/" name, so it validates (the prefix exists) and then never matches a
    // file. Point at the pattern that does what the author meant.
    if (entry.endsWith('/')) {
      issues.push({
        path,
        message: `path "${entry}" must not end with "/"; use "${entry}**" to scope a directory`,
      });
      continue;
    }
    const prefix = staticPrefix(entry);
    if (prefix.length > 0) {
      const actual = caseDivergentSpelling(root, prefix);
      if (actual !== undefined) {
        issues.push({
          path,
          message: `path "${entry}" does not match the repository spelling "${actual}"; scope matching is case-sensitive`,
        });
      } else if (!existsSync(join(root, prefix))) {
        issues.push({
          path,
          message: `path "${entry}" matches nothing in the repository ("${prefix}" does not exist)`,
        });
      }
    }
  }
  return issues;
}

/**
 * The parser already enforces the YYYY-MM-DD format, so this only checks
 * calendar validity; the match is never null for a parsed record.
 */
function dateIssue(record: AdrRecord): string | undefined {
  const match = record.date.match(DATE_PATTERN);
  if (match === null) return undefined;
  if (!calendarDateIsValid(Number(match[1]), Number(match[2]), Number(match[3]))) {
    return 'front matter date contains an invalid calendar date';
  }
  return undefined;
}

/** Required-section, meaningful-body, and duplicate-section checks for all records. */
function sectionIssues(
  path: string,
  sections: AdrSection[],
  required: readonly string[],
  meaningful: readonly string[],
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const headings = new Set(sections.map((section) => section.heading));
  for (const heading of required) {
    if (!headings.has(heading)) {
      issues.push({ path, message: `missing required section "## ${heading}"` });
    }
  }
  for (const heading of meaningful) {
    const body = sections.find((section) => section.heading === heading)?.body;
    if (!hasMeaningfulBody(body, { proseOnly: true })) {
      issues.push({ path, message: `section "## ${heading}" must contain written content` });
    }
  }
  const seen = new Set<string>();
  for (const section of sections) {
    if (seen.has(section.heading)) {
      issues.push({ path, message: `duplicate section "## ${section.heading}"` });
    }
    seen.add(section.heading);
  }
  return issues;
}

function alternativesIssue(path: string, sections: AdrSection[]): ValidationIssue[] {
  if (!hasMeaningfulBody(
    sections.find((section) => section.heading === 'Alternatives considered')?.body,
    { proseOnly: true },
  )) {
    return [
      {
        path,
        message: 'section "## Alternatives considered" must contain at least one written alternative',
      },
    ];
  }
  return [];
}

export function validateRecord(root: string, record: AdrRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const path = relative(root, record.path);

  for (const key of record.frontMatterExtras ?? []) {
    issues.push({ path, message: `unknown front matter field "${key}"` });
  }
  const dateError = dateIssue(record);
  if (dateError !== undefined) issues.push({ path, message: dateError });
  issues.push(...createdIssues(path, record));
  if (record.description === undefined || record.description.trim().length === 0) {
    issues.push({ path, message: 'front matter must include a non-empty "description" explaining when to read the record' });
  } else if (/[\r\n]/.test(record.description)) {
    issues.push({ path, message: 'description must be a single line' });
  }
  issues.push(...pathsIssues(root, path, record));

  const numbered = record.folder === 'implemented' || record.folder === 'archived';
  if (numbered) {
    if (!NUMBERED_FILE_NAME_PATTERN.test(record.fileName)) {
      issues.push({ path, message: `${record.folder} file name must be "N-slug.md"` });
    }
    if (record.number === undefined) {
      issues.push({ path, message: `${record.folder} title must be "# ADR: N <title>"` });
    } else if (!record.fileName.startsWith(`${record.number}-`)) {
      issues.push({ path, message: `file name number must match title number ${record.number}` });
    }
    if (record.raisedBy === undefined) {
      issues.push({ path, message: 'front matter must include "raised-by"' });
    }
    if (record.decidedBy === undefined) {
      issues.push({ path, message: 'front matter must include "decided-by"' });
    }
    if (
      (record.folder === 'implemented' && record.status !== 'implemented') ||
      (record.folder === 'archived' && record.status !== 'implemented' && record.status !== 'superseded')
    ) {
      issues.push({ path, message: `status "${record.status}" is not valid in ${record.folder}/` });
    }
    issues.push(...sectionIssues(path, record.sections, DECISION_REQUIRED, ['Problem', 'Decision', 'Consequences']));
    for (const heading of PROPOSAL_ERA_HEADINGS) {
      if (record.sections.some((section) => section.heading === heading)) {
        issues.push({ path, message: `implemented record must not contain proposal-era section "## ${heading}"` });
      }
    }
  } else {
    const match = record.fileName.match(PROPOSAL_FILE_NAME_PATTERN);
    if (match === null) {
      issues.push({ path, message: 'proposal file name must be "YYYY-MM-DD-slug.md"' });
    } else if (!calendarDateIsValid(Number(match[1]), Number(match[2]), Number(match[3]))) {
      issues.push({ path, message: 'file name contains an invalid calendar date' });
    }
    if (record.number !== undefined) {
      issues.push({ path, message: 'unshipped records must not have an ADR number' });
    }
    if (record.raisedBy !== undefined) {
      issues.push({ path, message: 'unshipped records must not include "raised-by"' });
    }
    if (record.decidedBy !== undefined) {
      issues.push({ path, message: 'unshipped records must not include "decided-by"' });
    }
    if (record.status !== record.folder) {
      issues.push({ path, message: `status "${record.status}" must match ${record.folder}/` });
    }
    const required = record.folder === 'rejected'
      ? ['Problem', 'Proposal', 'Alternatives considered']
      : PROPOSED_REQUIRED;
    // Alternatives considered is checked for written content below; the rest
    // of the required skeleton must be filled in too — validate fails on fresh
    // proposals until every required section carries written content.
    const meaningful = record.folder === 'rejected'
      ? ['Problem', 'Proposal']
      : ['Problem', 'Proposal', 'Acceptance criteria', 'Risks'];
    issues.push(...sectionIssues(path, record.sections, required, meaningful));
  }

  if (record.folder === 'implemented') {
    if (record.sections.some((section) => section.heading === 'Later changes')) {
      issues.push({
        path,
        message: 'amendments must use "### Later changes" under "## Consequences", not a top-level "## Later changes" section',
      });
    }
    const consequences = record.sections.find((section) => section.heading === 'Consequences');
    if (consequences !== undefined) {
      for (const heading of writtenHeadings(consequences.body, 3)) {
        if (heading !== 'Acceptance criteria' && heading !== 'Risks') continue;
        const replacement = heading === 'Acceptance criteria' ? '### Verification' : '### Trade-offs';
        issues.push({
          path,
          message: `implemented record must not contain proposal-era subsection "### ${heading}"; use "${replacement}" and state shipped facts in the present tense`,
        });
      }
      issues.push(...laterChangesIssues(path, consequences.body));
    }
  }

  if (record.status === 'superseded') {
    if (record.supersededBy === undefined) {
      issues.push({ path, message: 'superseded status must reference a decision number' });
    } else if (record.supersededBy === record.number) {
      issues.push({ path, message: 'a decision cannot supersede itself' });
    }
  }
  if (record.folder === 'archived') {
    if (record.archived === undefined) {
      issues.push({ path, message: 'archived record must include "archived"' });
    }
    if (record.archiveReason === undefined) {
      issues.push({ path, message: 'archived record must include "archive-reason"' });
    }
    if (record.archived !== undefined) {
      const match = record.archived.match(DATE_PATTERN);
      if (match !== null && !calendarDateIsValid(Number(match[1]), Number(match[2]), Number(match[3]))) {
        issues.push({ path, message: 'archived contains an invalid calendar date' });
      }
      if (record.archived !== record.date) {
        issues.push({ path, message: 'archived date must match the latest lifecycle date' });
      }
      if (record.created !== undefined && record.archived < record.created) {
        issues.push({ path, message: 'archived date must not precede creation' });
      }
    }
  } else if (record.archived !== undefined || record.archiveReason !== undefined) {
    issues.push({ path, message: 'archive metadata is only allowed in archived/' });
  }

  issues.push(...alternativesIssue(path, record.sections));
  return issues;
}

const AMENDED_BY_PATTERN = /^\*\*Amended by ADR \d+(?: and ADR \d+)*:\*\*/;
/**
 * A block that reads like an amendment opener. A continuation paragraph that
 * happens to begin this way is treated as a lost opening too: the alternative
 * is accepting an entry whose bold marker was dropped.
 */
const LOST_ENTRY_PATTERN = /^(?:- )?(?:(?:\*\*)?Amended by\s+ADR\s+\d+|ADR\s+\d+\s+later)\b/i;
const OLD_NOTE_PATTERN = /^(?:- )?ADR \d+ later\b/;

/**
 * The amendment-note convention the record format documents: later decisions
 * amend through a `### Later changes` subsection at the end of Consequences,
 * one entry per later decision opening `**Amended by ADR N:**`. The checks
 * catch the two drifts already observed — the old trailing-prose form and an
 * entry that lost its opening — without demanding that a note exist at all.
 */
function laterChangesIssues(path: string, body: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const lines = [...markdownLines(body)].map(({ visible, code }) => ({ visible, code }));
  let entriesStart = -1;
  let entriesEnd = lines.length;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index]!.code || !lines[index]!.visible.startsWith('### ')) continue;
    if (entriesStart === -1 && lines[index]!.visible.trim() === '### Later changes') {
      entriesStart = index;
    } else if (entriesStart !== -1) {
      entriesEnd = index;
      break;
    }
  }
  if (entriesStart !== -1) {
    const blocks = textBlocks(lines.slice(entriesStart + 1, entriesEnd));
    if (blocks.length === 0) {
      issues.push({ path, message: '"### Later changes" must contain at least one entry' });
    }
    let entries = 0;
    for (const block of blocks) {
      if (AMENDED_BY_PATTERN.test(block)) {
        entries += 1;
      } else if (entries === 0 || LOST_ENTRY_PATTERN.test(block)) {
        issues.push({ path, message: 'a "### Later changes" entry must open "**Amended by ADR N:**"' });
      }
      // After a valid opening, an ordinary block continues that entry: an
      // amendment may run over several paragraphs.
    }
  }
  const outside = [
    ...lines.slice(0, entriesStart === -1 ? lines.length : entriesStart),
    ...lines.slice(entriesEnd),
  ];
  for (const block of textBlocks(outside)) {
    if (OLD_NOTE_PATTERN.test(block)) {
      issues.push({
        path,
        message: 'amendment note is trailing prose; move it under "### Later changes" opening "**Amended by ADR N:**"',
      });
    } else if (AMENDED_BY_PATTERN.test(block)) {
      issues.push({
        path,
        message: 'amendment note is outside "### Later changes"; move it under that subsection in "## Consequences"',
      });
    }
  }
  return issues;
}

/** Blank-line-separated blocks of visible text; fenced code never contributes. */
function textBlocks(lines: Array<{ visible: string; code: boolean }>): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  for (const line of lines) {
    if (line.code) {
      if (current.length > 0) blocks.push(current.join('\n'));
      current = [];
      continue;
    }
    if (line.visible.trim() === '') {
      if (current.length > 0) blocks.push(current.join('\n'));
      current = [];
      continue;
    }
    current.push(line.visible);
  }
  if (current.length > 0) blocks.push(current.join('\n'));
  return blocks;
}

/** Root Markdown files that document the directory rather than record a decision. */
function isRootDocument(name: string): boolean {
  return name === 'README.md'
    || (name.startsWith('README.') && name.endsWith('.md'))
    || name === 'notes.md'
    || name === 'AGENTS.md'
    || name === 'CLAUDE.md';
}

/**
 * The four lifecycle folders are the whole inventory. A record at the adr
 * root, in an unknown folder, or nested below a lifecycle folder is still a
 * record: report it instead of letting listRecords skip it silently. Unknown
 * folders fail even when empty, because the directory contract admits no
 * second taxonomy and an empty folder is the first half of a silent record.
 */
function inventoryIssues(root: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const adrDir = join(root, ADR_DIR);
  if (!existsSync(adrDir)) return issues;
  const lifecycle = new Set<string>(FOLDERS);
  const lifecycleNames = FOLDERS.map((folder) => `${folder}/`).join(', ');
  for (const entry of readdirSync(adrDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!lifecycle.has(entry.name)) {
        issues.push({
          path: `${ADR_DIR}/${entry.name}`,
          message: `unknown folder; only ${lifecycleNames} may sit under ${ADR_DIR}/`,
        });
      }
      continue;
    }
    if (entry.name.endsWith('.md') && !isRootDocument(entry.name)) {
      issues.push({
        path: `${ADR_DIR}/${entry.name}`,
        message: `record is outside a lifecycle folder; move it into ${lifecycleNames}`,
      });
    }
  }
  for (const folder of FOLDERS) {
    const dir = join(adrDir, folder);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      issues.push({
        path: `${ADR_DIR}/${folder}/${entry.name}`,
        message: `nested folder; records must sit directly in ${folder}/`,
      });
    }
  }
  return issues;
}

export function validateRepository(root: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  const configFile = join(root, ADR_DIR, CONFIG_FILE);
  if (!existsSync(configFile)) {
    issues.push({ path: `${ADR_DIR}/${CONFIG_FILE}`, message: 'missing config file' });
  } else {
    try {
      for (const message of inspectConfig(root).issues) {
        issues.push({ path: `${ADR_DIR}/${CONFIG_FILE}`, message });
      }
    } catch (error) {
      issues.push({
        path: `${ADR_DIR}/${CONFIG_FILE}`,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  issues.push(...inventoryIssues(root));

  let records: AdrRecord[];
  try {
    records = listRecords(root);
  } catch (error) {
    issues.push({
      path: ADR_DIR,
      message: error instanceof Error ? error.message : String(error),
    });
    return issues;
  }

  const decisionRecords = new Map<number, AdrRecord>();
  for (const record of records) {
    issues.push(...validateRecord(root, record));
    if (record.number !== undefined) {
      if (decisionRecords.has(record.number)) {
        issues.push({
          path: relative(root, record.path),
          message: `duplicate decision number ${record.number}`,
        });
      }
      decisionRecords.set(record.number, record);
    }
  }

  for (const record of records) {
    issues.push(...supersedeReferenceIssues(root, record, decisionRecords));
    issues.push(...danglingReferenceIssues(relative(root, record.path), record, decisionRecords));
  }

  // Code citations cross file and record boundaries, so they are a corpus
  // property checked once here rather than inside one record's validation.
  issues.push(...citationIssues(root, records));

  return issues;
}

function supersedeReferenceIssues(
  root: string,
  record: AdrRecord,
  decisions: Map<number, AdrRecord>,
): ValidationIssue[] {
  if (record.supersededBy === undefined) return [];
  const path = relative(root, record.path);
  const visited = new Set<number>();
  if (record.number !== undefined) visited.add(record.number);
  let next: number | undefined = record.supersededBy;
  let previous: number | undefined = record.number;
  while (next !== undefined) {
    if (visited.has(next)) {
      return [{ path, message: `supersession chain contains a cycle at decision ${next}` }];
    }
    visited.add(next);
    const target = decisions.get(next);
    if (target === undefined) {
      return [{ path, message: `"superseded-by: ${next}" references a missing decision` }];
    }
    // Numbers are assigned in creation order, so a successor is always the
    // later decision — the invariant `adrkit supersede` writes by refusing an
    // older replacement. A hand-edited backwards link fails here instead of
    // rendering as an ordinary chain.
    if (previous !== undefined && next <= previous) {
      return [{ path, message: `supersession must point at a later decision; decision ${previous} is superseded by older decision ${next}` }];
    }
    previous = next;
    // An accepted-then-archived terminal is a valid end, so only the status is
    // checked, not the folder: `archive` may retire a decision nothing
    // replaced, and the chain then leads into retired history by design. Code
    // citations (`@adr`) are the surface that must name current authority.
    if (target.status === 'implemented') return [];
    if (target.status !== 'superseded') {
      return [{ path, message: `supersession chain must end at an implemented decision; decision ${next} has status "${target.status}"` }];
    }
    // Parsed superseded records always have a successor; retain the guard for
    // callers supplying AdrRecord values directly.
    if (target.supersededBy === undefined) {
      return [{ path, message: `superseded decision ${next} has no superseded-by reference` }];
    }
    next = target.supersededBy;
  }
  return [];
}

/**
 * Repository-level checks for a single record: a `superseded-by: N` reference
 * must follow existing records without cycles to an implemented decision, and
 * no other surviving record may share its decision number — the same promise
 * `validateRepository` keeps, so `adrkit validate <name>` and the hook agree
 * with a full validate.
 */
export function validateRecordReferences(
  root: string,
  record: AdrRecord,
  records: AdrRecord[],
): ValidationIssue[] {
  const decisions = new Map<number, AdrRecord>();
  for (const candidate of records) {
    if (candidate.number !== undefined) {
      decisions.set(candidate.number, candidate);
    }
  }
  const issues: ValidationIssue[] = [];
  if (record.number !== undefined) {
    const path = relative(root, record.path);
    for (const candidate of records) {
      if (candidate.path !== record.path && candidate.number === record.number) {
        issues.push({ path, message: `duplicate decision number ${record.number}` });
        break;
      }
    }
  }
  issues.push(
    ...supersedeReferenceIssues(root, record, decisions),
    ...danglingReferenceIssues(relative(root, record.path), record, decisions),
  );
  return issues;
}

/**
 * A record body may name other decisions. The decision map mines those
 * references but silently drops the ones that resolve to nothing, so this
 * reports a reference to a decision number that does not exist. Only prose the
 * reader can see is mined — comment-masked lines and fenced code never count —
 * and the map's edge mining reads the same text. The record's own number is
 * not a reference, and the title line is not scanned because it is not a
 * section.
 */
function danglingReferenceIssues(
  path: string,
  record: AdrRecord,
  decisions: Map<number, AdrRecord>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const number of proseReferenceNumbers(visibleRecordText(record)).sort((a, b) => a - b)) {
    if (number === record.number || decisions.has(number)) continue;
    issues.push({ path, message: `body references decision ${number}, which does not exist` });
  }
  return issues;
}

/**
 * The decision numbers a visible text names, in the prose reference vocabulary
 * the decision map mines and danglingReferenceIssues checks: `ADR-12`, `ADR 4`,
 * `ADR12`. The lookbehind keeps terms that merely contain ADR — "MADR-12" and
 * the like — out of the reference vocabulary. A fresh regex per call keeps the
 * /g state out of shared mutable memory.
 */
export function proseReferenceNumbers(text: string): number[] {
  const pattern = /(?<![A-Za-z])ADR-?\s*([1-9]\d*)/g;
  const numbers = new Set<number>();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    numbers.add(Number(match[1]));
  }
  return [...numbers];
}

/** One surviving record that still names a decision slated for removal. */
export interface ReferenceSite {
  path: string;
  message: string;
}

/**
 * The records a removal of decision `number` would strand: a visible-prose
 * reference in another record's body or a `superseded-by` front-matter chain
 * naming it. The inverse of danglingReferenceIssues — it asks which records
 * name a number instead of which numbers a record misses. `adrkit delete` and
 * the pre-commit hook refuse a removal until this list is empty, so the
 * repository stays valid at every step, as the retirement commands refuse
 * stranded citations (ADR 46).
 */
export function recordsReferencing(
  root: string,
  records: readonly AdrRecord[],
  number: number,
): ReferenceSite[] {
  const sites: ReferenceSite[] = [];
  for (const record of records) {
    if (record.number === number) continue;
    const path = relative(root, record.path).replace(/\\/g, '/');
    if (record.supersededBy === number) {
      sites.push({ path, message: `superseded-by names deleted decision ${number}` });
    }
    if (proseReferenceNumbers(visibleRecordText(record)).includes(number)) {
      sites.push({ path, message: `body references decision ${number}` });
    }
  }
  return sites.sort((a, b) => a.path.localeCompare(b.path) || a.message.localeCompare(b.message));
}

/**
 * The repository's actual spelling of `prefix` when it differs only by case,
 * or undefined when the prefix exists exactly as written (or cannot be
 * checked). Scope matching compares case-sensitively on every platform, so a
 * prefix that only a case-insensitive filesystem can see — `src/Core` over
 * `src/core` on macOS or Windows — would validate clean and then never match
 * in `adrkit relevant`; this names the spelling that retrieval can.
 */
function caseDivergentSpelling(root: string, prefix: string): string | undefined {
  let dir = root;
  const actual: string[] = [];
  for (const segment of prefix.split('/')) {
    let entries: string[];
    try {
      entries = readdirSync(dir);
    } catch {
      return undefined;
    }
    if (entries.includes(segment)) {
      actual.push(segment);
      dir = join(dir, segment);
      continue;
    }
    const folded = entries.find((entry) => entry.toLowerCase() === segment.toLowerCase());
    return folded === undefined ? undefined : [...actual, folded].join('/');
  }
  return undefined;
}

/**
 * The records a deletion of repository file `path` would strand: a literal
 * `paths:` entry naming that exact file. The commit-time mirror of the
 * pathsIssues drift check — a literal entry can name only that file, so the
 * record is false until it changes, while a glob entry keeps governing
 * whatever still matches it (ADR 50).
 */
export function recordsScopedTo(
  root: string,
  records: readonly AdrRecord[],
  path: string,
): ReferenceSite[] {
  const sites: ReferenceSite[] = [];
  for (const record of records) {
    if (record.paths === undefined || !record.paths.includes(path)) continue;
    sites.push({
      path: relative(root, record.path).replace(/\\/g, '/'),
      message: `staged deletion of "${path}" strands its literal paths entry`,
    });
  }
  return sites;
}

export function formatIssues(issues: ValidationIssue[]): string {
  if (issues.length === 0) return 'OK';
  // Issue paths arrive with the platform separator (they come from node:path
  // math); the report speaks the repository's forward-slash convention.
  const lines = issues.map((issue) => `  ${issue.path.replace(/\\/g, '/')}: ${issue.message}`);
  return `found ${issues.length} issue${issues.length === 1 ? '' : 's'}:\n${lines.join('\n')}`;
}
