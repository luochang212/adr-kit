import { hasMeaningfulBody, section } from '../core/adr.js';
import {
  parseDeliberation,
  renderDeliberationHtml,
  renderDeliberationMermaid,
  renderDeliberationText,
} from '../core/deliberation.js';
import { resolveRecord } from '../core/repository.js';

/** Render a record's optional `## Deliberation` design tree. */
export function renderTree(query: string, root: string, format: 'html' | 'mermaid' | 'text'): string {
  const record = resolveRecord(root, query);
  const body = section(record, 'Deliberation');
  if (body === undefined) {
    throw new Error(`"${record.title}" has no "## Deliberation" section to render`);
  }
  const nodes = parseDeliberation(body);
  if (nodes.length === 0) {
    // A section that exists but carries prose, a comment, or another bullet
    // style is not the same failure as a missing section, and the remedy differs.
    // The remedy travels with the message: a repository that installs adr-kit
    // has no `docs/` of its own to be sent to.
    throw new Error(hasMeaningfulBody(body)
      ? `"${record.title}" has content under "## Deliberation" but no "- " outline to render; write it as a nested "- " list, one node per line`
      : `"${record.title}" has an empty "## Deliberation" section; add a nested "- " outline`);
  }
  if (format === 'html') {
    return renderDeliberationHtml(nodes, record.title);
  }
  return format === 'mermaid' ? renderDeliberationMermaid(nodes) : renderDeliberationText(nodes);
}
