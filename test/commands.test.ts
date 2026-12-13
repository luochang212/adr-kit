import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { implementCommand } from '../src/commands/implement.js';
import { archiveCommand } from '../src/commands/archive.js';
import { deleteCommand } from '../src/commands/delete.js';
import { supersedeCommand } from '../src/commands/supersede.js';
import { atlasCommand } from '../src/commands/atlas.js';
import { configCommand } from '../src/commands/config.js';
import { recordCommand } from '../src/commands/record.js';
import { initCommand } from '../src/commands/init.js';
import { instructionsCommand } from '../src/commands/instructions.js';
import { listCommand } from '../src/commands/list.js';
import { relevantCommand } from '../src/commands/relevant.js';
import { proposeCommand } from '../src/commands/propose.js';
import { rejectCommand } from '../src/commands/reject.js';
import { showCommand } from '../src/commands/show.js';
import { updateCommand } from '../src/commands/update.js';
import { validateCommand } from '../src/commands/validate.js';
import { todayStamp } from '../src/core/adr.js';
import { installedWithNotice, readConfig } from '../src/core/config.js';
import { standingOrdersSection } from '../src/core/tool-integrations.js';
import { listProposals, listRecords as allRecords } from '../src/core/repository.js';
import { displayWidth } from '../src/core/view-text.js';
import { VERSION } from '../src/version.js';

const tempDirs: string[] = [];
const listRecords = (root: string) => allRecords(root).filter((record) => record.number !== undefined);

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'adrkit-repo-'));
  tempDirs.push(dir);
  initCommand(dir);
  return dir;
}

function draftPath(root: string, fileName: string): string {
  return join(root, 'adr', 'proposed', fileName);
}

/** The path of the sole pending draft (used right after `proposeCommand`). */
function pendingDraftPath(root: string): string {
  const draft = listProposals(root)[0];
  if (draft === undefined) throw new Error('no draft found');
  return draftPath(root, draft.fileName);
}

/** Fill the sole pending draft with real content so `implement` can promote it. */
function fillDraft(root: string): string {
  const file = pendingDraftPath(root);
  const content = `---
status: proposed
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: Use SQLite

## Problem

We need durable local storage.

## Proposal

Use SQLite.

## Alternatives considered

- **JSON files**: rejected because they do not scale for queries.

## Acceptance criteria

Sessions survive restart.

## Risks

Native dependency.
`;
  writeFileSync(file, content);
  return file;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

/** Two shipped decisions (1 Use SQLite, 2 Use Postgres); the second's body names the first in prose. */
function implementTwoDecisions(root: string, extraDecisionText = ''): void {
  for (const title of ['Use SQLite', 'Use Postgres']) {
    proposeCommand(title, root);
    fillDraft(root);
    const draft = pendingDraftPath(root);
    writeFileSync(draft, readFileSync(draft, 'utf8').replace('# ADR: Use SQLite', `# ADR: ${title}`));
    implementCommand(title, root, 'human', 'human');
  }
  if (extraDecisionText.length > 0) {
    const follower = join(root, 'adr', 'implemented', '2-use-postgres.md');
    writeFileSync(follower, readFileSync(follower, 'utf8').replace('## Decision\n\nUse SQLite.', `## Decision\n\nUse SQLite. ${extraDecisionText}`));
  }
}

describe('initCommand', () => {
  it('creates the ADR Kit directory layout', () => {
    const root = makeRepo();
    expect(existsSync(join(root, 'adr', 'config.yaml'))).toBe(true);
    expect(existsSync(join(root, 'adr', 'implemented'))).toBe(true);
    expect(existsSync(join(root, 'adr', 'proposed'))).toBe(true);
    expect(existsSync(join(root, 'adr', 'rejected'))).toBe(true);
    expect(existsSync(join(root, 'adr', 'archived'))).toBe(true);
    expect(existsSync(join(root, 'adr', '.gitignore'))).toBe(false);
  });

  it('keeps the dogfooded adr/README.md identical to the generated one', () => {
    const root = makeRepo();
    const generated = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    const committed = readFileSync(fileURLToPath(new URL('../adr/README.md', import.meta.url)), 'utf8');
    expect(committed).toBe(generated);
  });

  it('opens the generated README with the failure-mode framing', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    // An agent entering adr/ must meet the why before the rules: the two
    // failure modes are what teach it to recognize the settle moment.
    expect(readme).toContain("repository's memory against two agent failure modes");
    expect(readme.indexOf('failure modes')).toBeLessThan(readme.indexOf('Records follow the lifecycle folders'));
  });

  it('refuses to initialize twice', () => {
    const root = makeRepo();
    expect(() => initCommand(root)).toThrow(/already exists/);
    expect(() => initCommand(root)).toThrow('adrkit update');
    expect(() => initCommand(root)).toThrow('adrkit list');
  });

  it('does not label implemented as current truth in the generated README', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    expect(readme).not.toContain('current truth');
    expect(readme).toContain('retired history');
  });

  it('states the record-worthiness bar and the checked deletion path in the generated README', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    // The bar tells a new agent what belongs here before the rules do, and the
    // deletion paragraph names the ledger that keeps removed numbers safe.
    expect(readme).toContain('vetoing work');
    expect(readme).toContain('is bookkeeping: delete it, never archive it');
    expect(readme).toContain('adrkit supersede');
    expect(readme).toContain('adrkit delete, never by hand');
    expect(readme).toContain('adr/.decision-sequence');
    expect(readme).not.toContain('Archived records are never deleted');
    // "Archived records included" could be read as "references from archived
    // records count"; the rule is that an archived record faces the same checks.
    expect(readme).toContain('applies the same checks to an archived record');
  });

  it('separates bookkeeping from retired guidance in the generated README', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    // A retired decision vetoes nothing either. Read as one rule, "delete
    // whatever vetoes nothing" sends an agent to delete guidance that once
    // governed, which is the case the archive exists for.
    expect(readme).toContain('never vetoed a change is bookkeeping: delete it, never archive it.');
    expect(readme).toContain('A record that once guided work and no longer does is archived, not deleted.');
    expect(readme).not.toContain('A record that vetoes nothing is bookkeeping');
  });

  it('documents the created and description fields in the generated README', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    expect(readme).toContain('created: YYYY-MM-DD');
    expect(readme).toContain('A required description');
    expect(readme).toContain('never re-stamped');
  });

  it('documents the decided-by field in the generated README', () => {
    const root = makeRepo();
    const readme = readFileSync(join(root, 'adr', 'README.md'), 'utf8');
    // Collapse whitespace so the assertion pins the rule, not where the
    // generated prose happens to wrap.
    const flat = readme.replace(/\s+/g, ' ');
    expect(flat).toContain('raised-by: human | agent');
    expect(flat).toContain('decided-by: human | agent');
    // The generated README is where a repository's readers meet the fields, so
    // it must state the single-source boundary rather than a co-signed one.
    expect(flat).toContain('provenance declarations');
    expect(flat).toContain('not proof of approval');
  });
});

