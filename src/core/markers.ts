import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import type { AdrRecord } from './adr.js';
import { ADR_DIR } from './config.js';
import { gitListedFiles } from './git.js';
import { globMatches } from './glob.js';
import type { ValidationIssue } from './validate.js';

// @adr 26 — this module is the citation gate that record defines.
/**
 * Code cites the decision it implements with `@adr <number>`, so the link
 * between a record and its files runs both ways: `paths:` says which files a
 * decision governs, a citation says which decision a file follows. Validation
 * checks the citation still names a live implemented decision and that the
 * citing file sits inside that decision's scope — a citation left on a
 * superseded record is exactly the drift a file-level scope cannot see.
 *
 * Citations are optional: a record needs none, and a codebase may cite none.
 * Only the ones that exist are checked.
 */
const CITATION = /@adr\s+(\d+(?:\s*,\s*\d+)*)\b/gi;

/**
 * Code and configuration only: a prose example is not a citation. The list is
 * a whitelist — a citation in any other file type is never checked — so both
 * CLI references print it in full, and a test holds the copies together.
 */
export const SCANNED_EXTENSIONS: ReadonlySet<string> = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
  '.py', '.go', '.rs', '.java', '.kt', '.kts', '.cs', '.rb', '.php',
  '.c', '.h', '.cc', '.cpp', '.hpp', '.swift', '.scala',
  '.sh', '.bash', '.zsh', '.ps1', '.sql', '.proto',
  '.tf', '.dart', '.lua', '.gradle', '.groovy',
  '.clj', '.ex', '.exs', '.fs', '.fsx', '.vb', '.r', '.jl', '.zig', '.sol',
  '.vue', '.svelte', '.astro',
  // JSON itself has no comments; these two carry citations in comments.
  '.yml', '.yaml', '.toml', '.jsonc', '.json5',
]);

/** Dependency and build trees never carry the repository's own citations. */
const SKIPPED_DIRS = new Set([
  '.git', 'node_modules', 'dist', 'coverage', '.astro', '.next', 'target',
  'vendor', 'third_party', 'Pods', 'bower_components',
  '.venv', 'venv', '__pycache__', '.tox', '.mypy_cache', '.pytest_cache',
  '.gradle', '.yarn',
]);

/** A generated or vendored file this large is not a place a person cites a decision. */
const MAX_FILE_BYTES = 1024 * 1024;

/**
 * Whether the citation scan reads a repo-relative POSIX path: source
 * extensions only, never the record tree or the published site copy, never a
 * dependency or build directory. The pre-commit hook applies this to staged
 * paths so both surfaces read the same files.
 */
export function isCitationScanPath(path: string): boolean {
  const parts = path.split('/');
  if (parts[0] === ADR_DIR || parts[0] === 'site') return false;
  if (parts.slice(0, -1).some((part) => SKIPPED_DIRS.has(part))) return false;
  return SCANNED_EXTENSIONS.has(extname(parts[parts.length - 1]!).toLowerCase());
}

export interface Citation {
  /** 1-based line the citation appears on. */
  line: number;
  numbers: number[];
}

/** Every `@adr` citation in a text, keyed to the line it appears on. */
export function findCitations(text: string): Citation[] {
  const citations: Citation[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    const numbers = new Set<number>();
    for (const match of line.matchAll(CITATION)) {
      for (const part of match[1]!.split(',')) {
        const number = Number(part.trim());
        if (Number.isSafeInteger(number)) numbers.add(number);
      }
    }
    if (numbers.size > 0) {
      citations.push({ line: index + 1, numbers: [...numbers] });
    }
  });
  return citations;
}

/** Both the index and worktree check citations against repository-relative POSIX paths.
 * Diagnostics keep the caller's original path spelling. */
export function fileCitationIssues(
  path: string, text: string, byNumber: ReadonlyMap<number, AdrRecord>,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const posixPath = path.split(sep).join('/');
  for (const { line, numbers } of findCitations(text)) {
    for (const number of numbers) {
      const problem = citationProblem(byNumber.get(number), number, posixPath);
      if (problem !== undefined) issues.push({ path, message: `line ${line}: ${problem}` });
    }
  }
  return issues;
}

export function citationIssues(root: string, byNumber: ReadonlyMap<number, AdrRecord>): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const files = scannedFiles(root, issues).sort((a, b) =>
    relative(root, a).localeCompare(relative(root, b)));
  for (const file of files) {
    let text: string | undefined;
    try {
      text = readText(file);
    } catch (error) {
      issues.push({ path: relative(root, file), message: `cannot read file for ADR citations: ${error instanceof Error ? error.message : String(error)}` });
      continue;
    }
    if (text === undefined) continue;
    issues.push(...fileCitationIssues(relative(root, file), text, byNumber));
  }
  return issues;
}

/** One place code cites a decision. */
export interface CitationSite {
  path: string;
  line: number;
}

/** A scanned file the lookup could not read: a citation in it is neither found nor ruled out. */
export interface UnreadableCitationFile {
  path: string;
  message: string;
}

export interface CitationLookup {
  sites: CitationSite[];
  unreadable: UnreadableCitationFile[];
}

/**
 * Every file and line that cites `number`, and every scanned file that could
 * not be read. A lifecycle command reads this before retiring a decision:
 * moving the record would strand each of these citations, which the next
 * validation would then report. Reading the same corpus as validation is
 * what makes the refusal and that report agree — and validation fails on a
 * file it cannot read, so a removal reports one instead of passing over it.
 * `readFile` swaps the byte source — the pre-commit hook reads index blobs so
 * the check judges the commit's world, not the worktree's.
 */
