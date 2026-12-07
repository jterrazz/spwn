import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { oracle } from '../../__setup__/oracle.ts';
import {
    addedOf,
    frozenStore,
    gitBlob,
    keptBlob,
    pluginsOf,
    storeOut,
    unfrozen,
} from '../../__setup__/store.ts';
import { frozenAt } from '../../__setup__/sum.ts';

const root = resolve(import.meta.dir, '../../..');
const made: string[] = [];

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

// value: a clone of this tree at its commit, in a folder of its own, sharing its objects.
function cloned(): string {
    const clone = mkdtempSync(join(tmpdir(), 'oracle-store-'));
    made.push(clone);
    const head = Bun.spawnSync(['git', 'rev-parse', 'HEAD'], { cwd: root })
        .stdout.toString()
        .trim();
    Bun.spawnSync(['git', 'clone', '-q', '--shared', '--no-checkout', root, clone]);
    Bun.spawnSync(['git', 'checkout', '-q', head], { cwd: clone });
    return clone;
}

// value: `make oracle-shared` of this tree's Makefile, run in a clone as its root.
function shared(clone: string, ...words: readonly string[]): { code: number; err: string } {
    const run = Bun.spawnSync(
        [
            'make',
            '-s',
            '--no-print-directory',
            '-f',
            join(root, 'Makefile'),
            '-C',
            clone,
            'oracle-shared',
            ...words,
        ],
        { cwd: clone },
    );
    return { code: run.exitCode, err: run.stderr.toString() };
}

const list = '{"call":"library.list","input":{}}';
const listed =
    '{"answer":{"sources":[{"source":"yours","kinds":[]},{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"@spwn/macos","summary":"macOS."}]},{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git \\u003cscm\\u003e."},{"name":"@spwn/late","summary":"Added after."}]},{"kind":"pack","files":[{"name":"@spwn/late","summary":"A pack."}]}]}]}}\n';