describe('decided-by declaration', () => {
  it('writes both declarations between date and created', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    const lines = readFileSync(join(root, 'adr', 'implemented', '1-use-sqlite.md'), 'utf8').split(
      /\r?\n/,
    );
    expect(lines[1]).toBe('status: implemented');
    expect(lines[2]).toBe(`date: ${todayStamp()}`);
    expect(lines[3]).toBe('description: ""');
    expect(lines[4]).toBe('raised-by: human');
    expect(lines[5]).toBe('decided-by: human');
    expect(lines[6]).toBe(`created: ${todayStamp()}`);
  });

  it('records an autonomous decision as agent', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'agent', 'human');
    expect(readFileSync(join(root, 'adr', 'implemented', '1-use-sqlite.md'), 'utf8')).toContain(
      'decided-by: agent',
    );
  });

  it('writes no decided-by into a fresh draft', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const draft = readFileSync(draftPath(root, `${todayStamp()}-use-sqlite.md`), 'utf8');
    expect(draft).not.toContain('decided-by');
    expect(draft).not.toContain('raised-by');
  });
});

describe('the CLI requires an explicit declaration', () => {
  /**
   * Run main inside the repo, capturing the message main prints after it
   * catches. The exit code is read before it is restored, so every assertion
   * can prove the command failed rather than only that it printed a warning.
   */
  function runMain(args: string[], root: string): { message: string; exitCode: number | undefined } {
    const previousCwd = process.cwd();
    const previousExitCode = process.exitCode;
    const originalError = console.error;
    const errors: string[] = [];
    console.error = (message?: unknown) => {
      errors.push(String(message));
    };
    try {
      process.chdir(root);
      process.exitCode = undefined;
      main(args);
      return { message: errors.join('\n'), exitCode: process.exitCode };
    } finally {
      console.error = originalError;
      process.exitCode = previousExitCode;
      process.chdir(previousCwd);
    }
  }

  it('refuses record without --decided-by', () => {
    const root = makeRepo();
    const { message, exitCode } = runMain(['record', 'Use SQLite'], root);
    expect(message).toContain('--decided-by is required');
    expect(exitCode).toBe(1);
  });

  it('refuses implement without --decided-by', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const { message, exitCode } = runMain(['implement', 'Use SQLite'], root);
    expect(message).toContain('--decided-by is required');
    expect(exitCode).toBe(1);
  });

  it('names both implemented values when the declaration is invalid', () => {
    const root = makeRepo();
    const { message, exitCode } = runMain(['record', 'Use SQLite', '--decided-by', 'robot'], root);
    expect(message).toContain('must be "human" or "agent", got "robot"');
    expect(exitCode).toBe(1);
  });

  it('states the boundary without inviting a co-signed value', () => {
    const root = makeRepo();
    const { message } = runMain(['record', 'Use SQLite'], root);
    // The prompt is the only place a caller meets the rule before writing, so
    // it has to carry the real boundary: one source per record, and a person
    // merely letting an agent's choice through does not make it human.
    expect(message).toContain('a person determined the direction');
    expect(message).toContain('changed a proposal');
    expect(message).not.toContain('approved the one you proposed');
  });

  it('records what the caller declared', () => {
    const root = makeRepo();
    runMain(['record', 'Use SQLite', '--decided-by', 'agent', '--raised-by', 'human'], root);
    const record = readFileSync(join(root, 'adr', 'implemented', '1-use-sqlite.md'), 'utf8');
    expect(record).toContain('decided-by: agent');
    expect(record).toContain('raised-by: human');
  });

  it('rejects --decided-by on a command that takes no declaration', () => {
    const root = makeRepo();
    const { message, exitCode } = runMain(['list', '--decided-by', 'human'], root);
    expect(message).toContain('does not take --decided-by');
    expect(message).not.toContain('--decided-by is required');
    expect(exitCode).toBe(1);
  });

  it('refuses record without --raised-by once --decided-by is given', () => {
    const root = makeRepo();
    const { message, exitCode } = runMain(['record', 'Use SQLite', '--decided-by', 'human'], root);
    expect(message).toContain('--raised-by is required');
    expect(exitCode).toBe(1);
  });

  it('refuses implement without --raised-by once --decided-by is given', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const { message, exitCode } = runMain(['implement', 'Use SQLite', '--decided-by', 'human'], root);
    expect(message).toContain('--raised-by is required');
    expect(exitCode).toBe(1);
  });

  it('rejects --raised-by on a command that takes no declaration', () => {
    const root = makeRepo();
    const { message, exitCode } = runMain(['list', '--raised-by', 'human'], root);
    expect(message).toContain('does not take --raised-by');
    expect(exitCode).toBe(1);
  });
});

