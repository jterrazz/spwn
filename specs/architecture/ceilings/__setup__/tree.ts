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

// value: a section of divergences whose one row excuses a Go test and a TypeScript test, and names the Go test twice.
export const divergenceRows = [
    '## The door',
    '',
    '| Verb | The oracle | Now | Asked by | Red |',
    '| --- | --- | --- | --- | --- |',
    '| `a` | x | y | `PLAN-TS-2026-12-01.md` section 10, amendment 39 | `b_test.go` › TestB<br>`b.test.ts` › b |',
    '| `c` | x | y | DECISIONS "the vision wins over the Go" | `b_test.go` › TestB |',
    '| `e` | x | y | a reader | `e.test.ts` › e |',
    '',
].join('\n');

// value: a tree with a count of each kind: lists, a baseline, the API number, the port's two lists, stories that
// answer only "Spwn is not open", one that tells, and a fixture that is never a debt.
export function tree(
    more: Readonly<Record<string, string>> = {},
): Readonly<Record<string, string>> {
    return {
        'app/cli/messages.yaml': messages,
        'app/cli/specs/stories/__fixtures__/spare/not-open.spec.yaml': closed.replace(
            'reset --confirm reset',
            'quit',
        ),
        'app/cli/specs/stories/pending.txt': 'refusal reset needs-confirmation\n',
        'app/cli/specs/stories/reset/not-open.spec.yaml': closed,
        'core/extension/api.txt': 'package extension\n\nconst API = 31\n',
        'core/plugin/api.txt': 'package plugin\n\nconst API = 7\n',
        'docs/reference/commands.md': page,
        'extensions/ports/specs/stories/not-open.spec.yaml': portsClosed,
        'extensions/ports/specs/stories/open.spec.yaml': portsOpen,
        'extensions/ports/specs/stories/pending.txt': 'option ports share --plan\n',
        'specs/architecture/baseline.txt':
            'I-04 a.tsx 2 T5-DESKTOP a reason\nI-04 b.tsx 4 T5-DESKTOP a reason\n',
        'specs/port/compared.txt': 'engine.status compared\nmachines.list owed\n',
        'specs/port/stories-passing.txt': 'app/cli/specs/stories/bare/configuration.spec.yaml\n',
        'specs/port/divergences.md': divergenceRows,
        'specs/port/untranslated.txt': 'a_test.go::TestA owed by T1-HOST: why\n',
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
    'api ceiling 31',
    'app/cli/specs/stories/pending.txt ceiling 3',
    'compared floor 1',
    'extensions/ports/specs/stories/pending.txt ceiling 4',
    'plugin-api ceiling 7',
    'specs/architecture/baseline.txt ceiling 6',
    'specs/port/stories-passing.txt floor 1',
    'specs/port/divergences.md:go-tests ceiling 1',
    'specs/port/divergences.md:lines ceiling 0',
    'specs/port/untranslated.txt:calls ceiling 0',
    'specs/port/untranslated.txt:dropped ceiling 0',
    'specs/port/untranslated.txt:tests ceiling 1',
    'packages/test/systems/pending.txt ceiling 2',
    '',
].join('\n');
