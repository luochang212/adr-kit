import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { initCommand } from '../src/commands/init.js';
import { instructionsCommand } from '../src/commands/instructions.js';
import { proposeCommand } from '../src/commands/propose.js';
import { recordCommand } from '../src/commands/record.js';
import { statusCommand } from '../src/commands/status.js';
import { folderPath, listProposals } from '../src/core/repository.js';

const tempDirs: string[] = [];

function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'adrkit-workflow-'));
  tempDirs.push(dir);
  initCommand(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('statusCommand', () => {
  it('reports counts and validity for a fresh repo', () => {
    const root = makeRepo();
    const result = statusCommand(root);
    expect(result.valid).toBe(true);
    expect(result.output).toContain('implemented: 0');
    expect(result.output).toContain('proposed: 0');
  });

  it('states the inventory reading cost only when records exist', () => {
    const root = makeRepo();
    expect(statusCommand(root).output).not.toContain('Implemented guidance');
    recordCommand('Use SQLite', root, 'human', 'human');
    expect(statusCommand(root).output).toContain('across 1 of 1 records');
  });

  it('reports the invalid decision and its count in the text status', () => {
    const root = makeRepo();
    writeFileSync(
      join(folderPath(root, 'implemented'), '1-broken.md'),
      '---\nstatus: implemented\ndate: 2026-08-19\n---\n\n# ADR: 1 Broken\n\n## Problem\n\nBody.\n',
    );
    const result = statusCommand(root);
    expect(result.valid).toBe(false);
    expect(result.output).toContain('implemented: 1');
    expect(result.output).toContain('validation:');
  });
});

describe('instructionsCommand', () => {
  it('tells an empty repo to propose next', () => {
    const root = makeRepo();
    const output = instructionsCommand(root);
    expect(output).toContain('adrkit propose');
  });

  it('re-anchors the purpose on the pending-proposals path too', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    expect(instructionsCommand(root)).toContain('memory against drift and forgetting');
  });

  it('tells a repo with a pending proposal to decide next', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const record = listProposals(root)[0];
    writeFileSync(
      record!.path,
      `---
status: proposed
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: Use SQLite

## Problem

Body.

## Proposal

Body.

## Alternatives considered

- **JSON**: rejected.

## Acceptance criteria

Body.

## Risks

Body.
`,
    );
    const output = instructionsCommand(root);
    expect(output).toContain('adrkit implement');
  });

  it('flags readiness per pending proposal and never suggests accepting a draft', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const sqlite = listProposals(root).find((record) => record.title === 'Use SQLite')!;
    writeFileSync(
      sqlite.path,
      '---\nstatus: proposed\ndate: 2026-08-19\ncreated: 2026-08-19\n---\n\n# ADR: Use SQLite\n\n## Problem\n\nBody.\n',
    );
    proposeCommand('Add plugin API', root);
    const plugin = listProposals(root).find((record) => record.title === 'Add plugin API')!;
    writeFileSync(
      plugin.path,
      `---
status: proposed
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: Add plugin API

## Problem

Body.

## Proposal

Body.

## Alternatives considered

- **None**: rejected.

## Acceptance criteria

Body.

## Risks

Body.
`,
    );
    const output = instructionsCommand(root);
    expect(output).toContain('validated - ready after shipping');
    expect(output).toContain('missing required section "## Proposal"');
    expect(output).toContain(`adrkit implement ${plugin.fileName}`);
    // The ready line names both values instead of presetting one, so an agent
    // following it verbatim cannot label its own judgment as human.
    expect(output).toContain(
      `adrkit implement ${plugin.fileName} --raised-by <human|agent> --decided-by <human|agent>`,
    );
    expect(output).not.toContain('--decided-by human   # promote to a decision');
    expect(output).not.toContain(`adrkit implement ${sqlite.fileName}`);
    expect(output).toContain('adrkit validate');

    writeFileSync(plugin.path, readFileSync(plugin.path, 'utf8').replace('Body.', 'See ADR 999.'));
    const broken = instructionsCommand(root);
    expect(broken).toContain(`✗ ${plugin.fileName}   body references decision 999, which does not exist`);
    expect(broken).not.toContain(`adrkit implement ${plugin.fileName}`);
  });

  it('marks readiness per pending proposal in the text steer', () => {
    const root = makeRepo();
    proposeCommand('Use SQLite', root);
    const sqlite = listProposals(root).find((record) => record.title === 'Use SQLite')!;
    writeFileSync(
      sqlite.path,
      '---\nstatus: proposed\ndate: 2026-08-19\ncreated: 2026-08-19\n---\n\n# ADR: Use SQLite\n\n## Problem\n\nBody.\n',
    );
    proposeCommand('Add plugin API', root);
    const plugin = listProposals(root).find((record) => record.title === 'Add plugin API')!;
    writeFileSync(
      plugin.path,
      `---
status: proposed
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: Add plugin API

## Problem

Body.

## Proposal

Body.

## Alternatives considered

- **None**: rejected.

## Acceptance criteria

Body.

## Risks

Body.
`,
    );
    const output = instructionsCommand(root);
    // Readiness is per draft and lives in the marker: the complete one is ready
    // to accept, the one missing a section is not.
    expect(output).toMatch(new RegExp(`✓ ${plugin.fileName}\\s+validated - ready after shipping`));
    expect(output).toMatch(new RegExp(`✗ ${sqlite.fileName}\\s+front matter must include a non-empty "description" explaining when to read the record`));
  });

  it('prioritizes pending proposals over unrelated validation issues', () => {
    const root = makeRepo();
    writeFileSync(
      join(folderPath(root, 'implemented'), '1-broken.md'),
      '---\nstatus: implemented\ndate: 2026-08-19\n---\n\n# ADR: 1 Broken\n\n## Problem\n\nBody.\n',
    );
    proposeCommand('Add plugin API', root);
    const plugin = listProposals(root).find((record) => record.title === 'Add plugin API')!;
    writeFileSync(
      plugin.path,
      `---
status: proposed
date: 2026-08-19
description: Read when changing the storage choice exercised by this fixture.
created: 2026-08-19
---

# ADR: Add plugin API

## Problem

Body.

## Proposal

Body.

## Alternatives considered

- **None**: rejected.

## Acceptance criteria

Body.

## Risks

Body.
`,
    );
    const output = instructionsCommand(root);
    expect(output).toContain('adrkit implement');
    expect(output).not.toContain('Fix them before creating more records');
  });
});