describe('propose and implement', () => {
  it('requires removing a draft-supplied declaration before promotion', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const valid = readFileSync(file, 'utf8');
    const invalid = valid.replace('status: proposed', 'status: proposed\ndecided-by: human');
    writeFileSync(file, invalid);

    expect(() => implementCommand('Use SQLite', root, 'agent', 'human')).toThrow(
      'unshipped records must not include "decided-by"',
    );
    expect(readFileSync(file, 'utf8')).toBe(invalid);
    // A refused promotion writes nothing: the draft is the only record on disk.
    expect(listRecords(root)).toEqual([]);
    expect(listProposals(root)).toHaveLength(1);

    writeFileSync(file, valid);
    implementCommand('Use SQLite', root, 'agent', 'human');
    expect(existsSync(file)).toBe(false);
    expect(readFileSync(join(root, 'adr/implemented/1-use-sqlite.md'), 'utf8')).toContain(
      'decided-by: agent',
    );
    expect(validateCommand(root).valid).toBe(true);
  });

  it('creates a draft that accept refuses to promote until alternatives are written', () => {
    const root = makeRepo();
    const output = proposeCommand('Use SQLite', root);
    expect(output).toContain('adr/proposed/');
    const draft = readFileSync(draftPath(root, `${todayStamp()}-use-sqlite.md`), 'utf8');
    expect(draft.split(/\r?\n/)[2]).toBe(`date: ${todayStamp()}`);
    // Drafts are outside the validate surface; the gate is accept.
    expect(validateCommand(root).valid).toBe(false);
    expect(() => implementCommand('Use SQLite', root, 'human', 'human')).toThrow(/Alternatives considered/);
  });

  it('accepts a filled draft and assigns the next decision number', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).toContain('adr/implemented/1-use-sqlite.md');

    const records = listRecords(root);
    expect(records).toHaveLength(1);
    expect(records[0]!.folder).toBe('implemented');
    const implemented = readFileSync(join(root, 'adr', 'implemented', '1-use-sqlite.md'), 'utf8');
    expect(implemented.split(/\r?\n/)[2]).toBe(`date: ${todayStamp()}`);
    expect(validateCommand(root).valid).toBe(true);
  });

  it('steers a new caller to declare, in both the init and propose output', () => {
    // These lines are the agent's steer at the moment it creates work. Init's
    // sample is deliberately concrete. Propose's suggestion is tied to the
    // proposal just created, so it must keep both declarations open instead of
    // inviting an agent to label its own judgment as human.
    const dir = mkdtempSync(join(tmpdir(), 'adrkit-steer-'));
    tempDirs.push(dir);
    const init = initCommand(dir);
    expect(init).toContain('--raised-by human');
    expect(init).toContain('--decided-by human');
    const proposed = proposeCommand('Use SQLite', dir);
    expect(proposed).toContain('--raised-by <human|agent>');
    expect(proposed).toContain('--decided-by <human|agent>');
    expect(proposed).not.toContain('--raised-by human');
    expect(proposed).toContain('When the work ships');
  });

  it('records the declared value on implemented and never on drafts', () => {
    // The declaration lives in the record itself: a decision carries what the
    // caller supplied, and a draft has no decision to attribute.
    const root = makeRepo();
    recordCommand('Agent call', root, 'agent', 'human');
    proposeCommand('Use SQLite', root);
    expect(listRecords(root)[0]!.decidedBy).toBe('agent');
    expect(listRecords(root)[0]!.raisedBy).toBe('human');
    expect(listProposals(root)[0]!.decidedBy).toBeUndefined();
    expect(listProposals(root)[0]!.raisedBy).toBeUndefined();
  });

  it('warns when the implement rewrite drops prose between the title and the first section', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const draft = readFileSync(file, 'utf8');
    writeFileSync(
      file,
      draft.replace('# ADR: Use SQLite\n', '# ADR: Use SQLite\n\nA hand-written preamble worth keeping.\n'),
    );
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).toContain('warning: dropped prose between the title and the first section');
    const implemented = readFileSync(join(root, 'adr', 'implemented', '1-use-sqlite.md'), 'utf8');
    expect(implemented).not.toContain('hand-written preamble');
  });

  it('does not warn when only a comment sits between the title and the first section', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const draft = readFileSync(file, 'utf8');
    writeFileSync(
      file,
      draft.replace('# ADR: Use SQLite\n', '# ADR: Use SQLite\n\n<!-- draft note only -->\n'),
    );
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).not.toContain('warning: dropped prose');
  });

  it('rejects a draft and leaves no record', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = draftPath(root, `${todayStamp()}-use-sqlite.md`);
    expect(existsSync(file)).toBe(true);
    fillDraft(root);
    const output = rejectCommand('Use SQLite', 'we prefer files', root);
    expect(output).toContain('adr/rejected/');
    expect(existsSync(file)).toBe(false);
    expect(allRecords(root)[0]?.rejectionReason).toBe('we prefer files');
    expect(listProposals(root)).toEqual([]);
  });

  it('requires a reason before formally rejecting a proposal', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = draftPath(root, `${todayStamp()}-use-sqlite.md`);
    expect(() => rejectCommand('Use SQLite', '', root)).toThrow('--reason');
    expect(existsSync(file)).toBe(true);
  });

  it('rejects a proposal without requiring its abandoned acceptance criteria or risks', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    writeFileSync(file, readFileSync(file, 'utf8')
      .replace('Sessions survive restart.', '<!-- not planned -->')
      .replace('Native dependency.', '<!-- not assessed -->'));
    expect(validateCommand(root).valid).toBe(false);
    expect(() => implementCommand('Use SQLite', root, 'human', 'human')).toThrow(/Acceptance criteria/);
    expect(rejectCommand('Use SQLite', 'we prefer files', root)).toContain('adr/rejected/');
    expect(existsSync(file)).toBe(false);
    const rejected = allRecords(root)[0]!;
    expect(rejected.rejectionReason).toBe('we prefer files');
    expect(readFileSync(rejected.path, 'utf8')).toContain('<!-- not assessed -->');
    expect(validateCommand(root).valid).toBe(true);
  });

  it('still refuses to reject a proposal without written alternatives', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const content = readFileSync(file, 'utf8').replace(
      '- **JSON files**: rejected because they do not scale for queries.',
      '<!-- no alternatives written -->',
    );
    writeFileSync(file, content);
    expect(() => rejectCommand('Use SQLite', 'we prefer files', root)).toThrow(/written alternative/);
    expect(readFileSync(file, 'utf8')).toBe(content);
    expect(allRecords(root).filter(record => record.folder === 'rejected')).toEqual([]);
  });

  it('refuses to reject a proposal whose body references a missing decision', () => {
    // The same readiness gate as implement and `validate <name>`: structure
    // plus cross-references. A rejection that landed with a dangling reference
    // would fail `validate --all` and the pre-commit hook the moment it existed.
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const content = readFileSync(file, 'utf8').replace(
      'We need durable local storage.',
      'We need durable local storage, unlike ADR 99.',
    );
    writeFileSync(file, content);
    expect(() => implementCommand('Use SQLite', root, 'human', 'human')).toThrow(/references decision 99/);
    expect(() => rejectCommand('Use SQLite', 'we prefer files', root)).toThrow(/references decision 99/);
    expect(readFileSync(file, 'utf8')).toBe(content);
    expect(allRecords(root).filter(record => record.folder === 'rejected')).toEqual([]);
  });

  it('does not count placeholder markup as written content', () => {
    // A rule marks, an HTML entity, or a bare tag is visible in the file and
    // says nothing. Required sections need words, so promotion stays gated.
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    writeFileSync(file, readFileSync(file, 'utf8')
      .replace('We need durable local storage.', '---')
      .replace('## Proposal\n\nUse SQLite.', '## Proposal\n\n<br>'));
    const output = validateCommand(root).output;
    expect(output).toContain('section "## Problem" must contain written content');
    expect(output).toContain('section "## Proposal" must contain written content');
    expect(() => implementCommand('Use SQLite', root, 'human', 'human')).toThrow(/must contain written content/);
    expect(existsSync(file)).toBe(true);
  });

  it.each([
    { from: 'status: proposed', to: 'status: rejected\nreason: already declined', error: /status must be "proposed"/ },
    { from: 'created: 2026-08-19', to: 'created: 2026-08-19\nunknown-field: keep', error: /unknown front matter/ },
  ])('preserves an invalid rejection source: $to', ({ from, to, error }) => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    const content = readFileSync(file, 'utf8').replace(from, to);
    writeFileSync(file, content);
    expect(() => rejectCommand('Use SQLite', 'we prefer files', root)).toThrow(error);
    expect(readFileSync(file, 'utf8')).toBe(content);
    expect(allRecords(root).filter(record => record.folder === 'rejected')).toEqual([]);
  });

  it('warns when acceptance drops proposal-era sections', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    // Plan is a legitimate proposal-era heading that has no place in an
    // implemented decision; accept must not lose it silently.
    writeFileSync(file, readFileSync(file, 'utf8') + '## Plan\n\nPhase 1: swap adapter.\n');
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).toContain('warning: dropped section(s)');
    expect(output).toContain('## Plan');
    expect(validateCommand(root).valid).toBe(true);
  });

  it('promotes folded sections as Verification and Trade-offs', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).toContain('### Verification');
    expect(output).toContain('### Trade-offs');
    const content = readFileSync(listRecords(root)[0]!.path, 'utf8');
    expect(content).toContain('### Verification');
    expect(content).toContain('### Trade-offs');
    expect(content).not.toContain('### Acceptance criteria');
    expect(content).not.toContain('### Risks');
    expect(validateCommand(root).valid).toBe(true);
  });

  it('enforces the Later changes entry form when validating', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    const path = listRecords(root)[0]!.path;
    // The old trailing-prose form is the drift the convention replaced.
    writeFileSync(path, readFileSync(path, 'utf8') + '\nADR 1 later changed the terminal command.\n');
    expect(validateCommand(root).output).toContain('amendment note is trailing prose');
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace(
        '\nADR 1 later changed the terminal command.\n',
        '\n### Later changes\n\n**Amended by ADR 1:** the terminal command changed; the decision above is unchanged.\n',
      ),
    );
    expect(validateCommand(root).valid).toBe(true);
  });

  it('allows amendment continuations only after a valid entry', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    const path = listRecords(root)[0]!.path;
    const content = readFileSync(path, 'utf8');
    const amendment = '**Amended by ADR 1:** the terminal command changed.\n\nThe decision above is unchanged.\n';
    writeFileSync(path, `${content}\n### Later changes\n\n${amendment}`);
    expect(validateCommand(root).valid).toBe(true);

    // A later valid entry must not disguise an unmarked first amendment as
    // a continuation: there is no preceding entry for it to continue.
    writeFileSync(path, `${content}\n### Later changes\n\nThe first amendment lost its opening.\n\n${amendment}`);
    const result = validateCommand(root);
    expect(result.valid).toBe(false);
    expect(result.output).toContain('must open "**Amended by ADR N:**"');
  });

  it('carries implementation sections through accept instead of dropping them', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    writeFileSync(
      file,
      readFileSync(file, 'utf8') + '## Implementation\n\nPR #123: https://github.com/example/repo/pull/123\n',
    );
    const output = implementCommand('Use SQLite', root, 'human', 'human');
    expect(output).not.toContain('dropped section(s)');
    const decisionFile = listRecords(root)[0]!.path;
    const content = readFileSync(decisionFile, 'utf8');
    expect(content).toContain('## Implementation');
    expect(content).toContain('PR #123: https://github.com/example/repo/pull/123');
    expect(validateCommand(root).valid).toBe(true);
  });
});

