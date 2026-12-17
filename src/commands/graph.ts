import { realpathSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listRecords } from '../core/repository.js';
import { buildDecisionGraph, dotGraph, mermaidGraph, textTree } from '../core/graph.js';
import { renderDecisionMapHtml } from '../core/graph-html.js';

/**
 * Record links resolve from the file the map is written to: a repository-
 * relative path while the map sits inside the repository, so it can be
 * committed and moved with it, and an absolute `file://` URL once it is written
 * outside, where a relative path could not resolve. Without `--out` the caller
 * is redirecting stdout, which only works for a map written into the repository.
 */
function recordHref(root: string, target: string | undefined): (recordPath: string) => string {
  if (target === undefined) return (recordPath) => recordPath;
  // Both sides go through the real path: a symlinked /tmp on macOS would
  // otherwise read as "outside the repository" for a map written inside it.
  const outDir = realpathSync(dirname(target));
  const rootReal = realpathSync(root);
  const inside = outDir === rootReal || outDir.startsWith(rootReal + sep);
  return (recordPath) => {
    const absolute = realpathSync(resolve(rootReal, recordPath));
    return inside
      ? relative(outDir, absolute).split(sep).join('/')
      : pathToFileURL(absolute).href;
  };
}

export function renderMap(
  root: string, format: 'html' | 'mermaid' | 'dot' | 'text', formalOnly = false, target?: string,
): string {
  const graph = buildDecisionGraph(listRecords(root), { formalOnly });
  // Both linked formats resolve record links against the output location;
  // dot and text carry no links. Without --out the caller is redirecting
  // stdout, which ADR 14 expects to happen only inside the repository.
  const href = format === 'html' || format === 'mermaid' ? recordHref(root, target) : undefined;
  return format === 'dot' ? dotGraph(graph)
    : format === 'text' ? textTree(graph)
    : format === 'html' ? renderDecisionMapHtml(graph, 'Decision map', href)
    : mermaidGraph(graph, href);
}
