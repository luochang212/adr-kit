import { requireRoot } from '../core/config.js';
import { retireDecision } from '../core/retire.js';
import { resolveRecord, resolveRecordForRetirement } from '../core/repository.js';

export function supersedeCommand(query: string, byQuery: string, cwd: string): string {
  const root = requireRoot(cwd);
  const record = resolveRecordForRetirement(root, query);
  if (record.status === 'superseded') {
    const current = record.supersededBy ?? 0;
    throw new Error(
      `"${query}" is already superseded by ${current}; supersede that decision instead if it is now outdated`,
    );
  }

  const replacement = resolveRecord(root, byQuery);
  if (replacement.path === record.path) {
    throw new Error('a decision cannot supersede itself');
  }
  if (replacement.status !== 'implemented' || replacement.folder !== 'implemented') {
    throw new Error(`"--by ${byQuery}" must be an implemented decision; run "adrkit list" to see decisions`);
  }
  if (replacement.number === undefined) {
    throw new Error(`"--by ${byQuery}" has no decision number; run "adrkit list" to see decisions`);
  }

  if (record.status !== 'implemented' || record.folder !== 'implemented') {
    throw new Error(`"${query}" must be an implemented decision; run "adrkit list" to see decisions`);
  }
  // Numbers are assigned in creation order, so the record making a choice
  // obsolete is always the later one. Validation enforces the same invariant
  // on hand-edited records; refusing here keeps the command from being the
  // first writer of a backwards chain.
  if (record.number !== undefined && replacement.number <= record.number) {
    throw new Error(
      `"--by ${byQuery}" is decision ${replacement.number}, which is older than decision ${record.number}; ` +
        'a decision is superseded by a later one',
    );
  }
  retireDecision(root, query, record, { successor: replacement.number });
  return `superseded adr/implemented/${record.fileName} by adr/implemented/${replacement.fileName}; archived the old record`;
}
