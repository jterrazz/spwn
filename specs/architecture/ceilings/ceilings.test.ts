import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { ceilingsFile, countsOf, held, loosened, measure } from '../__setup__/ceilings.ts';
import { filesOf, filesOnDisk } from '../__setup__/files.ts';

const root = resolve(import.meta.dir, '../../..');

// value: the file of counts as the base branch keeps it, or nothing while the base has none yet; a base branch the
// clone lacks is a failure of the proof, never a skip.
function onBase(path: string): string | undefined {
    const base = Bun.spawnSync(['git', 'rev-parse', '--verify', '--quiet', 'origin/rework/skeleton^{commit}'], {
        cwd: root,
    });
    if (base.exitCode !== 0) {
        throw new Error('origin/rework/skeleton is not in this clone: fetch it before the proof runs');
    }
    const shown = Bun.spawnSync(['git', 'show', `origin/rework/skeleton:${path}`], { cwd: root });
    return shown.exitCode === 0 ? shown.stdout.toString() : undefined;
}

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

const messages = "messages:\n    - { id: not-open, exit: 3, says: 'Spwn is not open. Open it: {program} open' }\n";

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

function tree(more: Readonly<Record<string, string>> = {}): Readonly<Record<string, string>> {
    return {
        'app/cli/messages.yaml': messages,
        'app/cli/specs/stories/pending.txt': 'refusal reset needs-confirmation\n',
        'app/cli/specs/stories/reset/not-open.spec.yaml': closed,
        'app/cli/specs/stories/__fixtures__/spare/not-open.spec.yaml': closed.replace('reset --confirm reset', 'quit'),
        'core/extension/api.txt': 'package extension\n\nconst API = 31\n',
        'docs/reference/commands.md': page,
        'extensions/ports/specs/stories/not-open.spec.yaml': portsClosed,
        'extensions/ports/specs/stories/open.spec.yaml': portsOpen,
        'extensions/ports/specs/stories/pending.txt': 'option ports share --plan\n',
        'specs/architecture/baseline.txt': 'I-04 a.tsx 2 T5-DESKTOP a reason\nI-04 b.tsx 4 T5-DESKTOP a reason\n',
        'specs/port/compared.txt': 'engine.status compared\nmachines.list owed\n',
        'specs/port/untranslated.txt': 'a_test.go::TestA owed by T1-HOST: why\n',
        'specs/systems/__fixtures__/pending.txt': 'a fixture is never a debt\n',
        'specs/systems/pending.txt': 'a\nb\n',
        ...more,
    };
}

const written = [
    'api ceiling 31',
    'app/cli/specs/stories/pending.txt ceiling 3',
    'compared floor 1',
    'extensions/ports/specs/stories/pending.txt ceiling 4',
    'specs/architecture/baseline.txt ceiling 6',
    'specs/port/untranslated.txt ceiling 1',
    'specs/systems/pending.txt ceiling 2',
    '',
].join('\n');

