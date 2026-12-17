import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireRoot } from '../core/config.js';
import { gitHead, gitToplevel } from '../core/git.js';
import { buildDecisionGraph } from '../core/graph.js';
import { renderDecisionAtlas } from '../core/decision-atlas.js';
import { selectAtlasTheme } from '../core/atlas-theme.js';
import { listRecords } from '../core/repository.js';
import { renderMap } from './graph.js';
import { renderTree } from './tree.js';

/** The installed decision-atlas template the atlas renders into. */
const TEMPLATE_PATH = fileURLToPath(
  new URL('../../skills/adrkit-visualize/examples/decision-atlas.html', import.meta.url),
);

const FORMATS = ['mermaid', 'dot', 'text', 'html'] as const;
type AtlasFormat = (typeof FORMATS)[number];

/** Formats supported by a single record's deliberation tree. */
const TREE_FORMATS = ['html', 'mermaid', 'text'] as const;

export interface AtlasOptions {
  /** Write the output here instead of returning it. */
  out?: string;
  /** Select the standalone relationship map instead of the whole atlas. */
  map?: boolean;
  /** Render one record's deliberation tree instead of the whole atlas. */
  record?: string;
  /** Output format for the selected object; the full atlas supports HTML only. */
  format?: string;
  formalOnly?: boolean;
  /** Page copy language: `en` (default) or `zh`. */
  lang?: string;
  /** Full-atlas visual composition: folio, signal, or random (default signal). */
  theme?: string;
}

function isFormat(value: string): value is AtlasFormat {
  return (FORMATS as readonly string[]).includes(value);
}

function outputPath(cwd: string, out?: string): string | undefined {
  if (out === undefined) return undefined;
  if (out.trim().length === 0) {
    throw new Error('--out must name a file, not be empty');
  }
  const target = resolve(cwd, out);
  // An empty or directory target would otherwise surface as a raw EISDIR.
  if (existsSync(target) && statSync(target).isDirectory()) {
    throw new Error(`--out must name a file, not a directory: ${target}`);
  }
  if (!existsSync(dirname(target))) {
    throw new Error(`--out directory does not exist: ${dirname(target)}`);
  }
  return target;
}

function writeTarget(output: string, target: string | undefined, object: string, format: AtlasFormat): string {
  if (target === undefined) return output;
  writeFileSync(target, output);
  return `wrote ${object} (${format}) to ${target}`;
}

/**
 * A package.json or Git remote URL to a browser URL without `.git`.
 * Handles the forms real manifests use: `git+https://…`, `git@host:owner/repo`,
 * `ssh://git@host/owner/repo`, `git://host/owner/repo`, and the
 * `github:owner/repo` shorthand. The trailing slash is removed before `.git`
 * so `….git/` also normalizes.
 */
export function normalizeRepositoryUrl(value: string): string {
  return value
    .replace(/^git\+/, '')
    .replace(/^github:/, 'https://github.com/')
    .replace(/^git@([^:]+):/, 'https://$1/')
    .replace(/^(?:ssh|git):\/\/(?:git@)?([^/]+)\//, 'https://$1/')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '');
}

function projectMetadata(root: string) {
  let manifest: { name?: unknown; repository?: unknown } = {};
  const path = join(root, 'package.json');
  if (existsSync(path)) {
    try {
      manifest = JSON.parse(readFileSync(path, 'utf8')) ?? {};
    } catch {
      // Malformed package metadata falls back to Git.
    }
  }
  const { name, repository } = manifest;
  const url = typeof repository === 'string' ? repository
    : (repository as { url?: unknown } | undefined)?.url;
  return {
    projectName: typeof name === 'string' && name ? name : projectName(root),
    repositoryUrl: typeof url === 'string' && url ? normalizeRepositoryUrl(url) : originUrl(root),
  };
}

function originUrl(root: string): string {
  try {
    return normalizeRepositoryUrl(execFileSync('git', ['remote', 'get-url', 'origin'], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim());
  } catch {
    return '';
  }
}

/**
 * The name the page gives the project: package name, else the repository
 * folder name. A nested `adr/` root would otherwise name the page after the
 * subdirectory that holds it.
 */
function projectName(root: string): string {
  try {
    return basename(gitToplevel(root));
  } catch {
    // Not a Git repository: the ADR root is the best name available.
  }
  return basename(root);
}

/**
 * The one visualization command. No flags render the decision atlas from the
 * current records; `--record <name>` renders that decision's
 * deliberation tree; `--map` selects the standalone map. `--format` chooses
 * the selected object's encoding and never changes the object.
 */
export function atlasCommand(cwd: string, options: AtlasOptions = {}): string {
  const root = requireRoot(cwd);
  const format = options.format ?? 'html';
  if (!isFormat(format)) {
    throw new Error(`--format expects ${FORMATS.join(', ')}, not "${format}"`);
  }
  if (options.lang !== undefined && options.lang !== 'en' && options.lang !== 'zh') {
    throw new Error(`--lang expects en or zh, not "${options.lang}"`);
  }
  if (options.map === true && options.record !== undefined) {
    throw new Error('--map and --record are mutually exclusive');
  }
  if (options.lang !== undefined && (options.record !== undefined || options.map === true)) {
    throw new Error('--lang applies to the decision atlas page, not --record or --map');
  }
  if (options.theme !== undefined && (options.record !== undefined || options.map === true)) {
    throw new Error('--theme applies to the decision atlas page, not --record or --map');
  }
  if (options.record !== undefined) {
    if (format === 'dot') {
      throw new Error(`a deliberation tree supports only ${TREE_FORMATS.join(', ')}`);
    }
    if (options.formalOnly === true) {
      throw new Error('--formal-only requires --map');
    }
    const output = renderTree(options.record, root, format);
    return writeTarget(output, outputPath(cwd, options.out), 'deliberation tree', format);
  }

  if (options.map === true) {
    // Map links depend on the destination, so resolve it before rendering.
    const target = outputPath(cwd, options.out);
    return writeTarget(renderMap(root, format, options.formalOnly, target), target, 'decision map', format);
  }

  if (format !== 'html') {
    throw new Error(`the decision atlas supports only --format html; use --map --format ${format} for the decision map`);
  }
  if (options.formalOnly === true) {
    throw new Error('--formal-only requires --map');
  }
  const theme = selectAtlasTheme(options.theme);
  const records = listRecords(root, ['implemented', 'archived']);
  const page = renderDecisionAtlas({
    template: readFileSync(TEMPLATE_PATH, 'utf8'),
    records,
    graph: buildDecisionGraph(records),
    commit: gitHead(root) ?? 'HEAD',
    ...projectMetadata(root),
    language: options.lang === 'zh' ? 'zh' : 'en',
    theme,
  });
  return writeTarget(page, outputPath(cwd, options.out), 'decision atlas', format);
}
