import { realKernel } from '@spwn/core/engine/system';
import { declared } from '@spwn/engine/declared';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));

// value: the calls the program declares, and a file of the repository by its path from the root.
type Tree = {
    readonly calls: ReadonlySet<string>;
    readonly read: (path: string) => string | undefined;
};

const page = 'docs/reference/commands.md';
const manual = 'packages/core/machine/machinefile/README.md';
const passing = 'specs/stories/passing.txt';
const elsewhere = 'apps/cli/specs/stories/elsewhere.txt';

function lines(tree: Tree, path: string): readonly string[] {
    return (tree.read(path) ?? '').split('\n').filter((line) => line !== '');
}

// value: each command of the reference, a noun typed alone included, by its first words, with the call it asks.
function commands(tree: Tree): ReadonlyMap<string, string> {
    const found = new Map<string, string>();
    for (const line of lines(tree, page)) {
        const [, command = '', call = ''] = line.split('|').map((cell) => cell.trim());
        const name = /^`(?<call>[a-z-]+\.[a-z-]+)`/u.exec(call)?.groups?.call;
        if (name !== undefined && tree.calls.has(name) && command.startsWith('`spwn ')) {
            for (const one of command.matchAll(/`spwn (?<words>[^`]+)`/gu)) {
                found.set(one.groups?.words ?? '', name);
            }
        }
    }
    return found;
}

// value: each command line the manual of the Machinefile shows, a line it is cut at read as one space.
function written(tree: Tree): readonly string[] {
    return [...(tree.read(manual) ?? '').matchAll(/`spwn (?<shown>[^`]+)`/gu)].map((one) =>
        (one.groups?.shown ?? '').replaceAll(/\s+/gu, ' '),
    );
}

// value: whether a line typed is the one shown: each word of it in its order, a `<word>` being any, and whatever else a
// person adds.
function types(line: string, shown: string): boolean {
    let left = shown.split(' ');
    for (const word of line.split(' ')) {
        const [next = ''] = left;
        if (word === next || next.startsWith('<')) {
            left = left.slice(1);
        }
    }
    return left.length === 0;
}

function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

// value: the command lines a story sees end well, a plan and a help aside, which do nothing.
function done(story: string): readonly string[] {
    const runs = field(Bun.YAML.parse(story), 'runs');
    return (Array.isArray(runs) ? runs : []).flatMap((run: unknown) => {
        const command = field(run, 'command');
        const typed = typeof command === 'string' ? command.split(/\s+/u) : [];
        return field(run, 'exit') === 0 && !typed.includes('--plan') && !typed.includes('--help')
            ? [typed.join(' ')]
            : [];
    });
}

function ranIn(tree: Tree): readonly string[] {
    return lines(tree, passing).flatMap((path) => done(tree.read(path) ?? ''));
}

// value: the commands a story of the passing list runs to a good end, by their words.
function provedHere(tree: Tree): readonly string[] {
    const ran = ranIn(tree);
    const every = [...commands(tree).keys()].toSorted((a, b) => b.length - a.length);
    const asked = new Set(
        ran.map((one) => every.find((words) => one === words || one.startsWith(`${words} `))),
    );
    return [...commands(tree).keys()].filter((words) => asked.has(words)).toSorted();
}

type Elsewhere = { readonly path: string; readonly why: string; readonly words: string };

function told(tree: Tree): readonly Elsewhere[] {
    return lines(tree, elsewhere).map((line) => {
        const [words = '', path = '', why = ''] = line.split('|').map((part) => part.trim());
        return { path, why, words };
    });
}

// value: the commands of the reference and the lines of the manual that no story runs and no line places elsewhere.
function owed(tree: Tree): readonly string[] {
    const placed = told(tree).map((one) => one.words);
    const settled = new Set([...provedHere(tree), ...placed]);
    const ran = ranIn(tree);
    return [
        ...[...commands(tree).keys()].filter((words) => !settled.has(words)),
        ...written(tree).filter(
            (shown) =>
                !ran.some((line) => types(line, shown)) &&
                !placed.some((words) => shown === words || shown.startsWith(`${words} `)),
        ),
    ].toSorted();
}

// invariant: a line stands only for a command no story runs, with a reason and a file that asks its call, by its whole name
// or its last word, so it leaves with the story that does it or with the proof it names.
function stale(tree: Tree): readonly string[] {
    const every = commands(tree);
    const shown = written(tree);
    const proved = new Set(provedHere(tree));
    return told(tree)
        .filter(({ path, why, words }) => {
            const call =
                every.get(words) ??
                (shown.some((one) => one.startsWith(words)) ? words.replace(' ', '.') : undefined);
            const asks = new RegExp(`\\b${call?.split('.')[1] ?? words}\\b`, 'u');
            return (
                call === undefined ||
                proved.has(words) ||
                why === '' ||
                !asks.test(tree.read(path) ?? '')
            );
        })
        .map(({ path, words }) => `${words} | ${path}`);
}

// value: a tree of two commands, one of which a story shows done, and the other refused.
function small(more: Readonly<Record<string, string>> = {}): Tree {
    const files: Readonly<Record<string, string>> = {
        'apps/cli/specs/stories/elsewhere.txt': '',
        'docs/reference/commands.md': [
            '| `spwn ports share` | `ports.share` | No | `<port>` | |',
            '| `spwn ports unshare` | `ports.unshare` | No | `<port>` | `--plan` |',
            '| `spwn ports list`, `spwn ports` | `ports.list` | No | | |',
        ].join('\n'),
        'spec.ts': 'asks ports.unshare',
        'specs/stories/passing.txt': 'share.spec.yaml\n',
        'share.spec.yaml': [
            'runs:',
            '    - { command: ports share 80, exit: 0 }',
            '    - { command: ports unshare 80 --plan, exit: 0 }',
            '    - { command: ports unshare 80, exit: 2 }',
            '    - { command: ports --on dev, exit: 0 }',
            '    - { command: ports list --all, exit: 0 }',
        ].join('\n'),
        'unlisted.spec.yaml': 'runs: [{ command: ports unshare 80, exit: 0 }]',
        ...more,
    };
    return {
        calls: new Set(['ports.list', 'ports.share', 'ports.unshare']),
        read: (path) => files[path],
    };
}

const line = 'ports unshare | spec.ts | the spec of its brick takes the port back';
const saying = (text: string) => small({ 'apps/cli/specs/stories/elsewhere.txt': text });

describe('proved', () => {
    test('each command of the reference and of the manual of the Machinefile is run by a story, or says where it is proved instead', () => {
        // Given - the calls the program declares, and the files of this repository
        const kernel = realKernel(() => {
            throw new Error('the proof ends no process');
        });
        const tree: Tree = {
            calls: new Set(declared(kernel).map((one) => one.meta().name)),
            read: (path) =>
                existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined,
        };

        // Then - no command is owed a proof, and no line of the other places is stale
        expect(provedHere(tree).length).toBeGreaterThan(90);
        expect(written(tree).length).toBeGreaterThan(15);
        expect([owed(tree), stale(tree)]).toStrictEqual([[], []]);
    });

    test('a plan, a refusal and a story that never runs do not prove a command', () => {
        // Given - a command only planned and refused, and done by a story no list runs
        const tree = small();

        // Then - it is owed, by its first words, and a noun typed alone is proved apart from its verb
        expect([provedHere(tree), owed(tree)]).toStrictEqual([
            ['ports', 'ports list', 'ports share'],
            ['ports unshare'],
        ]);
    });

    test('a line of the manual is run as it is shown, a word it leaves to the reader being any', () => {
        // Given - a manual that shows a line a story runs, one cut by the page, and one no story runs
        const shown =
            '`spwn ports share\n<port>`, `spwn ports list --all`, `spwn ports list --json`';
        const tree = small({
            'apps/cli/specs/stories/elsewhere.txt': line,
            [manual]: shown,
        });

        // Then - the last alone is owed
        expect(owed(tree)).toStrictEqual(['ports list --json']);
    });

    test('a line names a command no story runs, a file that asks its call and a reason', () => {
        // Given - a whole line, then one with each part wrong
        const wrong = [
            'ports share | spec.ts | a story does it',
            'ports close | spec.ts | it is no command',
            'ports unshare | gone.ts | its file is gone',
            'ports unshare | docs/other.md | its file says nothing of it',
            'ports unshare | spec.ts |',
        ];
        const other = { 'docs/other.md': 'nothing' };

        // Then - the first settles the command, and each other is stale
        expect([owed(saying(line)), stale(saying(line))]).toStrictEqual([[], []]);
        expect(
            wrong.map(
                (one) =>
                    stale(small({ ...other, 'apps/cli/specs/stories/elsewhere.txt': one })).length,
            ),
        ).toStrictEqual([1, 1, 1, 1, 1]);
    });
});