describe('deleteCommand', () => {
  it('removes an unnumbered proposal and reports the deletion', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const output = deleteCommand('use-sqlite', root);
    expect(output).toContain('deleted adr/proposed/');
    expect(listProposals(root)).toHaveLength(0);
  });

  it('deletes an archived record under the same reference checks', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    archiveCommand('1', 'no longer needed', root);
    const output = deleteCommand('1', root);
    expect(output).toContain('deleted adr/archived/1-use-sqlite.md');
    expect(existsSync(join(root, 'adr', 'archived', '1-use-sqlite.md'))).toBe(false);
    expect(validateCommand(root).valid).toBe(true);
  });

  it('refuses while code cites an archived record, then deletes once the citation is gone', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    archiveCommand('1', 'no longer needed', root);
    // The citation marker is split so this test file is not itself a citation.
    writeFileSync(join(root, 'src.ts'), `// @${'adr'} 1\nexport const a = 1;\n`);
    expect(() => deleteCommand('1', root)).toThrow(/cited in code[\s\S]*src\.ts:1/);
    rmSync(join(root, 'src.ts'));
    expect(deleteCommand('1', root)).toContain('deleted adr/archived/1-use-sqlite.md');
  });

  it('refuses while code cites the record, then deletes once the citation is gone', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    // The citation marker is split so this test file is not itself a citation.
    writeFileSync(join(root, 'src.ts'), `// @${'adr'} 1\nexport const a = 1;\n`);
    expect(() => deleteCommand('1', root)).toThrow(/cited in code[\s\S]*src\.ts:1/);
    rmSync(join(root, 'src.ts'));
    const output = deleteCommand('1', root);
    expect(output).toContain('deleted adr/implemented/1-use-sqlite.md');
    expect(validateCommand(root).valid).toBe(true);
  });

  it('refuses while another record references the number in prose', () => {
    const root = makeRepo();
    implementTwoDecisions(root, 'Follows ADR 1.');
    expect(() => deleteCommand('1', root)).toThrow(/referenced by other records[\s\S]*body references decision 1/);
    const follower = join(root, 'adr', 'implemented', '2-use-postgres.md');
    writeFileSync(follower, readFileSync(follower, 'utf8').replace('Follows ADR 1.', 'Migrated directly.'));
    expect(deleteCommand('1', root)).toContain('deleted adr/implemented/1-use-sqlite.md');
    expect(validateCommand(root).valid).toBe(true);
  });

  it('refuses while an archived successor chain names it in superseded-by', () => {
    const root = makeRepo();
    implementTwoDecisions(root);
    supersedeCommand('1', '2', root);
    expect(() => deleteCommand('2', root)).toThrow('superseded-by names deleted decision 2');
    expect(existsSync(join(root, 'adr', 'implemented', '2-use-postgres.md'))).toBe(true);
  });

  it('deletes a rejection only after the durable-warning note', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    rejectCommand('Use SQLite', 'the temptation passed', root);
    const output = deleteCommand('use-sqlite', root);
    expect(output).toContain('a rejection is durable');
    expect(output).toContain('deleted adr/rejected/');
    expect(listRecords(root)).toEqual([]);
  });

  it('never reallocates a removed number, even the highest one', () => {
    const root = makeRepo();
    const journal = () =>
      readFileSync(join(root, 'adr', '.decision-sequence'), 'utf8')
        .split('\n')
        .filter((line) => line.trim() && !line.startsWith('#'));
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    expect(deleteCommand('1', root)).toContain('deleted adr/implemented/1-use-sqlite.md');
    // The write journaled 1 and the removal journaled it again; the journal,
    // not the surviving files, holds the number (ADR 48).
    expect(journal()).toEqual(['1', '1']);

    proposeCommand('Use Postgres', root);
    fillDraft(root);
    const draft = pendingDraftPath(root);
    writeFileSync(draft, readFileSync(draft, 'utf8').replace('# ADR: Use SQLite', '# ADR: Use Postgres'));
    implementCommand('Use Postgres', root, 'human', 'human');
    // The removed 1 stays reserved: the next decision is 2, not 1.
    expect(existsSync(join(root, 'adr', 'implemented', '2-use-postgres.md'))).toBe(true);
    expect(existsSync(join(root, 'adr', 'implemented', '1-use-postgres.md'))).toBe(false);
    expect(journal()).toEqual(['1', '1', '2']);
    expect(validateCommand(root).valid).toBe(true);
  });

  it('refuses to allocate while the decision journal cannot be read', () => {
    // An unreadable journal is not an empty one: reading it as empty would
    // hand a removed number to the next decision, the one thing ADR 48 rules
    // out. A directory in its place fails the read on every platform and user.
    const root = makeRepo();
    recordCommand('One', root, 'human', 'human');
    recordCommand('Two', root, 'human', 'human');
    expect(deleteCommand('2', root)).toContain('deleted adr/implemented/2-two.md');
    rmSync(join(root, 'adr', '.decision-sequence'));
    mkdirSync(join(root, 'adr', '.decision-sequence'));
    expect(() => recordCommand('Three', root, 'human', 'human')).toThrow(/cannot read adr\/\.decision-sequence/);
    expect(existsSync(join(root, 'adr', 'implemented', '2-three.md'))).toBe(false);
  });

  it('reports a user-owned mention without rewriting it', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');
    writeFileSync(join(root, 'AGENTS.md'), '# rules\n\nFollow ADR 1 for storage.\n');
    const output = deleteCommand('1', root);
    expect(output).toContain('AGENTS.md mentions ADR 1');
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toContain('Follow ADR 1');
  });
});

