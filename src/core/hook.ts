import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { decisionNumberFromFileName, parseAdrText, type AdrFolder, type AdrRecord } from './adr.js';
import { ADR_DIR, CONFIG_FILE, findAdrDirectory, findRoot, requireRoot } from './config.js';
import { gitChangedPaths, gitListedFiles, gitStagedDeletions, runGit } from './git.js';
import { citationProblem, citationsTo, findCitations, isCitationScanPath, readText } from './markers.js';
import { relevantRecords } from './relevant.js';
import { displayName, FOLDERS, listRecords } from './repository.js';
import {
  formatIssues,
  recordsReferencing,
  recordsScopedTo,
  validateRecord,
  validateRecordReferences,
  type ValidationIssue,
} from './validate.js';

const HOOK_MARKER = '# adrkit: managed pre-commit hook';

export interface HookCheckResult {
  ok: boolean;
  output: string;
}

function firstLine(error: unknown): string {
  return error instanceof Error ? error.message.split('\n')[0]! : String(error);
}

function isRecordPath(path: string): boolean {
  if (!path.startsWith(`${ADR_DIR}/`) || !path.endsWith('.md')) return false;
  const parts = path.slice(ADR_DIR.length + 1).split('/');
  return parts.length === 2 && (FOLDERS as readonly string[]).includes(parts[0]!);
}

/** The stable decision number of a numbered record path, if it carries one. */
function numberedPath(path: string): number | undefined {
  const parts = path.slice(ADR_DIR.length + 1).split('/');
  if (parts.length !== 2 || (parts[0] !== 'implemented' && parts[0] !== 'archived')) return undefined;
  return decisionNumberFromFileName(parts[1]!);
}

function hooksDir(root: string): string {
  const out = runGit(root, ['rev-parse', '--git-path', 'hooks']).trim();
  return isAbsolute(out) ? out : resolve(root, out);
}

/** The staged blob of `path`, or undefined when the index has no such file (a deletion). */
function stagedText(root: string, prefix: string, path: string): string | undefined {
  try {
    return runGit(root, ['show', `:${prefix}${path}`]);
  } catch {
    return undefined;
  }
}

/**
 * The commit's bytes for a file: the index blob for anything tracked, where a
 * staged fix counts and an unstaged one does not, falling back to the worktree
 * copy for files Git does not index — the surface the post-commit validate
 * scans. This is the deletion checks' reader, so a removal is judged in the
 * same world the staged-citation loop below already uses.
 */
