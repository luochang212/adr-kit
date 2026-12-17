import { requireRoot } from '../core/config.js';
import { retireDecision } from '../core/retire.js';
import { resolveRecordForRetirement } from '../core/repository.js';

export function archiveCommand(query: string, reason: string, cwd: string): string {
  const root = requireRoot(cwd);
  const record = resolveRecordForRetirement(root, query);
  if (record.folder !== 'implemented' || record.status !== 'implemented') {
    throw new Error(`"${query}" must be an implemented decision; run "adrkit list" to see decisions`);
  }
  if (reason.trim().length === 0) throw new Error('archive requires a non-empty --reason');
  retireDecision(root, query, record, { reason: reason.trim() });
  return `archived adr/implemented/${record.fileName} as adr/archived/${record.fileName}`;
}