describe('cli --all flag', () => {
  it('validate --all validates the whole repository, not one record', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    writeFileSync(
      join(root, 'adr', 'implemented', '1-use-sqlite.md'),
      `---
status: implemented
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: 1 Use SQLite

## Problem

We need durable local storage.

## Decision

Use SQLite.

## Alternatives considered

- JSON files: rejected because they do not scale for queries.

## Consequences

Fast lookups.
`,
    );
    // second, invalid decision must be caught only when the whole repo is checked
    writeFileSync(
      join(root, 'adr', 'implemented', '2-use-redis.md'),
      `---
status: implemented
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: 2 Use Redis

## Problem

## Decision

## Alternatives considered

- Redis: fast.

## Consequences
`,
    );
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '));
    });
    const previousCwd = process.cwd();
    const previousExitCode = process.exitCode;
    process.chdir(root);
    try {
      // A record name combined with --all is rejected (see test/cli.test.ts);
      // the whole-repository check is what --all alone does here.
      main(['validate', '--all']);
    } finally {
      process.chdir(previousCwd);
      process.exitCode = previousExitCode;
      spy.mockRestore();
    }
    expect(logs.join('\n')).toContain('must contain written content');
  });

  it('reports a section whose only content is an unterminated comment', () => {
    const root = makeRepo();
    writeFileSync(
      join(root, 'adr', 'implemented', '1-use-sqlite.md'),
      `---
status: implemented
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
raised-by: human
decided-by: human
created: 2026-08-19
---

# ADR: 1 Use SQLite

## Problem

<!--

## Decision

Body.

## Alternatives considered

- JSON files: rejected.

## Consequences

Body.
`,
    );
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '));
    });
    const previousCwd = process.cwd();
    const previousExitCode = process.exitCode;
    let exitCode: number | undefined;
    process.chdir(root);
    try {
      main(['validate', '--all']);
      exitCode = process.exitCode;
    } finally {
      process.chdir(previousCwd);
      process.exitCode = previousExitCode;
      spy.mockRestore();
    }
    expect(exitCode).toBe(1);
    expect(logs.join('\n')).toContain('section "## Problem" must contain written content');
  });
});

describe('record and show', () => {
  it.each(['\n', '\r\n'])('omits deliberation without changing source or later sections (%j)', (newline) => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    const path = join(root, 'adr/implemented/1-use-sqlite.md');
    const main = readFileSync(path, 'utf8').trimEnd();
    const appendix = '\n\n## Deliberation <!-- optional reference -->\n\n'
      + '- Q: Which storage?\n  - A: SQLite [settled]\n\n### Evidence\n\nPrivate design notes.\n';
    const later = '\n## References\n\nKeep this later section.\n';
    const source = (main + appendix + later).replace(/\n/g, newline);
    writeFileSync(path, source);
    const shown = showCommand('1', root);
    expect(shown).toContain('adr/implemented/1-use-sqlite.md');
    expect(shown).toContain(main.replace(/\n/g, newline));
    expect(shown).not.toContain('## Deliberation');
    expect(shown).not.toContain('Private design notes.');
    expect(shown).toContain(later.trimEnd().replace(/\n/g, newline));
    expect(readFileSync(path, 'utf8')).toBe(source);
  });

  it('preserves deliberation headings in fenced examples, comments, and subsections', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    const path = join(root, 'adr/implemented/1-use-sqlite.md');
    const examples = '\n\n### Deliberation\n\nAn ordinary subsection.\n'
      + '\n````markdown\n## Deliberation\n```\n## Still an example\n````\n'
      + '\n~~~markdown\n## Deliberation\n~~~\n'
      + '\n<!--\n## Deliberation\n-->\n\nKeep the final paragraph.\n';
    const source = readFileSync(path, 'utf8').trimEnd() + examples;
    writeFileSync(path, source);
    expect(showCommand('1', root)).toContain(source.trimEnd());
  });

  it('omits a terminal deliberation appendix from a proposal', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const path = pendingDraftPath(root);
    const main = readFileSync(path, 'utf8').trimEnd();
    writeFileSync(path, main + '\n\n## Deliberation\n\n- A: SQLite [settled]\n');
    const shown = showCommand('Use SQLite', root);
    expect(shown).toContain(main);
    expect(shown).not.toContain('## Deliberation');
  });

  it('creates an implemented decision directly', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    const shown = showCommand('1', root);
    expect(shown).toContain('status: implemented');
    expect(shown).toContain(`date: ${todayStamp()}`);
    expect(shown).toContain('## Decision');
  });

  it('shows a draft when the query matches only a draft', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const shown = showCommand('Use SQLite', root);
    expect(shown).toContain('adr/proposed/');
    expect(shown).toContain('# ADR: Use SQLite');
    expect(shown).toContain('status: proposed');
  });

  it('sizes the show underline by East Asian display width', () => {
    const root = makeRepo();
    recordCommand('训练环境选 WSL2 而非 Windows 原生', root, 'human', 'human');
    const [head, underline] = showCommand('1', root).split('\n');
    expect(head).toContain('训练环境选');
    // Wide characters make the printed path wider than its code-point count;
    // a code-point underline stops short of the text it underlines.
    expect(head.length).toBeLessThan(displayWidth(head));
    expect(underline).toBe('='.repeat(displayWidth(head)));
  });

  it('resolves a numbered record by its title without the number', () => {
    const root = makeRepo();
    recordCommand('训练环境选 WSL2 而非 Windows 原生', root, 'human', 'human');
    // list prints "[1] 训练环境选…" and prose quotes the stripped title, so
    // the stripped form must resolve, alongside the literal H1 title.
    expect(showCommand('训练环境选 WSL2 而非 Windows 原生', root)).toContain(
      'adr/implemented/1-训练环境选',
    );
    expect(showCommand('1 训练环境选 WSL2 而非 Windows 原生', root)).toContain('status: implemented');
  });
});

describe('creation output', () => {
  it('hints at optional paths scoping for retrieval', () => {
    // Scope retrieval (adrkit relevant) only matches records that declare
    // paths:, and field sites wrote none; the creation output is the one
    // moment every author is looking at the record.
    const root = makeRepo();
    expect(proposeCommand('Use SQLite', root)).toContain('paths: [src/**]');
    expect(recordCommand('Use SQLite', root, 'human', 'human')).toContain('paths: [src/**]');
  });
});

describe('templates', () => {
  it('teach the pointer rule against rot-prone facts at write time', () => {
    // The write moment is the only place this discipline is cheap: records
    // are the memory of why, and volatile facts belong to an owner next to
    // the code. A field site rediscovered the rule twice in its first three
    // records; the template states it instead of hoping for rediscovery.
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    expect(readFileSync(pendingDraftPath(root), 'utf8')).toContain('a record that mirrors');
    recordCommand('Use SQLite', root, 'human', 'human');
    expect(showCommand('1', root)).toContain('a record that mirrors');
  });
});

describe('config context injection', () => {
  function withContext(root: string, context: string): void {
    writeFileSync(join(root, 'adr', 'config.yaml'), `context: |\n${context}\n`);
  }

  it('injects context into a new draft and stays promotable', () => {
    const root = makeRepo();
    withContext(root, '  Tech stack: TypeScript\n  Keep records short.\n');
    proposeCommand('Use SQLite', root);

    const content = readFileSync(pendingDraftPath(root), 'utf8');
    expect(content).toContain('<!-- Project context (adr/config.yaml):');
    expect(content).toContain('Tech stack: TypeScript');
    // 游离注释不破坏解析；填内容后 accept 应能提升
    fillDraft(root);
    expect(() => implementCommand('Use SQLite', root, 'human', 'human')).not.toThrow();
  });

  it('injects context into a new decision', () => {
    const root = makeRepo();
    withContext(root, '  Domain: payments\n');
    recordCommand('Use Postgres', root, 'human', 'human');

    const record = listRecords(root)[0]!;
    const content = readFileSync(record.path, 'utf8');
    expect(content).toContain('Domain: payments');
  });

  it('leaves the template clean when context is unset', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const content = readFileSync(pendingDraftPath(root), 'utf8');
    expect(content).not.toContain('Project context');
  });

  it('drops the context comment when a draft is implemented', () => {
    const root = makeRepo();
    withContext(root, '  Tech stack: TypeScript\n');
    proposeCommand('Use SQLite', root);
    fillDraft(root);
    implementCommand('Use SQLite', root, 'human', 'human');

    const record = listRecords(root)[0]!;
    const content = readFileSync(record.path, 'utf8');
    expect(content).not.toContain('Project context');
    expect(validateCommand(root).valid).toBe(true);
  });
});

