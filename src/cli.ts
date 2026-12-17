import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { VERSION } from './version.js';
import type { DecidedBy, RaisedBy } from './core/adr.js';
import { isActor } from './core/adr.js';
import { parseArgsOptions, unsupportedOptions } from './core/cli-options.js';
import { archiveCommand } from './commands/archive.js';
import { atlasCommand } from './commands/atlas.js';
import { completionCommand } from './commands/completion.js';
import { configCommand } from './commands/config.js';
import { deleteCommand } from './commands/delete.js';
import { hookInstallCommand, hookRunCommand, hookUninstallCommand } from './commands/hook.js';
import { recordCommand } from './commands/record.js';
import { implementCommand } from './commands/implement.js';
import { initCommand } from './commands/init.js';
import { instructionsCommand } from './commands/instructions.js';
import { listCommand } from './commands/list.js';
import { noteCommand } from './commands/note.js';
import { proposeCommand } from './commands/propose.js';
import { rejectCommand } from './commands/reject.js';
import { relevantCommand } from './commands/relevant.js';
import { showCommand } from './commands/show.js';
import { statusCommand } from './commands/status.js';
import { supersedeCommand } from './commands/supersede.js';
import { updateCommand } from './commands/update.js';
import { validateCommand } from './commands/validate.js';

const HELP = `adrkit ${VERSION} - A lightweight ADR workflow for humans and agents (npm package: adr-kit)

Getting started:
  1. Run adrkit init in your project to create adr/ and install workflow skills.
     Skills default to .agents/; --tools claude adds .claude/ copies.
     For an initialized project, use adrkit update when integrations need refreshing.
  2. Read the installed adrkit-init skill and add its matching-language
     section to AGENTS.md, preserving existing project rules. The CLI
     leaves AGENTS.md for you to edit.
  3. adrkit list shows the inventory whenever you or your agent want to
     consult past decisions; setup does not need repeating.
     Record architectural choices whose rationale should guide future work.
  Guide: https://github.com/luochang212/adr-kit#tell-your-agent

Records live in adr/proposed/, adr/implemented/, adr/rejected/, or adr/archived/.
An unshipped proposal stays proposed until implementation. record and
implement require two declarations. --raised-by records who put the decision on
the table; --decided-by records whose judgment settled it: human when a person
determined the direction (they stated it, changed a proposal into what shipped,
or you are recording one they made earlier), agent when it came from the
agent's own judgment. Either axis may be human or agent, and the CLI neither
infers nor verifies either.

Usage:
  adrkit init [path] [--tools <list>] [--workflows <list>]
                                           Initialize an ADR Kit repository
  adrkit record <title> --raised-by <human|agent> --decided-by <human|agent>
                                           Record an already-shipped decision
  adrkit propose <title>                     Create an unshipped proposal
  adrkit note <text>                         Park a one-line decision note in adr/notes.md
  adrkit implement <name> --raised-by <human|agent> --decided-by <human|agent>
                                           Mark shipped proposal implemented; assign number
  adrkit reject <name> --reason <reason>     Reject a proposal; keep it as an anti-pattern
  adrkit archive <name> --reason <reason>    Retire an implemented record
  adrkit supersede <name> --by <name>        Replace and archive an implemented decision
  adrkit delete <name>                       Remove a record that should never have existed
  adrkit list                                List all lifecycle records
  adrkit relevant [<path>... | --base <git-ref> | --staged]
                                           Retrieve scoped records for planned files or Git changes
  adrkit show <name>                         Show a record
  adrkit status                              Show lifecycle counts and validity
  adrkit instructions                        Print the next workflow step
  adrkit validate [<name> | --all]
                                           Validate one record or the whole repo
  adrkit update [--tools <list>] [--workflows <list>]
                                           Rewrite AI tool integrations
  adrkit config                              Print the current configuration
  adrkit hook <install|uninstall|run>
                                           Manage the pre-commit decision check
  adrkit atlas [--out <path>] [--map | --record <name>] [--lang <en|zh>] [--theme <folio|signal|random>] [--format <mermaid|dot|text|html>] [--formal-only]
                                           Write the decision atlas; --map selects the decision map, --record selects one deliberation tree
  adrkit completion <bash|zsh|fish>          Print a shell completion script
  adrkit version                             Print the version
  adrkit help                                Print this help
  adrkit -h, --help                          Print this help
  adrkit -V, --version                       Print the version

adrkit atlas writes the decision atlas from the current records: a single
self-contained HTML page with the decision map, a browsable directory, and
every record's text. --format html keeps this full atlas; --out <path> writes
it to a file instead of stdout. Example: adrkit atlas --format html --out adr.html.
--map explicitly selects the standalone decision map (HTML by default).
With --map, --format chooses mermaid, dot, text, or html; --formal-only drops mined edges. Example: adrkit atlas --map --out map.html.
A non-HTML format without --map or --record is rejected, not routed to a map.
--map and --record are mutually exclusive. --record <name> selects that
record's deliberation tree, with HTML as its default; --format html|mermaid|text
sets its encoding. All three objects default to HTML. The full atlas chrome is
English by default; --lang zh renders it in Chinese.
Full atlases offer Folio (paper/editorial) and Signal (dark/instrumental).
--theme folio|signal selects one; omitted --theme renders Signal, and
--theme random rolls a fair 50/50 coin once at generation. The file keeps
that theme: no system preference or page switch. No theme prompt is needed.
--theme applies only to the full atlas, not --map or --record.
Atlas accepts no positional arguments; use --record <name> for a record.
With --out, the receipt identifies the object, format, and destination; stdout
without --out contains only the artifact.

Run from anywhere inside the project; commands discover the nearest adr/ directory.
`;

