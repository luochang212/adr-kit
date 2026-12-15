import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { main } from '../src/cli.js';
import { initCommand } from '../src/commands/init.js';
import { hookInstallCommand, hookRunCommand, hookUninstallCommand } from '../src/commands/hook.js';

const tempDirs: string[] = [];

function makeRepo(): string {
  const parent = mkdtempSync(join(tmpdir(), 'adrkit-hook-'));
  tempDirs.push(parent);
  const root = join(parent, 'repo');
  mkdirSync(root);
  execFileSync('git', ['init', '-q'], { cwd: root });
  initCommand(root);
  return root;
}

function git(root: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' });
}

function write(path: string, text: string): void {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, text);
}

/** A citation the repository scan would read, assembled so this file does not count as one. */
function cite(number: number): string {
  return `// @${'adr'} ${number}\n`;
}

function decision(paths: readonly string[]): string {  return `---
status: implemented
date: 2026-10-22
description: Read when changing the storage choice exercised by this fixture.
raised-by: human
decided-by: human
created: 2026-10-22
paths:
${paths.map((path) => `  - ${path}`).join('\n')}
---

# ADR: 1 Test decision

## Problem

Something leaked.

## Decision

Use SQLite.

## Alternatives considered

A file per session.

## Consequences

One store.
`;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('pre-commit hook management', () => {
  it('installs a managed hook and removes it again', () => {
    const root = makeRepo();
    const message = hookInstallCommand(root, join(root, 'bin', 'adrkit.js'));
    expect(message).toContain('installed the pre-commit hook');
    const file = join(root, '.git', 'hooks', 'pre-commit');
    const script = readFileSync(file, 'utf8');
    expect(script).toContain('# adrkit: managed pre-commit hook');
    expect(script).toContain('hook run');
    expect(existsSync(file)).toBe(true);
    expect(hookUninstallCommand(root)).toContain('removed the pre-commit hook');
    expect(existsSync(file)).toBe(false);
  });

  // Executing the raw script needs a POSIX shell; on Windows Git runs hooks
  // through its own sh, which this test cannot reach from Node's PATH.
  const itRunsScript = process.platform === 'win32' ? it.skip : it;
  itRunsScript('fails closed with a named remedy when the pinned checker is gone', () => {
    const root = makeRepo();
    const entry = join(root, 'bin', 'adrkit.js');
    hookInstallCommand(root, entry);
    expect(existsSync(entry)).toBe(false);
    let failure: { status: number | null; stderr: string } | undefined;
    try {
      execFileSync('sh', [join(root, '.git', 'hooks', 'pre-commit')], { encoding: 'utf8' });
    } catch (error) {
      failure = error as { status: number | null; stderr: string };
    }
    expect(failure?.status).toBe(1);
    expect(failure?.stderr).toContain('adrkit hook uninstall');
    expect(failure?.stderr).toContain('git commit --no-verify');
  });

  itRunsScript('runs the check from a nested ADR root, not the repository root', () => {
    const parent = mkdtempSync(join(tmpdir(), 'adrkit-hook-nested-'));
    tempDirs.push(parent);
    const repo = join(parent, 'repo');
    mkdirSync(repo);
    execFileSync('git', ['init', '-q'], { cwd: repo });
    const adrRoot = join(repo, 'docs');
    mkdirSync(adrRoot);
    initCommand(adrRoot);
    // A stub stands in for the CLI: it reports the directory the hook runs in.
    const stub = join(repo, 'stub.mjs');
    writeFileSync(stub, 'process.stdout.write(process.cwd());\n');
    hookInstallCommand(adrRoot, stub);
    // Git runs a hook from the repository root, where adr/ is not visible.
    const output = execFileSync('sh', [join(repo, '.git', 'hooks', 'pre-commit')], {
      cwd: repo,
      encoding: 'utf8',
    });
    expect(output.trim()).toBe(realpathSync(adrRoot));
  });

  it('reads staged records under a nested ADR root', () => {
    const parent = mkdtempSync(join(tmpdir(), 'adrkit-hook-nested-record-'));
    tempDirs.push(parent);
    const repo = join(parent, 'repo');
    mkdirSync(repo);
    execFileSync('git', ['init', '-q'], { cwd: repo });
    const adrRoot = join(repo, 'docs');
    mkdirSync(adrRoot);
    initCommand(adrRoot);
    write(
      join(adrRoot, 'adr', 'implemented', '1-test.md'),
      decision(['src/a.ts']).replace('Something leaked.', '<!-- scratch -->'),
    );
    execFileSync('git', ['add', '-A'], { cwd: repo });
    const result = hookRunCommand(adrRoot);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('must contain written content');
    expect(result.output).toContain('adr/implemented/1-test.md');
  });

  it('refuses to replace or remove a hook it does not manage', () => {
    const root = makeRepo();
    const file = join(root, '.git', 'hooks', 'pre-commit');
    mkdirSync(join(root, '.git', 'hooks'), { recursive: true });
    writeFileSync(file, '#!/bin/sh\necho mine\n');
    expect(() => hookInstallCommand(root, join(root, 'bin', 'adrkit.js'))).toThrow(/not managed by adr-kit/);
    expect(() => hookUninstallCommand(root)).toThrow(/not managed by adr-kit/);
    expect(readFileSync(file, 'utf8')).toContain('echo mine');
  });

  it('passes and names the decisions governing the staged files', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    git(root, 'add', '-A');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
    expect(result.output).toContain('Governed by active decisions');
    expect(result.output).toContain('[1] Test decision');
    expect(result.output).toContain('[src/a.ts]');
    expect(result.output).toContain('important constraints or reasons would otherwise be lost');
    expect(result.output).toContain('"adrkit propose" (unshipped)');
    expect(result.output).toContain('"adrkit record" (shipped)');
    expect(result.output).toContain('"adrkit note" (candidate)');
    expect(result.output).toContain('Routine edits need no record or note');
    expect(result.output).toContain('Changes within implementation freedom need no ADR update');
  });

  it('passes with a prompt when no record scopes the staged files', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    git(root, 'add', '-A');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
    expect(result.output).toContain('No active record scopes the staged files');
    expect(result.output).toContain('Routine edits need no record or note');
  });

  it('fails on an invalid staged record', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']).replace('Something leaked.', '<!-- scratch -->'));
    git(root, 'add', '-A');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('must contain written content');
    expect(result.output).toContain('adr/implemented/1-test.md');
  });

  it('fails on a staged citation to a decision that does not exist', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(99)}export const a = 1;\n`);
    git(root, 'add', '-A');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('cites ADR 99, which does not exist');
  });

  it('fails on a staged deletion that strands a citation', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'adr/implemented/1-test.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('src/a.ts');
    expect(result.output).toContain('cites the deleted ADR 1');
  });

  it('fails on a staged deletion that strands a prose reference', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    write(join(root, 'adr', 'implemented', '2-follow.md'), decision(['src/a.ts']).replace('1 Test', '2 Follow') + '\nFollows ADR 1.\n');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decisions');
    git(root, 'rm', '-q', 'adr/implemented/1-test.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('adr/implemented/2-follow.md: body references decision 1, which this commit deletes');
  });

  it('allows a staged deletion whose number nothing references', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'adr/implemented/1-test.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('fails on a staged deletion that strands a literal paths entry', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'src/a.ts');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('adr/implemented/1-test.md: staged deletion of "src/a.ts" strands its literal paths entry');
  });

  it('passes a staged deletion that only a glob entry matched', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/**/*.ts']));
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'src', 'b.ts'), 'export const b = 1;\n');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'src/a.ts');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('does not mistake an unreadable large staged file for a deletion', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['assets/big.bin']));
    write(join(root, 'assets', 'big.bin'), 'x');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    // Larger than the git output buffer, so reading the staged blob back fails.
    // A read failure says nothing about whether the file still exists.
    writeFileSync(join(root, 'assets', 'big.bin'), Buffer.alloc(16 * 1024 * 1024 + 1024));
    git(root, 'add', 'assets/big.bin');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('passes a staged deletion whose record is updated in the same commit', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts', 'src/b.ts']));
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'src', 'b.ts'), 'export const b = 1;\n');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'src/a.ts');
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/b.ts']));
    git(root, 'add', 'adr/implemented/1-test.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('reports a stranded literal entry once when the record is also staged', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts', 'src/b.ts']));
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'src', 'b.ts'), 'export const b = 1;\n');
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'src/a.ts');
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts', 'src/b.ts']).replace('Use SQLite.', 'Use SQLite, revised.'));
    git(root, 'add', 'adr/implemented/1-test.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('path "src/a.ts" matches nothing in the repository');
    expect(result.output).not.toContain('strands its literal paths entry');
  });

  it('lets a stranded-reference-free archived deletion pass and fails one that strands a citation', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'adr', 'archived', '1-old.md'), decision(['src/a.ts']).replace('1 Test', '1 Old'));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the archived decision');
    git(root, 'rm', '-q', 'adr/archived/1-old.md');
    expect(hookRunCommand(root).ok).toBe(true);
    write(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    git(root, 'add', 'src/a.ts');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('cites the deleted ADR 1');
  });

  it('allows a staged rename that keeps the decision number', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'mv', 'adr/implemented/1-test.md', 'adr/implemented/1-renamed.md');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('reads the staged blob, not the working tree', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(99)}export const a = 1;\n`);
    git(root, 'add', '-A');
    // Fix the file without staging the fix: the commit would carry the bad
    // citation, so the hook must still fail.
    writeFileSync(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('cites ADR 99');
  });

  it('fails a staged deletion whose citation fix is left unstaged', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'adr/implemented/1-test.md');
    // Fix the citing file without staging the fix: the commit would carry the
    // stranded citation, so the deletion check must judge the index, not the
    // worktree the fix lives in.
    writeFileSync(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    const result = hookRunCommand(root);
    expect(result.ok).toBe(false);
    expect(result.output).toContain('cites the deleted ADR 1');
  });

  it('passes a staged deletion whose reference fix is staged but reverted in the worktree', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    git(root, 'add', '-A');
    git(root, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'add the decision');
    git(root, 'rm', '-q', 'adr/implemented/1-test.md');
    // Stage the citation fix, then undo it in the worktree: the commit is
    // clean, so the unstaged worktree copy must not fail it.
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    git(root, 'add', 'src/a.ts');
    writeFileSync(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('counts a staged record the worktree lost when resolving citations', () => {
    const root = makeRepo();
    write(join(root, 'adr', 'implemented', '1-test.md'), decision(['src/a.ts']));
    write(join(root, 'src', 'a.ts'), `${cite(1)}export const a = 1;\n`);
    git(root, 'add', '-A');
    // Scratch cleanup without `git rm`: the index still carries both files,
    // so the citation's target is not missing just because the worktree copy
    // is gone. The inventory must come from the same world as the text.
    rmSync(join(root, 'adr', 'implemented', '1-test.md'));
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
  });

  it('says so when Git state cannot be read instead of passing silently', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), 'export const a = 1;\n');
    git(root, 'add', '-A');
    const previousPath = process.env.PATH;
    process.env.PATH = '';
    try {
      const result = hookRunCommand(root);
      expect(result.ok).toBe(true);
      expect(result.output).toContain('skipped the record checks');
      expect(result.output).toContain('cannot read Git state');
    } finally {
      process.env.PATH = previousPath;
    }
  });

  it('says so when config.yaml is missing instead of skipping silently', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(99)}export const a = 1;\n`);
    git(root, 'add', '-A');
    rmSync(join(root, 'adr', 'config.yaml'));
    const result = hookRunCommand(root);
    expect(result.ok).toBe(true);
    expect(result.output).toContain('skipped the record checks');
    expect(result.output).toContain('config.yaml is missing');
    expect(result.output).toContain('adrkit init');
  });

  it('stays quiet outside an ADR repository and with nothing staged', () => {
    const parent = mkdtempSync(join(tmpdir(), 'adrkit-hook-plain-'));
    tempDirs.push(parent);
    execFileSync('git', ['init', '-q'], { cwd: parent });
    expect(hookRunCommand(parent)).toEqual({ ok: true, output: '' });
    const root = makeRepo();
    expect(hookRunCommand(root)).toEqual({ ok: true, output: '' });
  });

  it('sets a failing exit code through the CLI, which is what Git blocks on', () => {
    const root = makeRepo();
    write(join(root, 'src', 'a.ts'), `${cite(99)}export const a = 1;\n`);
    git(root, 'add', '-A');
    const originalCwd = process.cwd();
    const originalExitCode = process.exitCode;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      process.chdir(root);
      process.exitCode = undefined;
      main(['hook', 'run']);
      expect(process.exitCode).toBe(1);
      expect(log).toHaveBeenCalled();
    } finally {
      process.chdir(originalCwd);
      process.exitCode = originalExitCode;
      log.mockRestore();
    }
  });
});