describe('list output', () => {
  it('lists implemented and pending drafts as text', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    proposeCommand('Use Postgres', root);
    const output = listCommand(root);
    expect(output).toContain('Implemented');
    expect(output).toContain('adr/implemented/1-use-sqlite.md');
    expect(output).toContain('Proposed');
    expect(output).toContain('adr/proposed/');
  });

  it('states the inventory reading cost where records get chosen', () => {
    const root = makeRepo();
    recordCommand('Use SQLite', root, 'human', 'human');
    const output = listCommand(root);
    expect(output).toContain('Implemented guidance:');
    expect(output).toContain('across 1 of 1 records — read in full when it governs');
  });

  it('points a fresh repository at the two creation commands', () => {
    const root = makeRepo();
    // The empty-repo hint is the first thing a new caller reads, so it names the
    // required declaration rather than a decide command that would now fail.
    expect(listCommand(root)).toContain('--decided-by human');
  });
});

describe('deliberation rendering diagnostics', () => {
  it('names a missing section, a non-outline body, and an empty section apart', () => {
    const root = makeRepo();
    recordCommand('Choose storage', root, 'human', 'human');
    const path = listRecords(root)[0]!.path;
    const base = readFileSync(path, 'utf8');

    expect(() => atlasCommand(root, { record: '1', format: 'text' }))
      .toThrow(/no "## Deliberation" section/);

    writeFileSync(path, base + '\n## Deliberation\n\nWe discussed storage at length.\n');
    expect(() => atlasCommand(root, { record: '1', format: 'text' }))
      .toThrow(/no "- " outline/);

    writeFileSync(path, base + '\n## Deliberation\n\n<!-- todo -->\n');
    expect(() => atlasCommand(root, { record: '1', format: 'text' }))
      .toThrow(/empty "## Deliberation" section/);
  });
});

describe('CLI deliberation HTML export', () => {
  it('prints an offline document for a real record without rewriting the source', () => {
    const root = makeRepo();
    recordCommand('Choose storage', root, 'human', 'human');
    const record = listRecords(root)[0]!;
    const source = readFileSync(record.path, 'utf8') + '\n## Deliberation\n\n'
      + '- Q: Storage? [settled]\n  - A: SQLite [settled] (recommended)\n';
    writeFileSync(record.path, source);
    const cwd = vi.spyOn(process, 'cwd').mockReturnValue(root);
    const output = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      main(['atlas', '--record', '1']);
      expect(output).toHaveBeenCalledTimes(1);
      const html = String(output.mock.calls[0]![0]);
      expect(html).toContain('<!doctype html>');
      expect(html).toContain('<h1>1 Choose storage</h1>');
      expect(html).toContain('SQLite');
      expect(html).toContain('id="viewport"');
      expect(html).not.toMatch(/<script[^>]+src=/);
      expect(readFileSync(record.path, 'utf8')).toBe(source);
    } finally {
      output.mockRestore();
      cwd.mockRestore();
    }
  });
});


describe('CLI successive supersession', () => {
  it('validates the chain through the CLI in both modes', () => {
    const root = makeRepo();
    for (const title of ['Use SQLite', 'Use Postgres', 'Use Spanner']) {
      proposeCommand(title, root);
      const draft = fillDraft(root);
      writeFileSync(draft, readFileSync(draft, 'utf8').replace('# ADR: Use SQLite', `# ADR: ${title}`));
      implementCommand(title, root, 'human', 'human');
    }
    const logs: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(' '));
    });
    const previousCwd = process.cwd();
    const previousExitCode = process.exitCode;
    process.chdir(root);
    try {
      main(['supersede', '1', '--by', '2']);
      main(['supersede', '2', '--by', '3']);
      for (const args of [['validate'], ['validate', '1']]) {
        process.exitCode = 0;
        logs.length = 0;
        main(args);
        expect(process.exitCode).toBe(0);
        expect(logs.join('\n')).toMatch(/OK$/);
      }
    } finally {
      process.chdir(previousCwd);
      process.exitCode = previousExitCode;
      spy.mockRestore();
    }
  });
});

/** Rewrite adr/config.yaml text in place, to simulate repositories configured by other versions. */
function editConfig(root: string, transform: (text: string) => string): void {
  const file = join(root, 'adr', 'config.yaml');
  writeFileSync(file, transform(readFileSync(file, 'utf8')));
}
const SET_STAMP = (version: string) => (text: string) =>
  `${text.replace(/^installed-with:.*\n/m, '')}installed-with: ${version}\n`;
const ADD_OLD_STAMP = SET_STAMP('0.9.0');
const DROP_STAMP = (text: string) => text.replace(/^installed-with:.*\n/m, '');

describe('decision descriptions in discovery', () => {
  it('exposes the authored description in inventory and scope results and preserves it on promotion', () => {
    const root = makeRepo();
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src', 'store.ts'), 'export {};');
    proposeCommand('Use SQLite', root);
    const path = fillDraft(root);
    const sentence = 'Read before changing database durability guarantees.';
    writeFileSync(path, readFileSync(path, 'utf8').replace(/^description:.*$/m, `description: ${sentence}`).replace(/^(created:.*)$/m, '$1\npaths: [src/store.ts]'));
    expect(listCommand(root)).toContain(sentence);
    expect(relevantCommand(['src/store.ts'], root).output).toContain(sentence);
    implementCommand('Use SQLite', root, 'human', 'human');
    expect(listRecords(root)[0]?.description).toBe(sentence);
    expect(validateCommand(root).valid).toBe(true);
  });
});