describe('ceilings', () => {
    test('every count of the tree stands at its line of ceilings.txt', () => {
        // Given - the counts written, and the counts of this tree
        const kept = countsOf(readFileSync(join(root, ceilingsFile), 'utf8'));

        // Then - the file is read whole, and no count stands off its line
        expect(kept.refused).toStrictEqual([]);
        expect(held(kept.counts, measure(filesOnDisk(root)))).toStrictEqual([]);
    });

    test('no count of ceilings.txt moves the wrong way from the base branch', () => {
        // Given - the counts the base branch keeps, and those of this tree
        const base = onBase(ceilingsFile);
        const now = countsOf(readFileSync(join(root, ceilingsFile), 'utf8')).counts;
        const counted = new Set(measure(filesOnDisk(root)).map((one) => one.name));

        // Then - no ceiling rose, no floor fell, none turned or left while it counts
        expect(base === undefined ? [] : loosened(countsOf(base).counts, now, counted)).toStrictEqual([]);
    });

    test('a tree at its counts stands, a fixture and a told line counting nothing', () => {
        // Given - a tree of every kind of count, and its file written at them
        const measured = measure(filesOf(tree()));

        // Then - each count is where it is written, and the lines a not-open run alone stands for are named
        expect(held(countsOf(written).counts, measured)).toStrictEqual([]);
        expect(measured.flatMap((one) => one.beyond ?? [])).toStrictEqual([
            'command reset',
            'option reset --confirm',
            'command ports share',
            'option ports share --confirm',
            'option ports share --to',
        ]);
    });

    test('a pending line added with no ceiling change, a ceiling raised and a floor lowered are each red', () => {
        // Given - the reader's attack: a line added to a list, then the file loosened by one each way
        const grown = measure(
            filesOf(tree({ 'specs/systems/pending.txt': 'a\nb\nc\n', 'specs/port/compared.txt': 'engine.status owed\n' })),
        );
        const raised = written.replace('specs/systems/pending.txt ceiling 2', 'specs/systems/pending.txt ceiling 3');
        const lowered = written.replace('compared floor 1', 'compared floor 0');

        // Then - the debt above its ceiling and the gain below its floor fail, and so does each loosened line
        expect(held(countsOf(written).counts, grown)).toStrictEqual([
            'compared counts 0, below its floor of 1',
            'specs/systems/pending.txt counts 3, above its ceiling of 2',
        ]);
        expect(held(countsOf(raised).counts, measure(filesOf(tree())))).toStrictEqual([
            'specs/systems/pending.txt counts 2: lower its ceiling of 3 to it',
        ]);
        expect(held(countsOf(lowered).counts, measure(filesOf(tree())))).toStrictEqual([
            'compared counts 1: raise its floor of 0 to it',
        ]);
    });

    test('a list with no line, a line that counts nothing and a count written the wrong way are red', () => {
        // Given - an extension's own ledger with no ceiling, a stale line, and a ceiling written as a floor
        const measured = measure(
            filesOf(tree({ 'extensions/ports/specs/programs/unattested.txt': 'tailscale serve\n' })),
        );
        const kept = countsOf(
            `${written.replace('api ceiling 31', 'api floor 31')}specs/gone/pending.txt ceiling 4\n`,
        ).counts;

        // Then - each is named
        expect(held(kept, measured)).toStrictEqual([
            'api is a ceiling, and ceilings.txt writes it as a floor',
            'extensions/ports/specs/programs/unattested.txt counts 1 and has no line in ceilings.txt',
            'specs/gone/pending.txt is a line of ceilings.txt that counts nothing',
        ]);
    });

    test('a count moved against the base branch is red, and one gone with what it counted is not', () => {
        // Given - the reader's attack against a base: a ceiling raised, a floor lowered, a direction turned, and a
        // line dropped while its list still counts; then a line dropped with its list, and a right move each way
        const base = countsOf(written).counts;
        const now = countsOf(
            [
                'api floor 31',
                'app/cli/specs/stories/pending.txt ceiling 2',
                'compared floor 0',
                'specs/architecture/baseline.txt ceiling 7',
                'specs/port/untranslated.txt ceiling 0',
                'specs/systems/pending.txt ceiling 2',
                '',
            ].join('\n'),
        ).counts;
        const counted = new Set(['api', 'compared', 'extensions/ports/specs/stories/pending.txt']);

        // Then - the four wrong moves are named, the right ones are not
        expect(loosened(base, now, counted)).toStrictEqual([
            'api turned from a ceiling into a floor',
            'the floor of compared fell from 1 to 0',
            'the ceiling of extensions/ports/specs/stories/pending.txt left ceilings.txt, and it still counts',
            'the ceiling of specs/architecture/baseline.txt rose from 6 to 7',
        ]);
    });

    test('a line of ceilings.txt that is no count, or a name written twice, is refused', () => {
        // Given - a line with no direction, one with a count that is no number, and a name twice
        const read = countsOf('api 31\napi ceiling many\nspecs/systems/pending.txt ceiling 2\nspecs/systems/pending.txt ceiling 2\n');

        // Then - each is refused with its line
        expect(read.refused).toStrictEqual([
            'ceilings.txt:1: `api 31` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:2: `api ceiling many` is no `<name> <ceiling|floor> <count>`',
            'ceilings.txt:4: specs/systems/pending.txt is written twice',
        ]);
    });
});
