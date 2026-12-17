import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { completionCommand } from '../src/commands/completion.js';
import { configCommand } from '../src/commands/config.js';
import { initCommand } from '../src/commands/init.js';
import { updateCommand } from '../src/commands/update.js';
import { readConfig } from '../src/core/config.js';
import {
  STANDING_ORDERS_COMMAND,
  STANDING_ORDERS_SECTIONS,
  WORKFLOWS,
  WORKFLOW_NAMES,
  standingOrdersSection,
  type StandingOrdersLanguage,
} from '../src/core/tool-integrations.js';

const tempDirs: string[] = [];

function makeTarget(): string {
  const dir = mkdtempSync(join(tmpdir(), 'adrkit-tools-'));
  tempDirs.push(dir);
  return join(dir, 'project');
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('initCommand tool integrations', () => {
  it('the standing-orders detector matches the init workflow template', () => {
    // standingOrdersFile recognizes a pasted section by the localized headings
    // or the command anchor; if the template's wording moves, the detector
    // must move with it or every existing installation starts failing the
    // check. The command anchor doubles as the awareness-section content, so
    // its presence in the template keeps the two honest together.
    const initBody = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-init')!.body;
    for (const section of Object.values(STANDING_ORDERS_SECTIONS)) {
      expect(initBody).toContain(section.heading);
    }
    expect(initBody).toContain(STANDING_ORDERS_COMMAND);
  });

  it('both language sections survive regeneration into the installed init skill', () => {
    const root = makeTarget();
    initCommand(root);
    const installed = readFileSync(join(root, '.agents/skills/adrkit-init/SKILL.md'), 'utf8');
    for (const language of Object.keys(STANDING_ORDERS_SECTIONS) as StandingOrdersLanguage[]) {
      expect(installed).toContain(standingOrdersSection(language));
    }
  });

  it('the sections state the record bar without prescribing usage', () => {
    // Compression must keep the substance: what belongs in a record stays in
    // the template. What must not regress is the mandate ("run X at task
    // start") and the generation marker — the user owns the file, and a
    // difference from the template is not a signal.
    for (const section of Object.values(STANDING_ORDERS_SECTIONS)) {
      expect(section.body).not.toMatch(/at (the start|task start)|must run|在任务开始|必须/i);
    }
    expect(STANDING_ORDERS_SECTIONS.zh.body).toContain('代码只是根因衍生的现象');
    expect(STANDING_ORDERS_SECTIONS.zh.body).toContain('例行修改留给 Git 和测试');
    expect(STANDING_ORDERS_SECTIONS.en.body).toContain('root cause');
    expect(STANDING_ORDERS_SECTIONS.en.body).toContain('Routine edits belong to Git and tests');
    const initBody = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-init')!.body;
    expect(initBody).not.toMatch(/adrkit:\s*standing-orders/);
    const agents = readFileSync(fileURLToPath(new URL('../AGENTS.md', import.meta.url)), 'utf8');
    expect(agents).not.toMatch(/adrkit:\s*standing-orders/);
    // ADR 24: AGENTS.md is the only instruction carrier, so the repository
    // must not regrow a CLAUDE.md — Claude Code skips AGENTS.md while one exists.
    expect(existsSync(fileURLToPath(new URL('../CLAUDE.md', import.meta.url)))).toBe(false);
  });

  it('the dogfooded AGENTS.md carries the canonical Chinese section verbatim', () => {
    // The repository dogfoods what it ships: the pasted section must equal the
    // zh registry entry, or this repo stops exercising its own template.
    const agents = readFileSync(fileURLToPath(new URL('../AGENTS.md', import.meta.url)), 'utf8');
    expect(agents).toContain(standingOrdersSection('zh'));
  });

  it('lint: the canonical Chinese body stays within three hundred characters', () => {
    // Chinese is the translation source; a body that keeps growing pushes
    // every translated section wider too. The cap forces compression at the
    // source instead of letting the section regrow into standing orders.
    const zh = STANDING_ORDERS_SECTIONS.zh;
    expect(Array.from(zh.body).length).toBeLessThanOrEqual(300);
    expect(zh.body.length).toBeGreaterThan(0);
    expect(zh.heading.length).toBeGreaterThan(0);
  });

  it('lint: every language section is a complete, anchor-bearing translation', () => {
    for (const section of Object.values(STANDING_ORDERS_SECTIONS)) {
      expect(section.heading).toMatch(/^## /);
      expect(section.body).toContain(STANDING_ORDERS_COMMAND);
      expect(section.body).not.toContain('<!--');
    }
    // The always-loaded section points at the four-question test instead of
    // restating it; the pointer must survive compression.
    expect(STANDING_ORDERS_SECTIONS.zh.body).toContain('何时记录的四问');
    expect(STANDING_ORDERS_SECTIONS.en.body).toContain('four-question recording test');
  });

  it('capture-side descriptions route by missing important context', () => {
    // Descriptions are the retrieval key in skill-based agents; they must
    // speak the agent's situational language, not the tool's category.
    const find = (name: string) => WORKFLOWS.find((workflow) => workflow.name === name)!;
    expect(find('adrkit-propose').description).toContain('important constraints or reasons that existing sources do not preserve');
    expect(find('adrkit-record').description).toContain('shipped choice has important constraints or reasons');
    expect(find('adrkit-grill').description).toContain('preserve only outcomes worth recording');
  });

  it('installs and refreshes awareness guidance without replacing project instructions', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    writeFileSync(join(root, 'AGENTS.md'), '# Existing project instructions\n');
    for (const target of ['.agents', '.claude']) {
      const skill = join(root, target, 'skills/adrkit-init/SKILL.md');
      expect(readFileSync(skill, 'utf8')).toContain(standingOrdersSection('en'));
      writeFileSync(skill, 'old installed skill');
    }
    updateCommand(root);
    for (const target of ['.agents', '.claude']) {
      const init = readFileSync(join(root, target, 'skills/adrkit-init/SKILL.md'), 'utf8');
      expect(init).toContain(standingOrdersSection('zh'));
      expect(init).toContain(standingOrdersSection('en'));
      expect(init).toContain('judged from the existing AGENTS.md, README, and records');
      for (const workflow of ['propose', 'record']) {
        const command = readFileSync(join(root, target, `commands/adrkit-${workflow}.md`), 'utf8');
        expect(command).toContain('adrkit list');
        expect(command).toContain('relevant');
      }
    }
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toBe('# Existing project instructions\n');
  });

  it('installs the standard .agents integration by default', () => {
    const root = makeTarget();
    initCommand(root);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/skills/adrkit-propose/SKILL.md'))).toBe(true);
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(false);
  });

  it('installs visualization independently and adds it on a default update', () => {
    const root = makeTarget();
    initCommand(root, 'claude', 'adrkit-visualize');
    for (const target of ['.agents', '.claude']) {
      expect(readdirSync(join(root, target, 'skills'))).toEqual(['adrkit-visualize']);
      expect(readFileSync(join(root, target, 'commands/adrkit-visualize.md'), 'utf8'))
        .toContain('adrkit atlas');
    }
    updateCommand(root);
    expect(readConfig(root).workflows).toEqual(['visualize']);

    const defaultRoot = makeTarget();
    initCommand(defaultRoot);
    rmSync(join(defaultRoot, '.agents/skills/adrkit-visualize'), { recursive: true });
    rmSync(join(defaultRoot, '.agents/commands/adrkit-visualize.md'));
    updateCommand(defaultRoot);
    expect(existsSync(join(defaultRoot, '.agents/skills/adrkit-visualize/SKILL.md'))).toBe(true);
    expect(existsSync(join(defaultRoot, '.agents/commands/adrkit-visualize.md'))).toBe(true);
  });

  it('adds the Claude Code exception with --tools claude', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    expect(existsSync(join(root, '.claude/skills/adrkit-propose/SKILL.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/skills/adrkit-propose/SKILL.md'))).toBe(true);
  });

  it('installs the optional visualization example and resolves command links to it', () => {
    const root = makeTarget();
    initCommand(root, 'claude', 'visualize');
    const source = readFileSync(fileURLToPath(new URL(
      '../skills/adrkit-visualize/examples/decision-atlas.html', import.meta.url,
    )), 'utf8');
    for (const target of ['.agents', '.claude']) {
      const skillDir = join(root, target, 'skills/adrkit-visualize');
      expect(readFileSync(join(skillDir, 'examples/decision-atlas.html'), 'utf8')).toBe(source);
      // ADR 18: ordinary archives keep status: implemented, so status alone
      // cannot tell the agent whether a record is current authority.
      const skill = readFileSync(join(skillDir, 'SKILL.md'), 'utf8');
      expect(skill).toContain('Determine `lifecycle` from the containing directory');
      expect(skill).toContain('Ordinary archives retain `status: implemented`');
      const commandDir = join(root, target, 'commands');
      const command = readFileSync(join(commandDir, 'adrkit-visualize.md'), 'utf8');
      const link = command.match(/\[the decision-atlas example\]\(([^)]+)\)/)?.[1];
      expect(link).toBeDefined();
      expect(readFileSync(join(commandDir, link!), 'utf8')).toBe(source);
    }
  });

  it('refreshes and restores the visualization example on update', () => {
    const root = makeTarget();
    initCommand(root, 'claude', 'visualize');
    const agentsRelative = join('.agents', 'skills', 'adrkit-visualize', 'examples', 'decision-atlas.html');
    const claudeRelative = join('.claude', 'skills', 'adrkit-visualize', 'examples', 'decision-atlas.html');
    const example = join(root, agentsRelative);
    const claudeExample = join(root, claudeRelative);
    const expected = readFileSync(example, 'utf8');
    writeFileSync(example, 'outdated example');
    rmSync(claudeExample);
    const output = updateCommand(root);
    expect(readFileSync(example, 'utf8')).toBe(expected);
    expect(readFileSync(claudeExample, 'utf8')).toBe(expected);
    expect(output).toContain(`rewrote ${agentsRelative}`);
    expect(output).toContain(`created ${claudeRelative}`);
    expect(updateCommand(root)).toContain(`unchanged ${agentsRelative}`);
  });

  it('removes deselected workflow resources while preserving the user\'s neighboring files', () => {
    const root = makeTarget();
    initCommand(root, 'claude', 'visualize');
    const userFile = join(root, '.agents/skills/adrkit-visualize/examples/user.html');
    writeFileSync(userFile, 'user-owned');
    updateCommand(root, undefined, 'propose');
    for (const target of ['.agents', '.claude']) {
      expect(existsSync(join(root, target, 'skills/adrkit-visualize/examples/decision-atlas.html'))).toBe(false);
      expect(existsSync(join(root, target, 'skills/adrkit-visualize/SKILL.md'))).toBe(false);
    }
    expect(readFileSync(userFile, 'utf8')).toBe('user-owned');
    expect(existsSync(join(root, '.claude/skills/adrkit-visualize'))).toBe(false);
  });

  it('removes the files of retired workflows and reports them', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    // Releases before the four-stage lifecycle installed these two. Their
    // skills still tell an agent to run commands that no longer exist, and an
    // update that only prunes deselected workflows never visits them.
    for (const target of ['.agents', '.claude']) {
      const retired = join(root, target, 'skills/adrkit-decide');
      mkdirSync(retired, { recursive: true });
      writeFileSync(join(retired, 'SKILL.md'), '---\nname: adrkit-decide\n---\n');
      writeFileSync(join(root, target, 'commands/adrkit-decide.md'), '---\ndescription: decide\n---\n');
    }
    writeFileSync(join(root, '.agents/commands/adrkit-accept.md'), '---\ndescription: accept\n---\n');
    // A file of the user's own under a retired name survives, and so does its folder;
    // the same name outside the integration targets is none of the tool's business.
    const kept = join(root, '.claude/skills/adrkit-decide/notes.txt');
    writeFileSync(kept, 'user-owned');
    const outside = join(root, 'skills/adrkit-decide/SKILL.md');
    mkdirSync(dirname(outside), { recursive: true });
    writeFileSync(outside, 'user-owned');

    const output = updateCommand(root);
    for (const target of ['.agents', '.claude']) {
      expect(existsSync(join(root, target, 'commands/adrkit-decide.md'))).toBe(false);
      expect(existsSync(join(root, target, 'skills/adrkit-decide/SKILL.md'))).toBe(false);
    }
    expect(existsSync(join(root, '.agents/skills/adrkit-decide'))).toBe(false);
    expect(existsSync(join(root, '.agents/commands/adrkit-accept.md'))).toBe(false);
    expect(readFileSync(kept, 'utf8')).toBe('user-owned');
    expect(readFileSync(outside, 'utf8')).toBe('user-owned');
    expect(output).toContain('removed retired integrations for: adrkit-accept, adrkit-decide');
  });

  it('does not install visualization resources when another workflow is selected', () => {
    const root = makeTarget();
    initCommand(root, 'agents', 'propose');
    expect(existsSync(join(root, '.agents/skills/adrkit-visualize'))).toBe(false);
  });

  it('rejects unknown and retired tool ids', () => {
    const root = makeTarget();
    expect(() => initCommand(root, 'not-a-tool')).toThrow(/unknown tool/);
    expect(() => initCommand(root, 'codex')).toThrow(/unknown tool/);
  });

  it('persists tools in config and update rewrites them', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    const config = configCommand(root);
    expect(config).toContain('agents');
    const output = updateCommand(root);
    expect(output).toContain(join('.agents', 'commands', 'adrkit-propose.md'));
  });

  it('update reports what each write actually did', () => {
    // Blanket "created" lines read like an incident in a managed repository
    // where nothing was created: the verb must reflect the write.
    const root = makeTarget();
    initCommand(root);
    const unchanged = updateCommand(root);
    expect(unchanged).toContain(
      `unchanged ${join('.agents', 'skills', 'adrkit-propose', 'SKILL.md')}`,
    );
    expect(unchanged).not.toMatch(/^  created /m);
    expect(unchanged).not.toMatch(/^  rewrote /m);

    writeFileSync(join(root, '.agents', 'skills', 'adrkit-init', 'SKILL.md'), 'old installed skill');
    const rewrote = updateCommand(root);
    expect(rewrote).toContain(`rewrote ${join('.agents', 'skills', 'adrkit-init', 'SKILL.md')}`);
    expect(rewrote).not.toMatch(/^  created /m);
  });

  it('init on a fresh target still reports created', () => {
    const root = makeTarget();
    const output = initCommand(root);
    expect(output).toContain(`created ${join('.agents', 'skills', 'adrkit-propose', 'SKILL.md')}`);
  });

  it('removes the claude exception when it is no longer selected', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    const output = updateCommand(root, 'agents');
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
    expect(output).toContain('removed integrations for: claude');
  });

  it('clears every integration with --tools none', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    updateCommand(root, 'none');
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/skills/adrkit-propose/SKILL.md'))).toBe(false);
    for (const target of ['.agents', '.claude']) {
      expect(existsSync(join(
        root, target, 'skills/adrkit-visualize/examples/decision-atlas.html',
      ))).toBe(false);
    }
  });

  it('cleans up integration roots when they empty out', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    updateCommand(root, 'agents');
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.claude'))).toBe(false);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
  });

  it('installs skills alongside commands', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    const installed = readFileSync(join(root, '.claude/skills/adrkit-propose/SKILL.md'), 'utf8');
    const skillsDir = fileURLToPath(new URL('../skills/', import.meta.url));
    const source = readFileSync(join(skillsDir, 'adrkit-propose', 'SKILL.md'), 'utf8');
    expect(installed).toBe(source);
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(true);
  });
});