function commitWorldText(root: string, prefix: string): (file: string) => string | undefined {
  return (file) => {
    const path = relative(root, file).split(sep).join('/');
    const blob = stagedText(root, prefix, path);
    if (blob !== undefined) return blob.includes('\0') ? undefined : blob;
    return readText(file);
  };
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * The pre-commit check: hard-fail on staged records and citations that are
 * objectively invalid, then show which active decisions govern the staged
 * files. It never fails on "no record was written" — a hook cannot observe
 * whether a choice was settled, so that judgment stays with the committer.
 */
export function hookCheck(cwd: string): HookCheckResult {
  const root = findRoot(cwd);
  if (root === undefined) {
    const adrDir = findAdrDirectory(cwd);
    if (adrDir === undefined) return { ok: true, output: '' };
    // Fail open, but say so: a missing config is a disabled gate, not "no
    // repository", and an invisible skip is a check silently switched off.
    return {
      ok: true,
      output: `adrkit pre-commit: skipped the record checks; ${ADR_DIR}/${CONFIG_FILE} is missing (run "adrkit init ${dirname(adrDir)}" to repair it)`,
    };
  }

  let staged: string[];
  let deletions: Set<string>;
  let prefix: string;
  try {
    staged = gitChangedPaths(root, { staged: true });
    // Deletions come from the diff, not from a failed read: a blob the output
    // buffer cannot hold is unreadable, not gone.
    deletions = new Set(gitStagedDeletions(root));
    // The index spells paths from the repository root, while the staged list
    // is relative to the ADR root; the prefix bridges a nested adr/ directory.
    prefix = runGit(root, ['rev-parse', '--show-prefix']).trim();
  } catch (error) {
    // Fail open — a Git state this tool cannot read must not brick the
    // commit — but say so: an invisible skip is a check silently switched off.
    return {
      ok: true,
      output: `adrkit pre-commit: skipped the record checks; cannot read Git state: ${firstLine(error)}`,
    };
  }
  if (staged.length === 0) return { ok: true, output: '' };

  const issues: ValidationIssue[] = [];
  let records: AdrRecord[] = [];
  try {
    records = listRecords(root);
  } catch (error) {
    issues.push({ path: ADR_DIR, message: `cannot read the record inventory: ${firstLine(error)}` });
  }
  // The corpus this commit leaves behind: a record whose removal is staged is
  // not a survivor, so the duplicate, stranding, and scope checks below judge
  // the post-commit state rather than the worktree.
  records = records.filter(
    (record) => !deletions.has(relative(root, record.path).split(sep).join('/')),
  );
  // Citations are read from the index, so the decisions they name are counted
  // from the same world (the one ADR 46 defines): a record the index carries
  // is not missing, and a staged record counts at its staged bytes even when
  // the worktree copy is gone or stale. Worktree records stay as the floor
  // for numbers this commit does not touch.
  const byNumber = new Map<number, AdrRecord>();
  for (const record of records) {
    if (record.number !== undefined) byNumber.set(record.number, record);
  }
  for (const path of gitListedFiles(root) ?? []) {
    if (!isRecordPath(path) || deletions.has(path)) continue;
    const text = stagedText(root, prefix, path);
    if (text === undefined) continue;
    try {
      const record = parseAdrText(text, join(root, path));
      record.folder = path.split('/')[1] as AdrFolder;
      if (record.number !== undefined) byNumber.set(record.number, record);
      // The index blob is what this commit leaves behind, so the survivor list
      // the deletion checks read holds the staged copy, not a worktree twin an
      // unstaged edit could have changed.
      const worktree = records.findIndex((candidate) => candidate.path === record.path);
      if (worktree === -1) records.push(record);
      else records[worktree] = record;
    } catch {
      // The staged-record loop below reports unparseable records.
    }
  }

  const stagedRecordPaths = staged.filter((path) => isRecordPath(path));
  // Numbers that survive elsewhere in this commit: a rename stages the old
  // path's deletion and the new path's addition, and the number never leaves
  // the index. Only a deletion with no staged successor erases the number.
  const keptNumbers = new Set<number>();
  for (const path of stagedRecordPaths) {
    const number = numberedPath(path);
    if (number !== undefined && !deletions.has(path)) keptNumbers.add(number);
  }

  for (const path of stagedRecordPaths) {
    if (deletions.has(path)) {
      const number = numberedPath(path);
      if (number !== undefined && !keptNumbers.has(number)) {
        // A deletion is a defect only when it strands something: adrkit
        // delete refuses the same references before removing the record, so
        // a removal that went through it passes here, and a manual rm that
        // left references behind fails with their list. Archived records are
        // checked identically (ADR 55). Objective defects only — the deletion
        // itself is the committer's deliberate move.
        for (const site of citationsTo(root, number, commitWorldText(root, prefix))) {
          issues.push({ path: site.path, message: `line ${site.line}: cites the deleted ADR ${number}` });
        }
        for (const site of recordsReferencing(root, records, number)) {
          issues.push({ path: site.path, message: `${site.message}, which this commit deletes` });
        }
      }
      continue;
    }
    const text = stagedText(root, prefix, path);
    if (text === undefined) {
      issues.push({ path, message: 'cannot read the staged record from the index' });
      continue;
    }
    let record: AdrRecord;
    try {
      record = parseAdrText(text, join(root, path));
      // The parser cannot know the folder; the path is the only source.
      record.folder = path.split('/')[1] as AdrFolder;
    } catch (error) {
      issues.push({ path, message: firstLine(error) });
      continue;
    }
    issues.push(...validateRecord(root, record));
    if (records.length > 0) issues.push(...validateRecordReferences(root, record, records));
  }

  // A staged deletion strands a scope only when the deleted path is itself a
  // literal `paths:` entry (recordsScopedTo); a glob entry keeps governing
  // whatever still matches. A record staged in this commit was already
  // drift-checked against the working tree above, so it reports once, not
  // twice.
  const stagedRecordTexts = new Set(
    stagedRecordPaths.filter((path) => !deletions.has(path)),
  );
  for (const path of deletions) {
    if (isRecordPath(path)) continue;
    for (const site of recordsScopedTo(root, records, path)) {
      if (stagedRecordTexts.has(site.path)) continue;
      issues.push({ path: site.path, message: site.message });
    }
  }

  for (const path of staged) {
    if (isRecordPath(path) || !isCitationScanPath(path)) continue;
    const text = stagedText(root, prefix, path);
    if (text === undefined || text.includes('\0')) continue;
    for (const citation of findCitations(text)) {
      for (const number of citation.numbers) {
        const problem = citationProblem(byNumber.get(number), number, path);
        if (problem !== undefined) issues.push({ path, message: `line ${citation.line}: ${problem}` });
      }
    }
  }

  if (issues.length > 0) {
    return {
      ok: false,
      output: [
        'adrkit pre-commit: the staged records or citations are invalid.',
        '',
        formatIssues(issues),
        '',
        'Fix them, or bypass once with "git commit --no-verify".',
      ].join('\n'),
    };
  }

  const result = relevantRecords(root, staged, root, true);
  const lines = [`adrkit pre-commit: ${staged.length} staged file(s).`];
  if (result.implemented.length > 0) {
    lines.push('', 'Governed by active decisions:');
    for (const { record, pattern } of result.implemented) {
      lines.push(`  ${displayName(record)}  [${pattern}]`);
    }
    lines.push('', "If this change makes a claim in those records false, update that claim in this commit. Changes within implementation freedom need no ADR update.");
  } else {
    lines.push('', 'No active record scopes the staged files; scope matching is not full-text search.');
  }
  lines.push('If important constraints or reasons would otherwise be lost, preserve them with "adrkit propose" (unshipped), "adrkit record" (shipped), or "adrkit note" (candidate). Routine edits need no record or note.');
  return { ok: true, output: lines.join('\n') };
}

/** Write the managed pre-commit hook, refusing to replace a hook adr-kit does not own. */
export function hookInstall(cwd: string, entry?: string): string {
  const root = requireRoot(cwd);
  let dir: string;
  try {
    dir = hooksDir(root);
  } catch (error) {
    throw new Error(`cannot locate the Git hooks directory: ${firstLine(error)}`);
  }
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'pre-commit');
  if (existsSync(file) && !readFileSync(file, 'utf8').includes(HOOK_MARKER)) {
    throw new Error(`refusing to replace ${file}: it is not managed by adr-kit; move it aside first`);
  }
  // The entry the CLI passes is absolute, but a library caller may hand a
  // relative one; resolve it against the command's cwd, not the process's,
  // so both checks and the emitted path agree.
  const resolved = entry === undefined
    ? undefined
    : (() => {
      const absolute = resolve(cwd, entry);
      return existsSync(absolute) ? realpathSync(absolute) : absolute;
    })();
  const command = resolved === undefined ? 'adrkit' : `node ${shellQuote(resolved)}`;
  // Letting exec fail alone surfaces a bare module-loader trace; fail closed
  // with the remedy instead.
  const guard = resolved === undefined
    ? ''
    : `if [ ! -f ${shellQuote(resolved)} ]; then\n`
      + `  echo 'adrkit pre-commit: the checker this hook points at is gone.' >&2\n`
      + `  echo 'Reinstall it ("adrkit hook install"), remove the hook ("adrkit hook uninstall"), or bypass once with "git commit --no-verify".' >&2\n`
      + `  exit 1\nfi\n`;
  // Git runs a hook from the top of the working tree, which for a repository
  // whose adr/ sits below the root is not the ADR root. Change into the root
  // the hook was installed for, so discovery finds the records. Resolve the
  // top level at commit time so a linked worktree checks its own tree.
  const prefix = runGit(root, ['rev-parse', '--show-prefix']).trim();
  writeFileSync(
    file,
    `#!/bin/sh\n${HOOK_MARKER}\n# Installed by \`adrkit hook install\`; remove with \`adrkit hook uninstall\`.\ncd "$(git rev-parse --show-toplevel)"/${shellQuote(prefix)} || exit 1\n${guard}exec ${command} hook run\n`,
    { mode: 0o755 },
  );
  chmodSync(file, 0o755);
  return `installed the pre-commit hook at ${file}`;
}

/** Remove the managed pre-commit hook, leaving a hook adr-kit does not own untouched. */
export function hookUninstall(cwd: string): string {
  const root = requireRoot(cwd);
  let dir: string;
  try {
    dir = hooksDir(root);
  } catch (error) {
    throw new Error(`cannot locate the Git hooks directory: ${firstLine(error)}`);
  }
  const file = join(dir, 'pre-commit');
  if (!existsSync(file)) return 'no pre-commit hook is installed';
  if (!readFileSync(file, 'utf8').includes(HOOK_MARKER)) {
    throw new Error(`refusing to remove ${file}: it is not managed by adr-kit`);
  }
  rmSync(file);
  return `removed the pre-commit hook at ${file}`;
}