describe('awareness-section note', () => {
  function freshDir(prefix: string): string {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
  }

  it('init offers the missing section without mandating it', () => {
    // The paste step is the one integration state the CLI does not write;
    // without the note, a repo whose agent never ran the init skill never
    // learns the option exists. The note offers — it never claims agents must
    // read adr/ on a schedule.
    const out = initCommand(freshDir('adrkit-note-'));
    expect(out).toContain('note: AGENTS.md does not mention adrkit');
    expect(out).toContain('Optionally add the matching-language section');
    expect(out).toContain(join('.agents', 'skills', 'adrkit-init', 'SKILL.md'));
    expect(out).not.toContain('step 4');
  });

  it('init stays quiet once AGENTS.md carries the Chinese section', () => {
    const dir = freshDir('adrkit-note-');
    writeFileSync(join(dir, 'AGENTS.md'), `# mine\n\n${standingOrdersSection('zh')}\n`);
    expect(initCommand(dir)).not.toContain('note: AGENTS.md does not mention');
  });

  it('CLAUDE.md alone does not satisfy the check', () => {
    // Claude Code reads AGENTS.md directly since v2.1.277 and no other tool
    // reads CLAUDE.md; a second carrier would double the paste surface, so
    // awareness in CLAUDE.md alone keeps the note visible.
    const dir = freshDir('adrkit-note-');
    writeFileSync(join(dir, 'CLAUDE.md'), standingOrdersSection('en'));
    expect(initCommand(dir)).toContain('note: AGENTS.md does not mention');
  });

  it('a section in an unshipped language counts through its command anchor', () => {
    // A translation into a language the registry does not ship loses every
    // known heading; CLI invocations survive translation verbatim, and an
    // AGENTS.md that names `adrkit list` already tells its agents the tool
    // exists however the surrounding prose reads.
    const dir = freshDir('adrkit-note-');
    writeFileSync(
      join(dir, 'AGENTS.md'),
      '# ルール\n\n## アーキテクチャ決定\n\n`adrkit list` で決定記録を一覧できます。\n',
    );
    expect(initCommand(dir)).not.toContain('note: AGENTS.md does not mention');
  });

  it('update reports the missing section and goes quiet once it lands', () => {
    const root = makeRepo();
    expect(updateCommand(root)).toContain('note: AGENTS.md does not mention');
    writeFileSync(join(root, 'AGENTS.md'), standingOrdersSection('en'));
    expect(updateCommand(root)).not.toContain('note: AGENTS.md does not mention');
  });

  it('no note for an explicit integrations opt-out', () => {
    const out = initCommand(freshDir('adrkit-note-'), 'none');
    expect(out).not.toContain('note: AGENTS.md does not mention');
  });

  it('instructions detects unfinished setup without editing project rules', () => {
    const root = makeRepo();
    expect(instructionsCommand(root)).toContain('note: AGENTS.md does not mention');
    expect(existsSync(join(root, 'AGENTS.md'))).toBe(false);
    const rules = '# Project rules\n\nKeep our conventions.\n';
    writeFileSync(join(root, 'AGENTS.md'), rules);
    proposeCommand('Storage choice', root);
    const output = instructionsCommand(root);
    expect(output).toContain('1 proposal pending');
    expect(output).toContain('validation issues');
    expect(output).toContain('note: AGENTS.md does not mention');
    expect(output).toContain(join('.agents', 'skills', 'adrkit-init', 'SKILL.md'));
    expect(output).not.toContain('step 4');
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toBe(rules);
    writeFileSync(join(root, 'AGENTS.md'), `${rules}\n${standingOrdersSection('en')}\n`);
    expect(instructionsCommand(root)).not.toContain('note: AGENTS.md does not mention');
  });

  it('instructions respects integrations opt-out even with leftover skill files', () => {
    const root = makeRepo();
    editConfig(root, (text) => text.replace('tools: [ agents ]', 'tools: []'));
    expect(instructionsCommand(root)).not.toContain('note: AGENTS.md does not mention');
  });

  it('instructions uses a README fallback when the init workflow was not selected', () => {
    const root = freshDir('adrkit-subset-');
    initCommand(root, undefined, 'record');
    const output = instructionsCommand(root);
    expect(output).toContain('note: AGENTS.md does not mention');
    expect(output).toContain('see the adr-kit README');
    expect(output).not.toContain(join('adrkit-init', 'SKILL.md'));
  });
});

describe('awareness section stays quiet across commands', () => {
  function freshDir(): string {
    const root = mkdtempSync(join(tmpdir(), 'adrkit-section-'));
    tempDirs.push(root);
    return root;
  }

  it.each([
    ['the Chinese template', standingOrdersSection('zh')],
    ['the English template', standingOrdersSection('en')],
    ['a user-owned section in the user\'s own words', '# mine\n\nDecisions live in adr/; `adrkit list` shows them.\n'],
  ])('%s stays quiet across commands and preserves AGENTS.md', (_name, section) => {
    const root = freshDir();
    const path = join(root, 'AGENTS.md');
    writeFileSync(path, section);
    const outputs = [
      initCommand(root), updateCommand(root), listCommand(root), instructionsCommand(root),
      relevantCommand([join(root, 'src', 'main.ts')], root).output,
    ];
    for (const output of outputs) {
      expect(output).not.toContain('note: AGENTS.md does not mention');
    }
    // No drift note exists anymore: a section different from the template is
    // the user's own text, not a signal.
    expect(readFileSync(path, 'utf8')).toBe(section);
  });

  it.each([undefined, '# Project instructions\n'])('a missing section keeps its init/update offer (%s)', (body) => {
    const root = freshDir();
    if (body !== undefined) writeFileSync(join(root, 'AGENTS.md'), body);
    for (const output of [initCommand(root), updateCommand(root), instructionsCommand(root)]) {
      expect(output).toContain('note: AGENTS.md does not mention adrkit');
    }
    // The retired drift note is gone for good: list and relevant carry no
    // AGENTS.md note at all.
    expect(listCommand(root)).not.toContain('note:');
    expect(relevantCommand([join(root, 'src', 'main.ts')], root).output).not.toContain('note:');
  });
});

describe('integration drift: installed-with stamp and notice', () => {
  it('init stamps the config with the running version', () => {
    const root = makeRepo();
    expect(readConfig(root).installedWith).toBe(VERSION);
  });

  it('update re-stamps the config', () => {
    const root = makeRepo();
    editConfig(root, ADD_OLD_STAMP);
    updateCommand(root);
    expect(readConfig(root).installedWith).toBe(VERSION);
  });

  it('list and instructions suggest adrkit update when the CLI is newer than the stamp', () => {
    const root = makeRepo();
    editConfig(root, ADD_OLD_STAMP);
    expect(listCommand(root)).toContain('run "adrkit update"');
    expect(instructionsCommand(root)).toContain('run "adrkit update"');
  });

  it('an older CLI than the stamp is told to upgrade adr-kit, never to update', () => {
    const root = makeRepo();
    editConfig(root, SET_STAMP('99.0.0'));
    expect(listCommand(root)).toContain('which is older');
    expect(listCommand(root)).toContain('upgrade adr-kit to at least 99.0.0');
    expect(instructionsCommand(root)).toMatch(/older - upgrade adr-kit to at least 99\.0\.0/);
  });

  it('no note when the stamp matches and setup is complete', () => {
    const root = makeRepo();
    writeFileSync(join(root, 'AGENTS.md'), standingOrdersSection('en'));
    expect(listCommand(root)).not.toContain('note:');
    expect(instructionsCommand(root)).not.toContain('note:');
  });

  it('instructions re-anchors the purpose at the check-in moment', () => {
    const root = makeRepo();
    const output = instructionsCommand(root);
    expect(output).toContain('memory against drift and forgetting');
    expect(output).toContain('important constraints and reasons missing from existing sources');
    expect(output).toContain('Skipping a record is valid');
    expect(output).not.toContain('record when a choice settles');
  });

  it('no note for a repository configured before the stamp existed', () => {
    const root = makeRepo();
    editConfig(root, DROP_STAMP);
    expect(readConfig(root).installedWith).toBeUndefined();
    expect(listCommand(root)).not.toContain('note:');
  });

  it('no note when integrations are opted out', () => {
    const root = makeRepo();
    editConfig(root, (text) => `${ADD_OLD_STAMP(text).replace('tools: [ agents ]', 'tools: []')}`);
    expect(listCommand(root)).not.toContain('note:');
  });

  it('config reports installed-with', () => {
    const root = makeRepo();
    expect(configCommand(root)).toContain(`installed-with: ${VERSION}`);
  });

  it('stamping preserves comments and unknown keys', () => {
    const root = makeRepo();
    editConfig(root, (text) => `${ADD_OLD_STAMP(text)}# my own note\nlegacy-key: keep me\n`);
    updateCommand(root);
    const text = readFileSync(join(root, 'adr', 'config.yaml'), 'utf8');
    expect(text).toContain('# my own note');
    expect(text).toContain('legacy-key: keep me');
    expect(readConfig(root).installedWith).toBe(VERSION);
  });

  it('stays quiet for a stamp that starts like a version but is not one', () => {
    expect(installedWithNotice({ installedWith: '1.2.3.4', tools: ['agents'] }, '1.2.4')).toBeUndefined();
  });

  it('stays quiet for a prerelease stamp of the same version', () => {
    expect(installedWithNotice({ installedWith: '1.2.3-beta', tools: ['agents'] }, '1.2.3')).toBeUndefined();
  });

  it('still notices a genuine mismatch after strict parsing', () => {
    expect(installedWithNotice({ installedWith: '1.2.3', tools: ['agents'] }, '1.2.4')).toContain('adrkit update');
  });

  it('a malformed config does not break list or instructions', () => {
    const root = makeRepo();
    writeFileSync(join(root, 'adr', 'config.yaml'), ['- one', '- two', ''].join('\n'));
    // The notice lookup tolerates the broken file, so the first two commands
    // still work; validate is the one that reports the config error.
    expect(listCommand(root)).not.toContain('note:');
    expect(instructionsCommand(root)).not.toContain('note:');
    expect(validateCommand(root).output).toContain('adr/config.yaml');
  });
});