export function scanCitationsTo(
  root: string,
  number: number,
  readFile: (file: string) => string | undefined = readText,
): CitationLookup {
  const lookup: CitationLookup = { sites: [], unreadable: [] };
  for (const file of scannedFiles(root, [])) {
    let text: string | undefined;
    try {
      text = readFile(file);
    } catch (error) {
      lookup.unreadable.push({
        path: relative(root, file).split(sep).join('/'),
        message: error instanceof Error ? error.message : String(error),
      });
      continue;
    }
    if (text === undefined) continue;
    for (const citation of findCitations(text)) {
      if (citation.numbers.includes(number)) {
        lookup.sites.push({ path: relative(root, file).split(sep).join('/'), line: citation.line });
      }
    }
  }
  lookup.sites.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line);
  lookup.unreadable.sort((a, b) => a.path.localeCompare(b.path));
  return lookup;
}

/** The citing sites alone, for a reader that treats an unreadable file as carrying none. */
export function citationsTo(
  root: string,
  number: number,
  readFile: (file: string) => string | undefined = readText,
): CitationSite[] {
  return scanCitationsTo(root, number, readFile).sites;
}

/**
 * The refusal for a removal whose citation check is incomplete, or undefined
 * when every scanned file was read. Skipping an unreadable file is how a
 * retirement strands a citation its own gate cannot see.
 */
export function uncheckedCitationsRefusal(
  query: string,
  number: number,
  unreadable: readonly UnreadableCitationFile[],
): string | undefined {
  if (unreadable.length === 0) return undefined;
  return `"${query}" cannot be checked for code citations: these files could not be read, ` +
    `and any of them may still cite ADR ${number}. Resolve the read error and run again:\n` +
    unreadable.map((file) => `  ${file.path}: ${file.message}`).join('\n');
}

/**
 * Why one citation is invalid, or undefined when it is valid. Shared by the
 * repository scan and the pre-commit hook, which reads staged text instead of
 * the working tree.
 */
export function citationProblem(record: AdrRecord | undefined, number: number, file: string): string | undefined {
  if (record === undefined) {
    return `cites ADR ${number}, which does not exist`;
  }
  if (record.status === 'superseded') {
    const successor = record.supersededBy === undefined ? '' : ` by ADR ${record.supersededBy}`;
    return `cites ADR ${number}, which was superseded${successor}`;
  }
  // A retired decision keeps `status: implemented` and moves to archived/.
  if (record.folder === 'archived') {
    return `cites ADR ${number}, which is archived`;
  }
  if (record.status !== 'implemented') {
    return `cites ADR ${number}, which is not an implemented decision`;
  }
  const paths = record.paths ?? [];
  if (paths.length > 0 && !paths.some((pattern) => globMatches(pattern, file))) {
    return `cites ADR ${number}, but the file is outside its paths (${paths.join(', ')})`;
  }
  return undefined;
}

function scannedFiles(root: string, issues: ValidationIssue[]): string[] {
  const listed = gitListedFiles(root);
  if (listed !== undefined) {
    const files: string[] = [];
    for (const path of listed) {
      if (!isCitationScanPath(path)) continue;
      const file = join(root, ...path.split('/'));
      try {
        // A tracked file deleted from the working tree is in the index and not
        // in the repository; a symlink is never read, as in the walk below.
        if (!lstatSync(file).isFile()) continue;
      } catch {
        continue;
      }
      files.push(file);
    }
    return files;
  }
  return [...walkFiles(root, issues)];
}

/**
 * The filesystem fallback for a repository git cannot describe: a directory
 * extracted from a tarball or a copy without `.git`. Ignore rules are unknown
 * here, so every directory not on the dependency skip list is walked.
 */
function* walkFiles(root: string, issues: ValidationIssue[]): Generator<string> {
  const queue = [root];
  for (let index = 0; index < queue.length; index += 1) {
    const dir = queue[index]!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      issues.push({ path: relative(root, dir) || '.', message: `cannot read directory for ADR citations: ${error instanceof Error ? error.message : String(error)}` });
      continue;
    }
    for (const entry of entries) {
      const child = join(dir, entry.name);
      if (entry.isDirectory()) {
        // adr/ holds the records themselves; the root site/ is the published
        // documentation surface, whose copy is prose like Markdown.
        if (dir === root && (entry.name === ADR_DIR || entry.name === 'site')) continue;
        if (!SKIPPED_DIRS.has(entry.name)) queue.push(child);
        continue;
      }
      // Symlinks are not followed: they can leave the repository or loop.
      if (!entry.isFile()) continue;
      if (SCANNED_EXTENSIONS.has(extname(entry.name).toLowerCase())) yield child;
    }
  }
}

/** The worktree byte source; exported for the hook's index-first fallback. */
export function readText(file: string): string | undefined {
  if (statSync(file).size > MAX_FILE_BYTES) return undefined;
  const bytes = readFileSync(file);
  // A NUL byte marks binary content that cannot hold a citation.
  if (bytes.includes(0)) return undefined;
  return bytes.toString('utf8');
}

/** A move must neither strand a citation nor ignore a file that may contain one. */
export function requireUncited(root: string, query: string, number: number, instruction: string): void {
  const { sites, unreadable } = scanCitationsTo(root, number);
  if (sites.length > 0) {
    throw new Error(
      `"${query}" is cited in code; ${instruction}:\n` +
      sites.map(site => `  ${site.path}:${site.line}`).join('\n'),
    );
  }
  const unchecked = uncheckedCitationsRefusal(query, number, unreadable);
  if (unchecked !== undefined) throw new Error(unchecked);
}