describe('store', () => {
    test('a plugin added to the store after the freeze leaves both engines answers of library.list and library.show', () => {
        // Given - a list that names a plugin added after the freeze beside one the oracle was frozen with, a show of the added plugin by both of its names, a show of a frozen one, and a call of another brick
        const added = new Set(['late']);
        const shown = (name: string): string =>
            storeOut(
                `{"call":"library.show","input":{"name":"${name}"}}`,
                '{"answer":{"name":"x"}}\n',
                added,
            );

        // Then - the added plugin leaves the plugins of the list alone, the rest written as Go writes it; both shows of it read as one answer whoever tells it; every other answer is as told
        expect([
            storeOut(list, listed, added),
            shown('@spwn/late'),
            shown('late'),
            shown('@spwn/git'),
            storeOut(list, listed, new Set()),
            storeOut('{"call":"machines.list","input":{}}', listed, added),
            storeOut(list, 'not a line of JSON\n', added),
        ]).toStrictEqual([
            '{"answer":{"sources":[{"source":"yours","kinds":[]},{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"@spwn/macos","summary":"macOS."}]},{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git \\u003cscm\\u003e."}]},{"kind":"pack","files":[{"name":"@spwn/late","summary":"A pack."}]}]}]}}\n',
            '{"answer":"a plugin of the store added after the oracle was frozen"}\n',
            '{"answer":"a plugin of the store added after the oracle was frozen"}\n',
            '{"answer":{"name":"x"}}\n',
            listed,
            listed,
            'not a line of JSON\n',
        ]);
    });

    test('the plugins added after the freeze are those of the root store that the frozen commit store does not hold', () => {
        // Given - the frozen store and the root store, each a listing of paths
        const frozen = [
            'store/plugins/README.md',
            'store/plugins/git.yaml',
            'store/plugins/git-identity.yaml',
            'store/plugins/git-identity/effect.go',
        ];
        const now = [
            'store/plugins/git.yaml',
            'store/plugins/git-identity.yaml',
            'store/plugins/git-identity/effect.ts',
            'store/plugins/rtk.yaml',
            'store/plugins/rtk/README.md',
        ];

        // Then - a plugin is a manifest at the top of the store, and the added ones are the root's alone
        expect([[...pluginsOf(frozen)], [...addedOf(now, frozen)]]).toStrictEqual([
            ['git', 'git-identity'],
            ['rtk'],
        ]);
    });

    test('the oracle store is read from git at the frozen commit, and every file of it is kept at its frozen bytes', () => {
        // Given - the store at the frozen commit, and the bytes the oracle embeds of each of its files
        const frozen = frozenStore(root);
        const kept = keptBlob(root);

        // Then - the frozen store holds its plugins, and none of its files is changed or lost, at the root or under the oracle
        expect([...pluginsOf(frozen.map((one) => one.path))]).toContain('homebrew');
        expect(unfrozen(frozen, kept)).toStrictEqual([]);
    });

    test('make oracle-shared copies the frozen store alone into the oracle, a plugin added after the freeze left out', () => {
        // Given - a clone of this tree at its commit, whose store holds a plugin added after the freeze, with a folder of its own
        const clone = cloned();
        mkdirSync(join(clone, 'store/plugins/late'), { recursive: true });
        writeFileSync(join(clone, 'store/plugins/late.yaml'), 'summary: Added after the freeze.\n');
        writeFileSync(join(clone, 'store/plugins/late/README.md'), '# late\n');

        // When - the oracle's data is copied, by this tree's Makefile run in the clone
        const run = shared(clone);
        const copied = Bun.spawnSync(['find', `${oracle}/store/plugins`, '-type', 'f'], {
            cwd: clone,
        })
            .stdout.toString()
            .split('\n')
            .filter((one) => one !== '')
            .map((one) => one.slice(oracle.length + 1))
            .toSorted();
        const frozen = frozenStore(clone);

        // Then - the oracle holds every file of the frozen store at its frozen bytes, and nothing else
        expect(run.code === 0 ? '' : run.err).toBe('');
        expect(copied).toStrictEqual(frozen.map((one) => one.path).toSorted());
        expect(
            frozen.filter(
                (one) => gitBlob(readFileSync(join(clone, oracle, one.path))) !== one.blob,
            ),
        ).toStrictEqual([]);
    }, 120_000);

    test('make oracle-shared copies the images of the frozen store alone into the oracle, at their frozen bytes, an image added after the freeze left out', () => {
        // Given - a clone of this tree at its commit, whose store holds an image added after the freeze beside its own
        const clone = cloned();
        writeFileSync(
            join(clone, 'store/images/late.yaml'),
            'kind: image\nsummary: Added after.\n',
        );

        // When - the oracle's data is copied, by this tree's Makefile run in the clone
        const run = shared(clone);
        const copied = readdirSync(join(clone, oracle, 'store/images')).toSorted();
        const images = Bun.spawnSync(['git', 'ls-tree', '-r', frozenAt, '--', 'store/images/'], {
            cwd: clone,
        })
            .stdout.toString()
            .split('\n')
            .filter((one) => one !== '')
            .map((one) => {
                const [head = '', path = ''] = one.split('\t');
                return { blob: head.split(' ')[2] ?? '', path };
            });

        // Then - the oracle holds the images of the frozen store alone, each at its frozen bytes, macos among them
        expect(run.code === 0 ? '' : run.err).toBe('');
        expect(copied).toStrictEqual(
            images.map((one) => one.path.slice('store/images/'.length)).toSorted(),
        );
        expect(copied).toContain('macos.yaml');
        expect(
            images.filter(
                (one) => gitBlob(readFileSync(join(clone, oracle, one.path))) !== one.blob,
            ),
        ).toStrictEqual([]);
    }, 120_000);

    test('a frozen commit git cannot read is refused by make oracle-shared before it touches the oracle', () => {
        // Given - a clone of this tree at its commit
        const clone = cloned();

        // When - the oracle's data is copied with a frozen commit the clone does not hold
        const run = shared(clone, 'FROZEN_AT=0000000000');
        const changed = Bun.spawnSync(['git', 'status', '--porcelain'], {
            cwd: clone,
        }).stdout.toString();

        // Then - make refuses it in one sentence, and the oracle's files of git are as they were
        expect(run.code).toBe(2);
        expect(run.err).toContain(
            'refused: the store at the frozen commit 0000000000 was not read',
        );
        expect(changed).toBe('');
    }, 120_000);

    test('a file of the frozen store changed at the root and not kept at its frozen bytes under the oracle is refused, and a lost one too', () => {
        // Given - a frozen store of three files: one kept, one changed, one lost
        const bytes = new TextEncoder().encode('summary: Git.\n');
        const frozen = [
            { blob: gitBlob(bytes), path: 'store/plugins/git.yaml' },
            { blob: gitBlob(bytes), path: 'store/plugins/homebrew.yaml' },
            { blob: gitBlob(bytes), path: 'store/plugins/gone.yaml' },
        ];
        const now: Readonly<Record<string, string>> = {
            'store/plugins/git.yaml': gitBlob(bytes),
            'store/plugins/homebrew.yaml': gitBlob(new TextEncoder().encode('summary: Brew.\n')),
        };

        // Then - the changed file and the lost one are named, each with what keeps the oracle frozen
        expect(unfrozen(frozen, (path) => now[path])).toStrictEqual([
            'store/plugins/homebrew.yaml is not the oracle store at its frozen commit: keep its frozen bytes at __legacy__/go/store/plugins/homebrew.yaml',
            'store/plugins/gone.yaml is not the oracle store at its frozen commit: keep its frozen bytes at __legacy__/go/store/plugins/gone.yaml',
        ]);
        expect(gitBlob(bytes)).toMatch(/^[0-9a-f]{40}$/u);
    });
});