describe('validation through the CLI', () => {
  it('reports a trailing-slash paths scope', () => {
    const root = makeRepo();
    recordCommand('Choice', root, 'agent', 'agent');
    const path = listRecords(root)[0]!.path;
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace('created: ', 'paths: ["src/"]\ncreated: '),
    );
    mkdirSync(join(root, 'src'));
    expect(validateCommand(root).output).toContain('path "src/" must not end with "/"');
  });

  it('reports a paths scope with a leading "./"', () => {
    const root = makeRepo();
    recordCommand('Choice', root, 'agent', 'agent');
    const path = listRecords(root)[0]!.path;
    writeFileSync(
      path,
      readFileSync(path, 'utf8').replace('created: ', 'paths: ["./src/**"]\ncreated: '),
    );
    mkdirSync(join(root, 'src'));
    expect(validateCommand(root).output).toContain('path "./src/**" must not start with "./"');
  });
});

describe('config output', () => {
  it('shows an explicit tools opt-out instead of omitting the key', () => {
    const root = makeRepo();
    updateCommand(root, 'none');
    expect(configCommand(root)).toContain('tools: (none)');
  });
});

describe('relevant command', () => {
  /** A minimal parseable record: front matter, title, no sections needed. */
  function recordWith(
    root: string,
    folder: string,
    fileName: string,
    title: string,
    paths?: string,
  ): void {
    const scope = paths === undefined ? '' : `paths: [${paths}]\n`;
    const reason = folder === 'rejected' ? 'reason: too heavy\n' : '';
    writeFileSync(
      join(root, 'adr', folder, fileName),
      `---
status: ${folder === 'archived' ? 'implemented' : folder}
date: 2026-10-12
description: Read when changing the storage choice exercised by this fixture.
${reason}${scope}---

# ADR: ${title}
`,
    );
  }

  it('retrieves records scoped to the given file, with the glob that fired', () => {
    const root = makeRepo();
    recordWith(root, 'implemented', '1-storage.md', '1 Use SQLite', 'src/core/**');
    const output = relevantCommand(['src/core/adr.ts'], root).output;
    expect(output).toContain('Implemented — current authority');
    expect(output).toContain('[1] Use SQLite');
    expect(output).toContain('[src/core/**]');
    expect(output).toContain('Archived records are retired history');
  });

  it('groups scoped proposals and rejections under their reading posture', () => {
    const root = makeRepo();
    recordWith(root, 'proposed', '2026-10-12-cache.md', 'Add Redis cache', 'src/core/**');
    recordWith(root, 'rejected', '2026-10-12-mongo.md', 'Use MongoDB', 'src/**');
    const output = relevantCommand(['src/core/adr.ts'], root).output;
    expect(output).toContain('Proposed — intent');
    expect(output).toContain('Add Redis cache');
    expect(output).toContain('Rejected — anti-patterns');
    expect(output).toContain('Use MongoDB');
  });

  it('never matches records without a paths field and says why', () => {
    const root = makeRepo();
    recordWith(root, 'implemented', '1-untagged.md', '1 Untagged');
    const output = relevantCommand(['src/core/adr.ts'], root).output;
    expect(output).toContain('no records scope src/core/adr.ts');
    expect(output).toContain('not full-text search');
  });

  it('walks a directory argument and matches files under it', () => {
    const root = makeRepo();
    mkdirSync(join(root, 'src', 'payments'), { recursive: true });
    writeFileSync(join(root, 'src', 'payments', 'api.ts'), 'export {};\n');
    recordWith(root, 'implemented', '1-payments.md', '1 Payments boundary', 'src/payments/**');
    const output = relevantCommand(['src/payments'], root).output;
    expect(output).toContain('[1] Payments boundary');
  });

  it('excludes archived records from retrieval', () => {
    const root = makeRepo();
    recordWith(root, 'archived', '1-old.md', '1 Old choice', 'src/core/**');
    const output = relevantCommand(['src/core/adr.ts'], root).output;
    expect(output).toContain('no records scope');
  });

  it('carries a proposal scope through the implement promotion', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const file = fillDraft(root);
    mkdirSync(join(root, 'src', 'storage'), { recursive: true });
    writeFileSync(
      file,
      readFileSync(file, 'utf8').replace(
        'created: 2026-08-19',
        'created: 2026-08-19\npaths: [src/storage/**]',
      ),
    );
    implementCommand('Use SQLite', root, 'agent', 'human');
    const shipped = readFileSync(join(root, 'adr/implemented/1-use-sqlite.md'), 'utf8');
    expect(shipped).toContain('paths:\n  - src/storage/**');
  });
});


describe('invalid titles cannot corrupt the inventory', () => {
  it.each(['record', 'propose'] as const)('%s refuses a line break and writes nothing', (command) => {
    const root = makeRepo();
    const create = command === 'record'
      ? () => recordCommand('bad\ntitle', root, 'agent', 'agent')
      : () => proposeCommand('bad\ntitle', root);
    expect(create).toThrow(/single line/);
    expect(allRecords(root)).toHaveLength(0);
    // The inventory still reads: the failure never reached the filesystem.
    expect(listCommand(root)).toContain('no ADRs yet');
  });
});

describe('commented proposal sections', () => {
  it('refuses to promote an invisible proposal and preserves its source', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const path = fillDraft(root);
    const hidden = readFileSync(path, 'utf8').replace('description: ""', 'description: Read when changing the fixture storage boundary.').replace('## Problem', '<!--\n## Problem') + '-->\n';
    writeFileSync(path, hidden);
    expect(validateCommand(root).output).toContain('missing required section "## Problem"');
    expect(() => implementCommand('Use SQLite', root, 'agent', 'human')).toThrow('proposal is not ready');
    expect(readFileSync(path, 'utf8')).toBe(hidden);
    expect(listRecords(root)).toHaveLength(0);
  });
});