export function main(argv: string[]): void {
  try {
    const output = dispatch(argv);
    if (output !== undefined) console.log(output);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

function dispatch(argv: string[]): string | undefined {
  const { values, positionals, tokens } = parseArgs({
    args: argv,
    allowPositionals: true,
    tokens: true,
    options: parseArgsOptions(),
  });

  if (values.version) return VERSION;
  if (values.help) return HELP;

  const command = positionals[0] ?? '';
  const rest = positionals.slice(1);

  // Only record and implement assign provenance. Anywhere else the flags are a
  // mistake, not something to ignore, and this has to run before the switch
  // so a non-recording command never reaches the required-declaration check.
  for (const flag of ['decided-by', 'raised-by'] as const) {
    if (values[flag] !== undefined && command !== 'record' && command !== 'implement') {
      throw new Error(
        `adrkit ${command.length > 0 ? command : '(no command)'} does not take --${flag}`,
      );
    }
  }

  // Every other option is command-specific too: reject one a command does not
  // list instead of silently ignoring it. `--out` on `tree` was the sharp
  // case, where the caller got stdout and no file.
  const supplied = tokens
    .filter((token) => token.kind === 'option' && token.name !== undefined)
    .map((token) => `--${String(token.name)}`);
  const unsupported = unsupportedOptions(command, supplied);
  if (unsupported.length > 0) {
    throw new Error(`adrkit ${command} does not take ${unsupported.join(', ')}`);
  }

  const cwd = process.cwd();
  switch (command) {
    case '':
      console.error(HELP);
      process.exitCode = 1;
      return;
    case 'init':
      if (rest.length > 1) throw new Error('init takes at most one path');
      return initCommand(rest[0] ?? cwd, values.tools, values.workflows);
    case 'propose':
      return proposeCommand(joinTitle(rest, command), cwd);
    case 'note':
      return noteCommand(joinTitle(rest, command, 'line of text'), cwd);
    case 'record':
    case 'implement': {
      const title = command === 'record' ? joinTitle(rest, command) : oneName(rest, command);
      const run = command === 'record' ? recordCommand : implementCommand;
      return run(title, cwd, requireDecidedBy(values['decided-by']), requireRaisedBy(values['raised-by']));
    }
    case 'reject':
    case 'archive': {
      const run = command === 'reject' ? rejectCommand : archiveCommand;
      return run(oneName(rest, command), requireReason(values.reason, command), cwd);
    }
    case 'supersede':
      if (!values.by?.trim()) throw new Error('supersede requires --by <name>');
      return supersedeCommand(oneName(rest, command), values.by, cwd);
    case 'delete':
      return deleteCommand(oneName(rest, command), cwd);
    case 'show':
      return showCommand(oneName(rest, command), cwd);
    case 'relevant': {
      const result = relevantCommand(rest, cwd, values);
      if (!result.complete) process.exitCode = 1;
      return result.output;
    }
    case 'hook': {
      const mode = rest.length === 0 ? '' : oneName(rest, command, 'mode');
      if (mode === 'install') return hookInstallCommand(cwd, process.argv[1]);
      if (mode === 'uninstall') return hookUninstallCommand(cwd);
      if (mode !== 'run') throw new Error('hook requires install, uninstall, or run');
      const result = hookRunCommand(cwd);
      if (!result.ok) process.exitCode = 1;
      return result.output || undefined;
    }
    case 'atlas':
      if (rest.length > 0) {
        throw new Error('adrkit atlas does not take positional arguments; use --record <name> to select a deliberation tree');
      }
      return atlasCommand(cwd, { ...values, formalOnly: values['formal-only'] });
    case 'completion':
      return completionCommand(rest.length === 0 ? '' : oneName(rest, command, 'shell name'));
    case 'status':
    case 'validate': {
      if (command === 'status') noPositionals(rest, command);
      if (values.all && rest.length > 0) throw new Error('validate takes either a record name or --all, not both');
      const result = command === 'status' ? statusCommand(cwd) : validateCommand(cwd, oneNameOrNone(rest));
      if (!result.valid) process.exitCode = 1;
      return result.output;
    }
    case 'help':
      noPositionals(rest, command);
      return HELP;
    case 'version':
      noPositionals(rest, command);
      return VERSION;
    case 'update':
      noPositionals(rest, command);
      return updateCommand(cwd, values.tools, values.workflows);
    case 'list':
    case 'instructions':
    case 'config':
      noPositionals(rest, command);
      return { list: listCommand, instructions: instructionsCommand, config: configCommand }[command](cwd);
    default:
      throw new Error(`unknown command "${command}"\n\n${HELP}`);
  }
}

/**
 * Title-shaped positional: the shell splits an unquoted multi-word title into
 * separate words, so they are joined back rather than silently dropping every
 * word after the first. An empty title is still an error; the noun names what
 * the command's own synopsis calls it.
 */
function joinTitle(rest: string[], command: string, noun: string = 'title'): string {
  const title = rest.join(' ').trim();
  if (title.length === 0) {
    throw new Error(`${command} requires a ${noun}`);
  }
  return title;
}

/**
 * Identifier-shaped positional: a record name is one token, so extra words are
 * a mistake to report, not words to join or drop. The noun defaults to the
 * record commands' "title or name"; commands whose positional is not a record
 * name pass their own.
 */
function oneName(rest: string[], command: string, noun: string = 'title or name'): string {
  if (rest.length === 0 || rest[0]!.trim().length === 0) {
    throw new Error(`${command} requires a ${noun}`);
  }
  if (rest.length > 1) {
    throw new Error(`${command} takes one name, got ${rest.length} arguments: ${rest.join(' ')}`);
  }
  return rest[0]!;
}

/** `validate` without `--all` may name one record or none (the whole repo). */
function oneNameOrNone(rest: string[]): string | undefined {
  if (rest.length === 0) return undefined;
  return oneName(rest, 'validate');
}

function noPositionals(rest: string[], command: string): void {
  if (rest.length > 0) {
    throw new Error(`adrkit ${command} takes no positional arguments`);
  }
}

function requireReason(value: string | undefined, command: string): string {
  if (value === undefined || value.trim().length === 0) {
    throw new Error(`${command} requires --reason <reason>`);
  }
  return value;
}

/**
 * `decided-by` is a declaration of where the choice came from, so the CLI asks
 * for it instead of guessing: no environment, terminal, or agent marker can
 * tell it who chose. The prompt states the same boundary the docs do, because
 * whoever reads this message is about to record a decision.
 */
function requireDecidedBy(value: string | undefined): DecidedBy {
  if (isActor(value)) return value;
  const problem = value === undefined ? 'is required' : `must be "human" or "agent", got "${value}"`;
  throw new Error(
    `--decided-by ${problem}:\n` +
      '  human   a person determined the direction: they stated it, changed a proposal\n' +
      '          into what shipped, or you are recording one they made earlier\n' +
      '  agent   the choice came from the agent\'s own judgment, not a person\'s;\n' +
      '          a person merely letting it through does not make it human',
  );
}

/**
 * `raised-by` is the other provenance axis: who put the decision on the table,
 * which is not the same as whose judgment settled it. Declared, never inferred.
 */
function requireRaisedBy(value: string | undefined): RaisedBy {
  if (isActor(value)) return value;
  const problem = value === undefined ? 'is required' : `must be "human" or "agent", got "${value}"`;
  throw new Error(
    `--raised-by ${problem}:\n` +
      '  human   a person put the decision on the table\n' +
      '  agent   the agent raised it, even if a person later settled the direction',
  );
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
