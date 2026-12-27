// value: a reference page of three commands, one of the command line's own and two of the extension `ports`.
const page = [
    '# The commands',
    '',
    '| Command | Call | Reaches | Takes | Options | Refuses with | Closed | Stories |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    '| `spwn reset` | `memory.reset`, excepted | this Mac | | `--plan`, `--confirm` | `not-open` | | 0 of 3 |',
    '| `spwn ports share` | `ports.share` | a machine | `<port>` `[--to <local, public>]` | `--plan`, `--confirm` | `not-open` | | 0 of 4 |',
    '| `spwn ports list`, `spwn ports` | `ports.list` | a machine | | | `not-open` | | 0 of 1 |',
    '',
].join('\n');

export const messages =
    "messages:\n    - { id: not-open, exit: 3, says: 'Spwn is not open. Open it: {program} open' }\n";

const closed = [
    'description: with Spwn closed',
    'runs:',
    '    - command: reset --confirm reset',
    '      exit: 3',
    "      stdout: ''",
    '      stderr: |',
    '          Spwn is not open. Open it: spwn-next open',
    '',
].join('\n');

const portsClosed = [
    'description: with Spwn closed, ports say so',
    'runs:',
    '    - command: ports share 8080 --to public --confirm public',
    '      exit: 3',
    '      stderr: |',
    '          Spwn is not open. Open it: spwn-next open',
    '    - command: ports list',
    '      exit: 3',
    '      stderr: |',
    '          Spwn is not open. Open it: spwn-next open',
    '',
].join('\n');

const portsOpen = [
    'description: a port shared to the tailnet',
    'runs:',
    '    - command: ports list',
    '      exit: 0',
    '      stdout: |',
    '          8080 local',
    '',
].join('\n');

// value: a tree with a count of each kind: lists, a baseline, the list of the stories that pass, stories that
// answer only "Spwn is not open", one that tells, and a fixture that is never a debt.
export function tree(
    more: Readonly<Record<string, string>> = {},
): Readonly<Record<string, string>> {
    return {
        'apps/cli/messages.yaml': messages,
        'apps/cli/specs/stories/__fixtures__/spare/not-open.spec.yaml': closed.replace(
            'reset --confirm reset',
            'quit',
        ),
        'apps/cli/specs/stories/pending.txt': 'refusal reset needs-confirmation\n',
        'apps/cli/specs/stories/reset/not-open.spec.yaml': closed,
        'docs/reference/commands.md': page,
        'packages/extensions/machines/ports/extension.yaml': 'extension: ports\n',
        'packages/extensions/machines/ports/specs/stories/not-open.spec.yaml': portsClosed,
        'packages/extensions/machines/ports/specs/stories/open.spec.yaml': portsOpen,
        'packages/extensions/machines/ports/specs/stories/pending.txt':
            'option ports share --plan\n',
        'specs/architecture/baseline.txt':
            'I-04 a.tsx 2 T5-DESKTOP a reason\nI-04 b.tsx 4 T5-DESKTOP a reason\n',
        'specs/stories/passing.txt': 'apps/cli/specs/stories/bare/configuration.spec.yaml\n',
        'packages/test/systems/__fixtures__/pending.txt': 'a fixture is never a debt\n',
        'packages/test/systems/pending.txt': 'a\nb\n',
        ...more,
    };
}

// value: the tree with the named files taken out.
export function without(...paths: readonly string[]): Readonly<Record<string, string>> {
    return Object.fromEntries(Object.entries(tree()).filter(([path]) => !paths.includes(path)));
}

// value: the file of counts the tree stands at.
export const written = [
    'apps/cli/specs/stories/pending.txt ceiling 3',
    'packages/extensions/machines/ports/specs/stories/pending.txt ceiling 4',
    'specs/architecture/baseline.txt ceiling 6',
    'specs/stories/passing.txt floor 1',
    'packages/test/systems/pending.txt ceiling 2',
    '',
].join('\n');
