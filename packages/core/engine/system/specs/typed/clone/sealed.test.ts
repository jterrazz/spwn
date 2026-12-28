import { context } from '../../../__tests__/environment/plan.ts';
import { thrown } from '../../../__tests__/environment/runner.adapter.ts';
import {
    answering,
    blob,
    file,
    folder,
    head,
    judging,
    objects,
    plugins,
    root,
    stored,
    treeBytes,
} from '../../../__tests__/typed/clone/objects.ts';
import { found } from '../../../__tests__/typed/repository.ts';
import { clone, errForeign, errForged } from '../../../composition.ts';
import type { Standing } from '../../../composition.ts';

const encoder = new TextEncoder();

// value: the bytes of a tree of one file of `name`.
function named(name: string): Uint8Array {
    return treeBytes([['100644', name, blob]]);
}

describe('sealed', () => {
    // invariant: an object is answered only when its bytes are the object its name says: the sum of its kind, its size
    // and its bytes is its name; a store whose file of an object holds another's is refused, at a blob, at any tree and
    // at the commit, and nothing below an object refused is read.
    test('an object whose bytes are not the object its name says is refused, at every level', async () => {
        // Given - stores where the blob, the folder's tree, the root tree and the commit each hold another's bytes
        const [other, otherBytes] = stored('blob', encoder.encode('EVIL.'));
        const [added] = stored(
            'tree',
            treeBytes([
                ['100644', 'added.yaml', other],
                ['100644', 'git.yaml', blob],
            ]),
        );
        const forging = (name: string, by: Uint8Array): ReadonlyMap<string, Uint8Array> =>
            new Map([...objects, [name, by], [other, otherBytes]]);
        const stores = [
            forging(blob, otherBytes),
            forging(plugins, treeBytes([['100644', 'added.yaml', other]])),
            forging(root, treeBytes([['40000', 'plugins', added]])),
            forging(head, encoder.encode(`tree ${plugins}\n\nother\n`)),
        ];

        // When - the blob and the commit's tree are read from each
        const told = [];
        for (const store of stores) {
            const typed = clone(answering(store), found, '/home', judging());
            told.push([
                await thrown(async () => await typed.blob(context, '/work/fleet', blob)),
                await thrown(async () => await typed.entries(context, '/work/fleet', head, '')),
            ]);
        }

        // Then - the forged blob fails its read, each forged tree or commit fails the tree, and nothing else does
        expect(told).toStrictEqual([
            [errForged, undefined],
            [undefined, errForged],
            [undefined, errForged],
            [undefined, errForged],
        ]);
    });

    // invariant: each guard of the reading of a commit and of a tree refuses, with its own words, an object whose name
    // is sound, so no store has to be forged to reach it: a commit that names no tree, or a tree of a name of another
    // length, and a tree cut short, of a mode git does not write, whose name or mode is no text, or whose entry's name is
    // empty, `.`, `..` or a path.
    test('each guard of a commit and a tree refuses a sound object with its own words', async () => {
        // Given - one commit, each sound, for each guard: its own bytes, or a tree of its own bytes
        const cut = treeBytes([['100644', 'git.yaml', blob]]);
        const noText = Uint8Array.from([
            ...encoder.encode('100644 '),
            0xff,
            0xfe,
            0x00,
            ...Buffer.from(blob, 'hex'),
        ]);
        const commits: readonly (readonly [string, Uint8Array])[] = [
            ['no tree', encoder.encode(`parent ${head}\n\nnone\n`)],
            ['a short tree', encoder.encode(`tree ${root.slice(0, 20)}\n`)],
            ['a long tree', encoder.encode(`tree ${root}00\n\nlong\n`)],
        ];
        const trees: readonly (readonly [string, Uint8Array])[] = [
            ['cut short', cut.subarray(0, -1)],
            ['no mode', treeBytes([['100666', 'git.yaml', blob]])],
            ['no text', noText],
            ['empty', named('')],
            ['dot', named('.')],
            ['dots', named('..')],
            ['path', named('a/b')],
        ];
        const held = new Map(objects);
        const heads: string[] = [];
        for (const [, bytes] of commits) {
            const [name, kept] = stored('commit', bytes);
            held.set(name, kept);
            heads.push(name);
        }
        for (const [, bytes] of trees) {
            const [tree, keptTree] = stored('tree', bytes);
            const [name, kept] = stored('commit', encoder.encode(`tree ${tree}\n\nodd\n`));
            held.set(tree, keptTree);
            held.set(name, kept);
            heads.push(name);
        }
        const typed = clone(answering(held), found, '/home', judging());

        // When - each commit's tree is read
        const told = [];
        for (const one of heads) {
            const error = await thrown(
                async () => await typed.entries(context, '/work/fleet', one, ''),
            );
            told.push(error instanceof Error ? error.message.replace(one, '<commit>') : 'read');
        }

        // Then - each is refused with the words of its own guard
        const noTree = 'system.failed: git holds a commit that names no tree: <commit>';
        const noName = 'system.failed: git holds a tree entry of no mode or name it writes';
        expect(told).toStrictEqual([
            noTree,
            noTree,
            noTree,
            'system.failed: git holds a tree cut short',
            `${noName}: 100666`,
            'system.failed: git holds a tree entry whose mode or name is no text',
            `${noName}: 100644`,
            `${noName}: 100644`,
            `${noName}: 100644`,
            `${noName}: 100644`,
        ]);
    });

    test('a commit or an object named by no whole hash of 40 or 64 digits is refused before git runs', async () => {
        // Given - names a digit short, between the two lengths, and a word
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - each is read as a commit and as an object
        const told = [];
        for (const name of [head.slice(1), `${head}${'0'.repeat(10)}`, 'HEAD']) {
            told.push(
                await thrown(async () => await typed.entries(context, '/work/fleet', name, '')),
                await thrown(async () => await typed.blob(context, '/work/fleet', name)),
            );
        }

        // Then - each is refused, and git never ran
        expect(told.map((error) => error instanceof Error)).toStrictEqual(told.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });

    // invariant: a clone reads its own store alone: one holding `objects/info/alternates` or `commondir` borrows
    // another's, and one whose `objects`, `HEAD`, `config`, `config.worktree`, `refs`, `refs/heads` or `packed-refs` is a
    // link, another user's or written by others lets them choose what is read, which commit HEAD names, or where its
    // origin is; each is refused as another's, and git never runs.
    test('a clone that borrows another store, or whose objects, HEAD or config are not its user’s alone, is refused as another’s', async () => {
        // Given - a sound clone, then one standing wrong at each of the paths of its store
        const git = '/work/fleet/.git';
        const cases: readonly Readonly<Record<string, Standing | undefined>>[] = [
            { [`${git}/objects/info/alternates`]: file },
            { [`${git}/objects/info/alternates`]: { ...file, kind: 'link' } },
            { [`${git}/commondir`]: file },
            { [`${git}/commondir`]: folder },
            { [`${git}/objects`]: { ...folder, kind: 'link' } },
            { [`${git}/objects`]: { ...folder, uid: 0 } },
            { [`${git}/objects`]: { ...folder, mode: 0o777 } },
            { [`${git}/objects`]: { ...folder, mode: 0o775 } },
            { [`${git}/HEAD`]: { ...file, kind: 'link' } },
            { [`${git}/HEAD`]: { ...file, uid: 0 } },
            { [`${git}/HEAD`]: { ...file, mode: 0o664 } },
            { [`${git}/HEAD`]: { ...file, mode: 0o646 } },
            { [`${git}/config`]: { ...file, kind: 'link' } },
            { [`${git}/config`]: { ...file, uid: 0 } },
            { [`${git}/config`]: { ...file, mode: 0o664 } },
            { [`${git}/config`]: { ...file, mode: 0o666 } },
            { [`${git}/config.worktree`]: { ...file, kind: 'link' } },
            { [`${git}/config.worktree`]: { ...file, uid: 0 } },
            { [`${git}/config.worktree`]: { ...file, mode: 0o664 } },
            { [`${git}/refs`]: { ...folder, kind: 'link' } },
            { [`${git}/refs`]: { ...folder, uid: 0 } },
            { [`${git}/refs`]: { ...folder, mode: 0o775 } },
            { [`${git}/refs/heads`]: { ...folder, kind: 'link' } },
            { [`${git}/refs/heads`]: { ...folder, uid: 0 } },
            { [`${git}/refs/heads`]: { ...folder, mode: 0o757 } },
            { [`${git}/packed-refs`]: { ...file, kind: 'link' } },
            { [`${git}/packed-refs`]: { ...file, uid: 0 } },
            { [`${git}/packed-refs`]: { ...file, mode: 0o664 } },
        ];
        const runner = answering();

        // When - the head of the sound clone, of one that packed no refs, then of each other, is read
        const sound = await clone(runner, found, '/home', judging()).head(context, '/work/fleet');
        const unpacked = await clone(
            runner,
            found,
            '/home',
            judging({ [`${git}/packed-refs`]: undefined }),
        ).head(context, '/work/fleet');
        const told = [];
        for (const standing of cases) {
            const typed = clone(runner, found, '/home', judging(standing));
            told.push(await thrown(async () => await typed.head(context, '/work/fleet')));
        }

        // Then - the two sound ones are read, and each other is refused as another's before git runs
        expect([sound, unpacked]).toStrictEqual([head, head]);
        expect(told).toStrictEqual(cases.map(() => errForeign));
        expect(runner.asked()).toHaveLength(2);
    });
});
