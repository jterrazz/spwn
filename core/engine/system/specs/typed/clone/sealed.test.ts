import { clone, errForeign, errForged } from '../../../composition.ts';
import type { Standing } from '../../../composition.ts';
import { context } from '../../__setup__/plan.ts';
import { thrown } from '../../__setup__/runner.adapter.ts';
import { found } from '../__setup__/repository.ts';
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
} from './__setup__/objects.ts';

const encoder = new TextEncoder();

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
                await thrown(async () => await typed.entries(context, '/work/fleet', head)),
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

    test('a tree whose entry is of no mode git writes, or a commit that names no tree, is refused', async () => {
        // Given - a commit whose tree holds an entry of mode 100666, and a commit that names no tree, each sound
        const [odd, oddBytes] = stored('tree', treeBytes([['100666', 'git.yaml', blob]]));
        const [bare, bareBytes] = stored('commit', encoder.encode(`parent ${head}\n\nnone\n`));
        const [oddHead, oddHeadBytes] = stored('commit', encoder.encode(`tree ${odd}\n\nodd\n`));
        const held = new Map([
            ...objects,
            [odd, oddBytes],
            [bare, bareBytes],
            [oddHead, oddHeadBytes],
        ]);
        const typed = clone(answering(held), found, '/home', judging());

        // When - each commit's tree is read
        const told = [
            await thrown(async () => await typed.entries(context, '/work/fleet', oddHead)),
            await thrown(async () => await typed.entries(context, '/work/fleet', bare)),
        ];

        // Then - each is refused
        expect(told.map((error) => error instanceof Error)).toStrictEqual([true, true]);
    });

    test('a commit or an object named by no whole hash of 40 or 64 digits is refused before git runs', async () => {
        // Given - names a digit short, between the two lengths, and a word
        const runner = answering();
        const typed = clone(runner, found, '/home', judging());

        // When - each is read as a commit and as an object
        const told = [];
        for (const name of [head.slice(1), `${head}${'0'.repeat(10)}`, 'HEAD']) {
            told.push(
                await thrown(async () => await typed.entries(context, '/work/fleet', name)),
                await thrown(async () => await typed.blob(context, '/work/fleet', name)),
            );
        }

        // Then - each is refused, and git never ran
        expect(told.map((error) => error instanceof Error)).toStrictEqual(told.map(() => true));
        expect(runner.asked()).toStrictEqual([]);
    });

    // invariant: a clone reads its own store alone: one holding `objects/info/alternates` or `commondir` borrows
    // another's, and one whose `objects`, `HEAD` or `config` is a link, another user's or written by others lets them
    // choose what is read or where its origin is; each is refused as another's, and git never runs.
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
        ];
        const runner = answering();

        // When - the head of the sound clone, then of each other, is read
        const sound = await clone(runner, found, '/home', judging()).head(context, '/work/fleet');
        const told = [];
        for (const standing of cases) {
            const typed = clone(runner, found, '/home', judging(standing));
            told.push(await thrown(async () => await typed.head(context, '/work/fleet')));
        }

        // Then - the sound one is read once, and each other is refused as another's before git runs
        expect(sound).toBe(head);
        expect(told).toStrictEqual(cases.map(() => errForeign));
        expect(runner.asked()).toHaveLength(1);
    });
});
