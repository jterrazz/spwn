import { realKernel } from '@spwn/core/engine/system';
import { declared } from '@spwn/engine/declared';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

const root = fileURLToPath(new URL('../../../../../', import.meta.url));

// value: the calls the program declares that change something, and a file of the repository by its path from the root.
type Tree = {
    readonly acts: ReadonlySet<string>;
    readonly read: (path: string) => string | undefined;
};

const page = 'docs/reference/commands.md';
const passing = 'specs/port/stories-passing.txt';
const elsewhere = 'app/cli/specs/stories/elsewhere.txt';

function lines(tree: Tree, path: string): readonly string[] {
    return (tree.read(path) ?? '').split('\n').filter((line) => line !== '');
}

// value: each command of the reference, by its first words, with the call it asks.
function commands(tree: Tree): ReadonlyMap<string, string> {
    const found = new Map<string, string>();
    for (const line of lines(tree, page)) {
        const [, command = '', call = ''] = line.split('|').map((cell) => cell.trim());
        const words = /^`spwn (?<words>[^`]+)`/u.exec(command)?.groups?.words;
        const name = /^`(?<call>[a-z-]+\.[a-z-]+)`/u.exec(call)?.groups?.call;
        if (words !== undefined && name !== undefined) {
            found.set(words, name);
        }
    }
    return found;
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

function actsOf(tree: Tree): ReadonlyMap<string, string> {
    return new Map([...commands(tree)].filter(([, call]) => tree.acts.has(call)));
}

// value: the acts a story of the passing list does, by their words.
function provedHere(tree: Tree): readonly string[] {
    const ran = lines(tree, passing).flatMap((path) => done(tree.read(path) ?? ''));
    const every = [...commands(tree).keys()].toSorted((a, b) => b.length - a.length);
    const asked = new Set(
        ran.map((one) => every.find((words) => one === words || one.startsWith(`${words} `))),
    );
    return [...actsOf(tree).keys()].filter((words) => asked.has(words)).toSorted();
}

type Elsewhere = { readonly path: string; readonly why: string; readonly words: string };

function told(tree: Tree): readonly Elsewhere[] {
    return lines(tree, elsewhere).map((line) => {
        const [words = '', path = '', why = ''] = line.split('|').map((part) => part.trim());
        return { path, why, words };
    });
}

// value: the acts of the reference that no story does and no line places elsewhere.
function owed(tree: Tree): readonly string[] {
    const settled = new Set([...provedHere(tree), ...told(tree).map((one) => one.words)]);
    return [...actsOf(tree).keys()].filter((words) => !settled.has(words)).toSorted();
}

// invariant: a line stands only for an act no story does, with a reason and a file that asks its call, by its whole name
// or its last word, so it leaves with the story that does it or with the proof it names.
function stale(tree: Tree): readonly string[] {
    const acts = actsOf(tree);
    const proved = new Set(provedHere(tree));
    return told(tree)
        .filter(({ path, why, words }) => {
            const call = acts.get(words);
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

// value: a tree of two acts, one of which a story shows done, and the other refused.
function small(more: Readonly<Record<string, string>> = {}): Tree {
    const files: Readonly<Record<string, string>> = {
        'app/cli/specs/stories/elsewhere.txt': '',
        'docs/reference/commands.md': [
            '| `spwn ports share` | `ports.share` | No | `<port>` | |',
            '| `spwn ports unshare`, `spwn ports back` | `ports.unshare` | No | `<port>` | `--plan` |',
            '| `spwn ports list` | `ports.list` | No | | |',
        ].join('\n'),
        'spec.ts': 'asks ports.unshare',
        'specs/port/stories-passing.txt': 'share.spec.yaml\n',
        'share.spec.yaml': [
            'runs:',
            '    - { command: ports share 80, exit: 0 }',
            '    - { command: ports unshare 80 --plan, exit: 0 }',
            '    - { command: ports unshare 80, exit: 2 }',
        ].join('\n'),
        'unlisted.spec.yaml': 'runs: [{ command: ports unshare 80, exit: 0 }]',
        ...more,
    };
    return { acts: new Set(['ports.share', 'ports.unshare']), read: (path) => files[path] };
}

const line = 'ports unshare | spec.ts | the spec of its brick takes the port back';
const saying = (text: string) => small({ 'app/cli/specs/stories/elsewhere.txt': text });

describe('proved', () => {
    test('each act the reference lists is done by a story that runs, or says where it is proved instead', () => {
        // Given - the calls the program declares, and the files of this repository
        const kernel = realKernel(() => {
            throw new Error('the proof ends no process');
        });
        const metas = declared(kernel).map((one) => one.meta());
        const acts = metas.filter((one) => one.acts || one.plans || one.confirms);
        const tree: Tree = {
            acts: new Set(acts.map((one) => one.name)),
            read: (path) =>
                existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : undefined,
        };

        // Then - no act is owed a proof, and no line of the other places is stale
        expect(provedHere(tree).length).toBeGreaterThan(15);
        expect([owed(tree), stale(tree)]).toStrictEqual([[], []]);
    });

    test('a plan, a refusal and a story that never runs do not prove an act', () => {
        // Given - an act only planned and refused, and done by a story no list runs
        const tree = small();

        // Then - it is owed, by its first words
        expect([provedHere(tree), owed(tree)]).toStrictEqual([['ports share'], ['ports unshare']]);
    });

    test('a line names an act no story does, a file that asks its call and a reason', () => {
        // Given - a whole line, then one with each part wrong
        const wrong = [
            'ports share | spec.ts | a story does it',
            'ports list | spec.ts | it is no act',
            'ports unshare | gone.ts | its file is gone',
            'ports unshare | docs/other.md | its file says nothing of it',
            'ports unshare | spec.ts |',
        ];
        const other = { 'docs/other.md': 'nothing' };

        // Then - the first settles the act, and each other is stale
        expect([owed(saying(line)), stale(saying(line))]).toStrictEqual([[], []]);
        expect(
            wrong.map(
                (one) =>
                    stale(small({ ...other, 'app/cli/specs/stories/elsewhere.txt': one })).length,
            ),
        ).toStrictEqual([1, 1, 1, 1, 1]);
    });
});
