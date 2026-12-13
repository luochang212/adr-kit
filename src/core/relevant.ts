import { readdirSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { AdrRecord } from './adr.js';
import { gitListedFiles } from './git.js';
import { globMatches } from './glob.js';
import { listRecords } from './repository.js';

// @adr 23, 56 — this module is the scope retrieval those records define.

export interface RelevantMatch {
  record: AdrRecord;
  pattern: string;
}

export interface ScopeDiagnostic {
  path: string;
  message: string;
}

/** Complete acquisition is not proof that optional scopes cover all decisions. */
export interface RelevantResult {
  implemented: RelevantMatch[];
  proposed: RelevantMatch[];
  rejected: RelevantMatch[];
  diagnostics: ScopeDiagnostic[];
  unscopedCount: number;
  /** Directory inputs that were read as Git carries them, in input order. */
  carriedDirectories: string[];
}

/** One input's acquired paths: the input itself plus what a directory held. */
interface Acquisition {
  paths: string[];
  diagnostics: ScopeDiagnostic[];
  /** True when a directory came from Git's listing rather than a filesystem walk. */
  gitCarried: boolean;
}

const SKIPPED_DIRS = new Set(['.git', 'node_modules']);
const WALK_LIMIT = 2000;

function toPosix(path: string): string {
  return path.split(sep).join('/');
}

function truncated(input: string): ScopeDiagnostic {
  return { path: input, message: `directory search truncated after ${WALK_LIMIT} files; pass narrower paths` };
}

/** Walk the directory: the reader for a tree Git cannot describe. */
function walkDirectory(root: string, input: string, absolute: string, base: string): Acquisition {
  const acquisition: Acquisition = { paths: [base], diagnostics: [], gitCarried: false };
  const queue = [absolute];
  let fileCount = 0;
  for (let index = 0; index < queue.length; index += 1) {
    const dir = queue[index]!;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      acquisition.diagnostics.push({
        path: toPosix(relative(root, dir)) || '.',
        message: `cannot read directory: ${error instanceof Error ? error.message : String(error)}`,
      });
      continue;
    }
    for (const entry of entries) {
      const child = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) queue.push(child);
      } else if (entry.isFile() || entry.isSymbolicLink()) {
        // The scope names the link itself. Include it as a leaf without
        // following directory targets outside the walk or back into a loop.
        if (fileCount === WALK_LIMIT) {
          acquisition.diagnostics.push(truncated(input));
          return acquisition;
        }
        acquisition.paths.push(toPosix(relative(root, child)));
        fileCount += 1;
      }
    }
  }
  return acquisition;
}

/** Take the directory's files from Git's listing of what the repository carries. */
function carriedDirectory(input: string, base: string, listed: readonly string[]): Acquisition {
  const acquisition: Acquisition = { paths: [base], diagnostics: [], gitCarried: true };
  const prefix = base === '' ? '' : `${base}/`;
  let fileCount = 0;
  for (const path of listed) {
    if (!path.startsWith(prefix)) continue;
    if (fileCount === WALK_LIMIT) {
      acquisition.diagnostics.push(truncated(input));
      break;
    }
    acquisition.paths.push(path);
    fileCount += 1;
  }
  return acquisition;
}

/**
 * Missing paths remain valid planned files; other acquisition failures are explicit.
 * `carried` supplies Git's listing of the repository, read on first use so a
 * query of plain files never pays for it.
 */
export function candidatePaths(
  root: string,
  input: string,
  cwd: string,
  carried: () => string[] | undefined = () => gitListedFiles(root),
): Acquisition {
  const cleaned = input.replace(/\/+$/, '');
  const absolute = isAbsolute(cleaned) ? resolve(cleaned) : resolve(cwd, cleaned);
  const inside = relative(root, absolute);
  const outside = inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside);
  const base = outside ? toPosix(cleaned) : toPosix(inside);
  const paths = [base];
  const diagnostics: ScopeDiagnostic[] = [];
  let info;
  try {
    info = statSync(absolute);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      diagnostics.push({ path: input, message: `cannot inspect path: ${error instanceof Error ? error.message : String(error)}` });
    }
    return { paths, diagnostics, gitCarried: false };
  }
  if (!info.isDirectory()) return { paths, diagnostics, gitCarried: false };
  // Where Git describes the repository, a directory is read as Git carries it:
  // tracked files plus untracked files no ignore rule excludes, the corpus
  // `--base` and the citation scan already read. An ignored build output is
  // not part of what anyone checks out, and walking one spent the budget on
  // files no decision governs. A directory outside the ADR root is absent
  // from that listing, and a tree without Git has none; both are walked.
  const listed = outside ? undefined : carried();
  return listed === undefined
    ? walkDirectory(root, input, absolute, base)
    : carriedDirectory(input, base, listed);
}

/** The same scope matcher serves explicit paths and literal Git file inputs. */
export function relevantRecords(
  root: string,
  inputs: readonly string[],
  cwd: string,
  literalPaths = false,
): RelevantResult {
  const candidates = new Set<string>();
  const result: RelevantResult = {
    implemented: [], proposed: [], rejected: [], diagnostics: [], unscopedCount: 0,
    carriedDirectories: [],
  };
  let listing: string[] | undefined | null = null;
  const carried = (): string[] | undefined => {
    if (listing === null) listing = gitListedFiles(root);
    return listing;
  };
  for (const input of inputs) {
    const acquired: Acquisition = literalPaths
      ? { paths: [input], diagnostics: [], gitCarried: false }
      : candidatePaths(root, input, cwd, carried);
    acquired.paths.forEach((path) => candidates.add(path));
    result.diagnostics.push(...acquired.diagnostics);
    if (acquired.gitCarried) result.carriedDirectories.push(input);
  }

  const candidateList = [...candidates];
  // Frozen history is not an input to an active query, even when it is malformed.
  for (const record of listRecords(root, ['implemented', 'proposed', 'rejected'])) {
    if (record.paths === undefined || record.paths.length === 0) {
      result.unscopedCount += 1;
      continue;
    }
    for (const pattern of record.paths) {
      if (candidateList.some((candidate) => globMatches(pattern, candidate))) {
        const group = record.folder === 'implemented' ? result.implemented
          : record.folder === 'proposed' ? result.proposed : result.rejected;
        group.push({ record, pattern });
        break;
      }
    }
  }
  return result;
}