describe('workflow subsets for tool integrations', () => {
  it('installs only the selected workflows', () => {
    const root = makeTarget();
    initCommand(root, undefined, 'init,record,validate');
    expect(existsSync(join(root, '.agents/commands/adrkit-record.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/skills/adrkit-validate/SKILL.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
    expect(readdirSync(join(root, '.agents/skills')).sort()).toEqual([
      'adrkit-init',
      'adrkit-record',
      'adrkit-validate',
    ]);
  });

  it('records the subset in config and a bare update keeps it', () => {
    const root = makeTarget();
    initCommand(root, undefined, 'record,validate');
    expect(readConfig(root).workflows).toEqual(['record', 'validate']);
    updateCommand(root);
    expect(existsSync(join(root, '.agents/commands/adrkit-record.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
    expect(readConfig(root).workflows).toEqual(['record', 'validate']);
  });

  it('leaves the config key absent when every workflow installs', () => {
    const root = makeTarget();
    initCommand(root);
    expect(readConfig(root).workflows).toBeUndefined();
  });

  it('config reports the effective workflow selection', () => {
    const root = makeTarget();
    initCommand(root, undefined, 'init,record,validate');
    expect(configCommand(root)).toContain('workflows: init, record, validate');
  });

  it('config reports the full default set when the key is absent', () => {
    const root = makeTarget();
    initCommand(root);
    // An absent key means the full set, and the report must name every workflow
    // so `config` never hides what `update` would install.
    expect(configCommand(root)).toContain(`workflows: ${WORKFLOW_NAMES.join(', ')}`);
  });

  it('prunes workflows that are no longer selected', () => {
    const root = makeTarget();
    initCommand(root);
    updateCommand(root, undefined, 'record');
    expect(existsSync(join(root, '.agents/commands/adrkit-record.md'))).toBe(true);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.agents/skills/adrkit-propose'))).toBe(false);
    expect(readConfig(root).workflows).toEqual(['record']);
  });

  it('expands back to the full set with --workflows all', () => {
    const root = makeTarget();
    initCommand(root, undefined, 'record');
    updateCommand(root, undefined, 'all');
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
    expect(readConfig(root).workflows).toEqual([
      'init',
      'grill',
      'visualize',
      'propose',
      'note',
      'record',
      'validate',
      'implement',
      'review',
      'reject',
      'archive',
      'supersede',
    ]);
  });

  it('accepts the adrkit- prefix and returns canonical order', () => {
    const root = makeTarget();
    initCommand(root, undefined, 'validate,adrkit-record');
    expect(readdirSync(join(root, '.agents/commands')).sort()).toEqual([
      'adrkit-record.md',
      'adrkit-validate.md',
    ]);
  });

  it('rejects unknown workflow names', () => {
    const root = makeTarget();
    expect(() => initCommand(root, undefined, 'record,publish')).toThrow(/unknown workflow "publish"/);
  });

  it('rejects an empty workflow selection', () => {
    const root = makeTarget();
    expect(() => initCommand(root, undefined, ' ')).toThrow(/at least one workflow/);
  });

  it('prunes the subset inside the Claude exception too', () => {
    const root = makeTarget();
    initCommand(root, 'claude', 'record');
    updateCommand(root, 'claude', 'validate');
    expect(existsSync(join(root, '.claude/commands/adrkit-record.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/commands/adrkit-validate.md'))).toBe(true);
  });
});

describe('update writes the selected tools back to config.yaml', () => {
  it('records the standard target and re-installs it on a bare update', () => {
    const root = makeTarget();
    initCommand(root);
    expect(readConfig(root).tools).toEqual(['agents']);
    updateCommand(root);
    expect(readConfig(root).tools).toEqual(['agents']);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
  });

  it('respects a recorded opt-out on a bare update', () => {
    const root = makeTarget();
    initCommand(root);
    updateCommand(root, 'none');
    expect(readConfig(root).tools).toEqual([]);
    updateCommand(root);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
  });

  it('a bare update leaves a fresh init config byte-identical', () => {
    // init writes the config from a hand template while update rewrites it
    // through the yaml library: the two emitters must agree byte for byte,
    // or every new repository sees a spurious config diff on its first
    // bare `adrkit update` (`[agents]` -> `[ agents ]`).
    const cases: Array<[string | undefined, string | undefined]> = [
      [undefined, undefined],
      ['claude', undefined],
      ['none', undefined],
      [undefined, 'init,record,validate'],
      ['claude', 'record'],
    ];
    for (const [tools, workflows] of cases) {
      const root = makeTarget();
      initCommand(root, tools, workflows);
      const before = readFileSync(join(root, 'adr', 'config.yaml'), 'utf8');
      updateCommand(root);
      const after = readFileSync(join(root, 'adr', 'config.yaml'), 'utf8');
      expect(after, `tools=${tools} workflows=${workflows}`).toBe(before);
    }
  });

  it('preserves context, rules, and comments when rewriting tools', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    writeFileSync(
      join(root, 'adr', 'config.yaml'),
      `# ADR Kit configuration
context: |
  Tech stack: TypeScript

# AI tool integrations written by adrkit init --tools.
tools: [claude] # managed by adrkit

# Optional per-status conventions.
rules:
  proposal:
    - Keep proposals under 500 words.
`,
    );
    updateCommand(root);
    const config = readConfig(root);
    expect(config.tools).toEqual(['agents', 'claude']);
    expect(config.context).toContain('Tech stack: TypeScript');
    expect(config.rules?.proposal).toContain('Keep proposals under 500 words.');
    const raw = readFileSync(join(root, 'adr', 'config.yaml'), 'utf8');
    expect(raw).toContain('# AI tool integrations written by adrkit init --tools.');
    expect(raw).toContain('# managed by adrkit');
  });

  it('defaults to the standard target when the key is missing', () => {
    const root = makeTarget();
    initCommand(root);
    writeFileSync(join(root, 'adr', 'config.yaml'), 'context: |\n  Domain: payments\n');
    updateCommand(root);
    const config = readConfig(root);
    expect(config.tools).toEqual(['agents']);
    expect(config.context).toContain('Domain: payments');
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(true);
  });

  it('--tools none clears skills and records an empty set', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    updateCommand(root, 'none');
    expect(readConfig(root).tools).toEqual([]);
    expect(existsSync(join(root, '.agents/skills/adrkit-propose/SKILL.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/skills/adrkit-propose/SKILL.md'))).toBe(false);
    expect(existsSync(join(root, '.agents/skills'))).toBe(false);
    expect(existsSync(join(root, '.claude/skills'))).toBe(false);
    expect(existsSync(join(root, '.agents/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.claude/commands/adrkit-propose.md'))).toBe(false);
    expect(existsSync(join(root, '.agents'))).toBe(false);
    expect(existsSync(join(root, '.claude'))).toBe(false);
  });

  it('propose workflow guides a supersession check', () => {
    const propose = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-propose');
    expect(propose?.body).toContain('adrkit list');
    expect(propose?.body).toContain('search the active records');
    expect(propose?.body).toContain('Full replacement');
    expect(propose?.body).toContain('Partial replacement');
    expect(propose?.body).toContain('keep the implemented decision active until the replacement ships');
    expect(propose?.body).toContain('After shipping, use `adrkit implement`');
    expect(propose?.body).toContain('adrkit supersede --by');
  });

  it('decision-point workflows require re-querying the repo state', () => {
    const grill = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-grill');
    const propose = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-propose');
    const implement = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-implement');
    const supersede = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-supersede');
    expect(grill?.body).toContain('adrkit list');
    expect(propose?.body).toContain('adrkit list');
    expect(implement?.body).toContain('adrkit show <name>');
    expect(supersede?.body).toContain('validate it');
  });

  it('grill workflow interrogates before it records', () => {
    // The skill must carry the method (tree, frontier), credit its source,
    // and end in the CLI instead of free-form notes.
    const grill = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-grill');
    expect(grill?.body).toContain('design tree');
    expect(grill?.body).toContain('frontier');
    expect(grill?.body).toContain('mattpocock/skills');
    expect(grill?.body).toContain('Do not ask the user for facts');
    expect(grill?.body).toContain('--decided-by');
    expect(grill?.body).toContain('adrkit validate <name>');
    expect(grill?.body).toContain('--raised-by');
    expect(grill?.body).toContain('## Deliberation');
    expect(grill?.body).toContain('If no outcome qualifies');
    expect(grill?.body).toContain('preserve the complete session tree');
    expect(grill?.body).not.toContain('Record every choice the session settles');
    expect(grill?.body).not.toContain('adrkit graph --html');
    expect(grill?.body).toContain('adrkit propose');
    expect(grill?.description).toContain('preserve only outcomes worth recording');
  });

  it('installs selective recording judgment through skills and commands on both targets', () => {
    const root = makeTarget();
    initCommand(root, 'agents,claude');
    for (const target of ['.agents', '.claude']) {
      for (const workflow of ['propose', 'record', 'grill']) {
        for (const path of [`skills/adrkit-${workflow}/SKILL.md`, `commands/adrkit-${workflow}.md`]) {
          const installed = readFileSync(join(root, target, path), 'utf8');
          // Distribution checks, not evidence of a model's semantic judgment.
          for (const requirement of [
            '## When to record',
            'Can code, tests, or Git explain this choice?',
            'only say "we did X"',
            'hidden and durable enough to guide future choices',
            'routine upgrade, naming change, format migration',
            'it is not an ADR',
            'forgetting it would cost nothing',
            'not a score or an all-must-pass checklist', 'user conversation',
            'Upgraded adr-kit', "button's spacing",
            'an existing record is not precedent', 'archive it without authorization',
          ]) expect(installed).toContain(requirement);
          // The retired three questions must not creep back into the templates.
          for (const retired of ['What would be lost?', 'What would forgetting cost?', 'What should survive?']) {
            expect(installed).not.toContain(retired);
          }
        }
      }
      const note = readFileSync(join(root, target, 'skills/adrkit-note/SKILL.md'), 'utf8');
      expect(note).toContain('not a promise to create an ADR');
      const implement = readFileSync(join(root, target, 'skills/adrkit-implement/SKILL.md'), 'utf8');
      expect(implement).toContain("a proposal's existence is not proof of value");
      const review = readFileSync(join(root, target, 'skills/adrkit-review/SKILL.md'), 'utf8');
      expect(review).toContain('repeated synchronization');
    }
  });

  it('visualize owns rendering and browser delivery', () => {
    const visualize = WORKFLOWS.find((workflow) => workflow.name === 'adrkit-visualize');
    expect(visualize?.description).toContain('visualize an existing ADR');
    expect(visualize?.body).toContain('adrkit atlas --out');
    expect(visualize?.body).toContain('adrkit atlas --record <name>');
    expect(visualize?.body).toContain('open the generated file in the default browser');
  });
});

describe('installed evidence-based co-design', () => {
  it('delivers the evidence contract through init and update to both clients', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    for (const target of ['.agents', '.claude']) {
      const skill = (name: string) => readFileSync(join(root, target, 'skills', name, 'SKILL.md'), 'utf8');
      // Simulate an old installation: update must restore the canonical guidance.
      writeFileSync(join(root, target, 'skills/adrkit-grill/SKILL.md'), '# Old installation\n');
      updateCommand(root);
      for (const name of ['adrkit-grill', 'adrkit-propose', 'adrkit-record']) {
        const text = skill(name);
        expect(text).toContain('observations, inferences, and unknowns');
        expect(text).toContain('Do not invent reasons or alternatives');
        expect(text).toContain('no new required field or section');
        expect(text).toContain('passive approval do not establish who decided');
      }
      expect(skill('adrkit-grill')).toContain('constraints that still hold, changed assumptions, and conflicts');
      expect(skill('adrkit-note')).toContain('a source is optional');
      expect(skill('adrkit-note')).toContain('Candidate: use SQLite; rationale unknown');
      expect(skill('adrkit-review')).toContain('adrkit relevant --base <review-base>');
      expect(skill('adrkit-review')).toContain('adrkit relevant --staged');
      expect(skill('adrkit-review')).toContain('not code compliance');
      expect(skill('adrkit-init')).toContain('translation of the Chinese source');
    }
  });
});

describe('committed workflow skill exports', () => {
  const skillsDir = fileURLToPath(new URL('../skills/', import.meta.url));

  it('committed skill files match the current workflow definitions and format', () => {
    for (const workflow of WORKFLOWS) {
      const path = join(skillsDir, workflow.name, 'SKILL.md');
      const expected = `---\nname: ${workflow.name}\ndescription: ${workflow.description}\n---\n\n${workflow.body}\n`;
      expect(readFileSync(path, 'utf8'), `${workflow.name}: generated skill is stale; edit WORKFLOWS in src/core/tool-integrations.ts and run npm run build`).toBe(expected);
    }
  });

  it('committed skill directories match the workflow inventory', () => {
    const dirs = readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(dirs).toEqual(WORKFLOWS.map((workflow) => workflow.name).sort());
  });
});

describe('installed atlas theme contract', () => {
  it('installs and updates both themes with the same selection policy', () => {
    const root = makeTarget();
    initCommand(root, 'claude');
    for (const target of ['.agents', '.claude']) {
      const skillPath = join(root, target, 'skills/adrkit-visualize/SKILL.md');
      const resourcePath = join(root, target, 'skills/adrkit-visualize/examples/decision-atlas.html');
      const verify = () => {
        const skill = readFileSync(skillPath, 'utf8');
        expect(skill).toContain('The agent owns selection');
        expect(skill).toContain('omit `--theme`');
        expect(skill).toContain('When updating an existing atlas, preserve');
        expect(skill).toContain('do not prompt for a theme');
        expect(skill).toContain('shuffled desk of real decision files');
        expect(skill).toContain('opening the next file takes a separate card click');
        expect(skill).toContain('a quiet reset only after exhaustion');
        const resource = readFileSync(resourcePath, 'utf8');
        expect(resource).toContain('data-atlas-style="folio"');
        expect(resource).toContain('data-atlas-style="signal"');
        expect(resource).toContain('data-insight-layout');
      };
      verify();
      writeFileSync(skillPath, '# Old theme instructions\n');
      writeFileSync(resourcePath, '<!-- old single-theme resource -->');
      updateCommand(root);
      verify();
    }
  });
});

describe('npm package resources', () => {
  it('lists every declared workflow resource in the package files', () => {
    // Resources are read at runtime from skills/; a missing files entry keeps
    // the source-tree tests green but breaks init/update in the published package.
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      files: string[];
    };
    for (const workflow of WORKFLOWS) {
      for (const resource of workflow.resources ?? []) {
        expect(pkg.files, `${workflow.name}: ${resource}`).toContain(
          `skills/${workflow.name}/${resource}`,
        );
      }
    }
  });
});

describe('completionCommand', () => {
  it('offers named atlas themes in each shell', () => {
    expect(completionCommand('bash')).toContain('compgen -W "folio signal random"');
    expect(completionCommand('zsh')).toContain(':theme:(folio signal random)');
    expect(completionCommand('fish')).toContain('-l theme -x -a "folio signal random"');
  });

  it('prints bash completion', () => {
    expect(completionCommand('bash')).toContain('complete -F _adrkit_completion adrkit');
  });

  it('offers fish command names only in the subcommand position', () => {
    // Without `__fish_use_subcommand`, fish offers every command name as an
    // argument wherever it appears, including where the CLI expects free text.
    const fish = completionCommand('fish');
    expect(fish).toMatch(/^complete -c adrkit -n "__fish_use_subcommand" -f -a "init"$/m);
    expect(fish).not.toMatch(/^complete -c adrkit -f -a /m);
  });

  it('names the required declaration and its two values in every shell', () => {
    // `--decided-by` is required to record a decision, so leaving it out of the
    // completion would leave the caller to guess a required argument. Fish
    // spells a long option `-l name`; the others carry the literal flag.
    expect(completionCommand('bash')).toContain('--decided-by');
    expect(completionCommand('bash')).toContain('--raised-by');
    expect(completionCommand('zsh')).toContain(
      "'--decided-by=[whose judgment settled the decision]:declared by:(human agent)'",
    );
    expect(completionCommand('zsh')).toContain(
      "'--raised-by=[who raised the decision]:declared by:(human agent)'",
    );
    expect(completionCommand('fish')).toContain('-l decided-by -x -a "human agent"');
    expect(completionCommand('fish')).toContain('-l raised-by -x -a "human agent"');
  });

  it('describes every atlas value option instead of printing undefined', () => {
    const zsh = completionCommand('zsh');
    expect(zsh).not.toContain('undefined');
    expect(zsh).toContain("'--record=[the record whose deliberation tree to render]:record:'");
    expect(zsh).toContain("'--format=[output format for the selected object]:format:'");
    expect(zsh).toContain("'--lang=[atlas page language: en or zh]:lang:'");
  });

  it('declares the value-taking options as taking a value', () => {
    // Registering `--out`, `--tools`, `--workflows`, `--by`, or `--reason` as a
    // flag makes each shell offer the option list where the CLI expects a
    // value. zsh needs the `=` and an argument slot, fish needs `-x`.
    const zsh = completionCommand('zsh');
    expect(zsh).toContain("'--tools=[AI tools to install integrations for]:tools:'");
    expect(zsh).toContain("'--workflows=[workflows to install]:workflows:'");
    expect(zsh).toContain("'--by=[the decision that replaces this one]:by:'");
    expect(zsh).toContain("'--reason=[why this record changes lifecycle]:reason:'");
    expect(zsh).toContain("'--out=[write the output to this file]:out:'");
    const fish = completionCommand('fish');
    for (const option of ['tools', 'workflows', 'by', 'reason', 'out']) {
      expect(fish, option).toMatch(
        new RegExp(`__fish_seen_subcommand_from \\w+" -l ${option} -x`),
      );
    }
    // Booleans stay valueless in both shells: list now takes only --help.
    expect(fish).toMatch(/__fish_seen_subcommand_from list" -l help$/m);
    expect(zsh).toMatch(/list\) _arguments --help '1:argument:'/);
  });

  it('gives commands outside the option table a fallback branch in zsh', () => {
    // Without a default arm a command that has no entry completes nothing at
    // all (zsh falls back to files); the fallback keeps the surface uniform.
    expect(completionCommand('zsh')).toContain("*) _arguments '--help' '1:argument:' ;;");
  });

  it.skipIf(process.platform === 'win32')(
    'completes the declaration values through a real bash',
    () => {
      // Piping the script through stdin keeps bash away from re-parsing the
      // completion script (and its quoting) a second time.
      const answer = (words: string, cword: number): string =>
        execFileSync(
          'bash',
          ['-s'],
          {
            encoding: 'utf8',
            input: [
              completionCommand('bash'),
              `COMP_WORDS=${words}`,
              `COMP_CWORD=${cword}`,
              '_adrkit_completion',
              'printf "%s " "${COMPREPLY[@]}"',
            ].join('\n'),
          },
        ).trim();

      // The two branches that matter: offering the values after the flag, and
      // still offering the command names themselves.
      expect(answer(`(adrkit record SQLite --decided-by '')`, 4)).toBe('human agent');
      expect(answer(`(adrkit implement draft --decided-by '')`, 4)).toBe('human agent');
      // The flag is offered only where it is implemented, and its values only
      // after it: no command list leaks into an argument position.
      expect(answer(`(adrkit record --dec)`, 2)).toBe('--decided-by');
      expect(answer(`(adrkit record '')`, 2)).toContain('--decided-by');
      expect(answer(`(adrkit list --dec)`, 2)).toBe('');
      expect(answer(`(adrkit propose SQLite --decided-by '')`, 4)).not.toContain('human');
      expect(answer(`(adrkit val)`, 1)).toBe('validate');
      // A value option consumes the next word, so the option list must not
      // come back where the CLI is waiting for a value.
      expect(answer(`(adrkit atlas '')`, 2)).toContain('--out');
      expect(answer(`(adrkit atlas --out '')`, 3)).toBe('');
      expect(answer(`(adrkit atlas --theme '')`, 3)).toBe('folio signal random');
      expect(answer(`(adrkit atlas --theme s)`, 3)).toBe('signal');
      expect(answer(`(adrkit list --theme '')`, 3)).toBe('');
      expect(answer(`(adrkit init --tools '')`, 3)).toBe('');
    },
  );

  it.skipIf(spawnSync('zsh', ['--version']).status !== 0)(
    'completes options and values in a real zsh completion context',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'adrkit-zsh-'));
      tempDirs.push(dir);
      writeFileSync(join(dir, '_adrkit'), completionCommand('zsh'));
      // Hosted runners can carry writable directories in their system fpath.
      // Exercise that case locally too: compinit must ignore them, not wait for
      // an interactive security confirmation that this harness cannot answer.
      const untrusted = join(dir, 'untrusted');
      mkdirSync(untrusted);
      chmodSync(untrusted, 0o777);
      const cases = [
        ['adrkit val', 'adrkit validate'],
        ['adrkit record SQLite --dec', 'adrkit record SQLite --decided-by='],
        ['adrkit record "Use SQLite" --decided-by h', 'adrkit record "Use SQLite" --decided-by human'],
        ['adrkit implement draft --decided-by a', 'adrkit implement draft --decided-by agent'],
        ['adrkit record --decided-by h', 'adrkit record --decided-by human'],
        ['adrkit record SQLite --decided-by=a', 'adrkit record SQLite --decided-by=agent'],
        ['adrkit propose SQLite --dec', 'adrkit propose SQLite --dec'],
        // A value option declares an argument slot, so zsh offers no candidate
        // and leaves the buffer alone instead of repeating the option list.
        // (Valueless options are pinned by the string assertions above: this
        // harness only observes insertion for options that take an argument.)
        ['adrkit atlas --out ', 'adrkit atlas --out'],
        ['adrkit init --tools ', 'adrkit init --tools'],
      ];
      // zpty provides the real ZLE context required by _arguments. Ctrl-X
      // reports the buffer after Tab without executing the proposed command.
      const output = execFileSync('zsh', ['-f'], {
        encoding: 'utf8',
        // zsh + zpty + nine completion rounds run ~5s idle and past 10s when the
        // suite's 20 workers oversubscribe the machine. d2ada0f raised the global
        // testTimeout for the same class of flake, but this call carries its own
        // 10s cap that the global value cannot extend, so it stayed the one test
        // that could still time out. Keep this below the vitest cap so a genuine
        // hang still fails as an explicit ETIMEDOUT rather than a pass.
        timeout: 25000,
        env: { ...process.env, TERM: 'xterm', ADRKIT_COMPLETION_DIR: dir },
        input: [
          'zmodload zsh/zpty',
          'zpty shell zsh -f',
          `trap 'zpty -d shell 2>/dev/null' EXIT`,
          `zpty -w shell 'fpath=("$ADRKIT_COMPLETION_DIR/untrusted" "$ADRKIT_COMPLETION_DIR" $fpath); autoload -Uz compinit; compinit -i -D; bindkey "^I" expand-or-complete; report() { print -r -- "RESULT:$BUFFER"; zle .kill-whole-line; }; zle -N report; bindkey "^X" report; print READY'`,
          `zpty -r shell output '*READY\r\n*'`,
          ...cases.flatMap(([input]) => [
            `zpty -w -n shell $'${input}\\t\\x18'`,
            `zpty -r shell output '*RESULT:*\r\n*'`,
            'print -r -- "$output"',
          ]),
          'zpty -d shell',
        ].join('\n'),
      });
      const buffers = [...output.matchAll(/RESULT:([^\r\n]*)/g)].map((match) => match[1]!.trimEnd());
      expect(buffers).toEqual(cases.map(([, expected]) => expected));
    },
    30000,
  );

  it.skipIf(spawnSync('fish', ['--version']).status !== 0)(
    'completes space-separated declaration values through a real fish',
    () => {
      // fish 3.x cannot read Node's Linux stdin socket as a script. Pass the
      // script explicitly; retain the real shell and all completion assertions.
      const answer = (command: string): string[] => execFileSync(
        'fish', ['--no-config', '-c', `${completionCommand('fish')}\ncomplete -C '${command}'\n`],
        { encoding: 'utf8' },
      ).trim().split('\n').map((line) => line.split('\t')[0]!);
      expect(answer('adrkit record SQLite --decided-by ')).toEqual(['agent', 'human']);
      expect(answer('adrkit implement draft --decided-by h')).toEqual(['human']);
      expect(answer('adrkit record SQLite --decided-by=a')).toContain('--decided-by=agent');
      expect(answer('adrkit propose SQLite --decided-by ')).not.toContain('human');
      // `-x` on a value option suppresses both the option list and file
      // candidates, since the CLI expects a value the shell cannot enumerate.
      expect(answer('adrkit atlas --out ')).not.toContain('--dot');
      expect(answer('adrkit init --tools ')).not.toContain('--workflows');
    },
  );

  it('rejects unsupported shells', () => {
    expect(() => completionCommand('powershell')).toThrow(/unsupported shell/);
  });
});

it('leaves unchanged commands, skills, resources and config untouched on repeat update', () => {
  const root = makeTarget();
  initCommand(root);
  updateCommand(root);
  const paths = [
    'adr/config.yaml',
    '.agents/commands/adrkit-visualize.md',
    '.agents/skills/adrkit-visualize/SKILL.md',
    '.agents/skills/adrkit-visualize/examples/decision-atlas.html',
  ].map(path => join(root, path));
  for (const path of paths) utimesSync(path, 1000000000, 1000000000);
  const before = paths.map(path => statSync(path).mtimeMs);
  updateCommand(root);
  expect(paths.map(path => statSync(path).mtimeMs)).toEqual(before);
});
