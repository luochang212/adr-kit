import { requireRoot } from '../core/config.js';
import { FOLDERS, inventoryTotalsLine } from '../core/repository.js';
import { formatIssues, inspectRepository } from '../core/validate.js';

export interface StatusResult {
  valid: boolean;
  output: string;
}

export function statusCommand(cwd: string): StatusResult {
  const root = requireRoot(cwd);
  const { issues, records } = inspectRepository(root);
  const counts = { proposed: 0, implemented: 0, rejected: 0, archived: 0 };
  for (const record of records) {
    counts[record.folder] += 1;
  }

  const lines = ['Lifecycle', ''];
  for (const folder of FOLDERS) {
    lines.push(`  ${folder}: ${counts[folder]}`);
  }
  if (records.length > 0) {
    lines.push(`  ${inventoryTotalsLine(records)}`);
  }
  lines.push('');
  lines.push(issues.length === 0 ? 'validation: OK' : `validation: ${formatIssues(issues)}`);
  return { valid: issues.length === 0, output: lines.join('\n') };
}
