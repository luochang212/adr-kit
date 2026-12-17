import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { todayStamp } from '../core/adr.js';
import { requireRoot } from '../core/config.js';
import { finishProposalMove, folderPath, readRecord, readStagedRecord, removeRecord, lookupRecord, writeRecord } from '../core/repository.js';
import { isStagedLifecycleMove, stampLifecycleMove } from '../core/templates.js';
import { formatIssues, validateRecord, validateRecordReferences, type ValidationIssue } from '../core/validate.js';

export function rejectCommand(query: string, reason: string, cwd: string): string {
  const root = requireRoot(cwd);
  const { record: proposal, allRecords } = lookupRecord(root, query, 'proposal');
  if (reason.trim().length === 0) {
    throw new Error('reject requires a non-empty --reason');
  }
  if (proposal.status !== 'proposed') {
    throw new Error('proposal is not ready to reject: status must be "proposed" in proposed/');
  }
  // A rejection needs the rationale it preserves, not an implementation plan
  // for a direction being abandoned. Keep checking the source metadata too,
  // so the lifecycle rewrite cannot silently discard invalid fields.
  const rejected = { ...proposal, folder: 'rejected' as const, status: 'rejected' as const, rejectionReason: reason.trim() };
  const issues = validateRecord(root, rejected);
  if (issues.length > 0) {
    throw new Error(`proposal is not ready to reject:\n${formatIssues(issues)}`);
  }
  // The same readiness gate `implement` and `adrkit validate <name>` apply:
  // structure plus cross-references. A rejection citing a missing decision
  // would fail validation, and the pre-commit hook, the moment it lands.
  let references: ValidationIssue[];
  let referencesChecked = true;
  try {
    references = validateRecordReferences(root, rejected, allRecords());
  } catch {
    // Resolution tolerated a corrupt sibling so this move can proceed, but the
    // reference gate needs the whole inventory. Pass without the gate and say
    // so: an invisible skip is a check silently switched off.
    references = [];
    referencesChecked = false;
  }
  if (references.length > 0) {
    throw new Error(`proposal is not ready to reject:\n${formatIssues(references)}`);
  }
  const unchecked = referencesChecked
    ? ''
    : '\nnote: body references were not checked because another record fails to parse; run "adrkit validate" once that record is fixed';
  const source = readRecord(proposal);
  const patch = {
    status: 'rejected',
    date: todayStamp(),
    reason: reason.trim(),
  };
  const target = join(folderPath(root, 'rejected'), proposal.fileName);
  if (existsSync(target)) {
    // Process death between writing the rejection and removing the proposal
    // is the one window the rollback below cannot cover; converge it the way
    // every lifecycle move does — finish only this move's own staged copy.
    const staged = readStagedRecord(target);
    if (staged !== undefined && isStagedLifecycleMove(source, staged, patch)) {
      removeRecord(proposal);
      return `resumed an interrupted reject: adr/proposed/${proposal.fileName} had already landed as adr/rejected/${proposal.fileName}; removed the proposal${unchecked}`;
    }
    throw new Error(
      `rejected record already exists: adr/rejected/${proposal.fileName}; ` +
      'an interrupted reject finishes only the copy it staged, so remove the file you do not want and run again',
    );
  }
  const content = stampLifecycleMove(source, patch);
  writeRecord(root, 'rejected', proposal.fileName, content);
  finishProposalMove(proposal, target, content, 'reject');
  return `rejected adr/proposed/${proposal.fileName} as adr/rejected/${proposal.fileName}${unchecked}`;
}
