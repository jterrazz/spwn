import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Files } from '../../../contract/files.ts';
import { code, context, Disk, fresh } from '../__setup__/disk.ts';
import { kernels, settled } from '../__setup__/kernels.ts';
import type { Ground } from '../__setup__/disk.ts';

const hazards = 'testTheDoorErasesAndMovesAFolderAsOnlyARealFolderHoldsIt';

// value: a context that is done after a count of asks, so a move is interrupted between two of its files.
function midway(left: { count: number }): Context {
    const { signal } = new AbortController();
    Object.defineProperty(signal, 'aborted', {
        get: () => {
            if (left.count <= 0) {
                return true;
            }
            left.count -= 1;
            return false;
        },
    });
    return { signal, values: background().values };
}

async function hazardous(open: () => Promise<Ground>): Promise<readonly [Files, Disk, Disk]> {
    const ground = await open();
    const [files, home] = await fresh(ground, 'home-');
    const outside = new Disk(ground, await ground.folder('outside-'));
    await outside.lay('folder/config', 'theirs', 0o644);
    await home.lay('.npm/_cacache/index', 'index', 0o644);
    await home.lay('.npm/_cacache/content/a1', 'content', 0o644);
    await home.lay('.npm/_cacache/content/b2', 'more', 0o644);
    await home.folder('.cache');
    return [files, home, outside];
}

async function homeWhole(home: Disk): Promise<readonly unknown[]> {
    return [
        await home.dataOf('.npm/_cacache/index'),
        await home.dataOf('.npm/_cacache/content/a1'),
        await home.dataOf('.npm/_cacache/content/b2'),
        await home.names('.cache'),
    ];
}

const homeAsLaid = ['index', 'content', 'more', []];

describe('erase', () => {
    afterEach(settled);

    test.each(kernels())(
        `${hazards}: an erase takes a link under the folder as a name, and what it names is untouched (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, under the cache folder
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(outside.at('folder'), home.at('.npm/elsewhere'));

            // When - the cache folder is erased
            await files.erase(context, '.npm');

            // Then - the link went as a name, and what it names is untouched
            expect([await home.names('.'), await outside.dataOf('folder/config')]).toStrictEqual([
                ['.cache'],
                'theirs',
            ]);
        },
    );

    test.each(kernels())(
        `${hazards}: a folder that is a link, or behind one, is neither erased nor moved, and what it names is untouched (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, and a folder that holds a link to the outside
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(outside.at('folder'), home.at('go'));
            await home.folder('.local');
            await home.ground.symlink(outside.root, home.at('.local/share'));

            // When - each is erased and moved
            const told = [];
            for (const name of ['go', '.local/share/folder']) {
                told.push(
                    await code(async () => {
                        await files.erase(context, name);
                    }),
                    await code(async () => {
                        await files.move(context, name, '.cache/moved');
                    }),
                );
            }

            // Then - each is a link, and nothing changed
            expect(told).toStrictEqual(told.map(() => 'system.link'));
            expect([
                await outside.dataOf('folder/config'),
                ...(await homeWhole(home)),
            ]).toStrictEqual(['theirs', ...homeAsLaid]);
        },
    );

    test.each(kernels())(
        `${hazards}: an erase that fails halfway leaves the folder whole or gone, never a part of it at its name (%s)`,
        async (_name, open) => {
            // Given - a folder that cannot be emptied
            const [files, home] = await hazardous(open);
            await home.lay('.npm/_logs/kept/a.log', 'log', 0o644);
            await home.ground.chmod(home.at('.npm/_logs'), 0o500);

            // When - it is erased
            const erased = await code(async () => {
                await files.erase(context, '.npm');
            });
            const there = (await home.ground.stat(home.at('.npm'))) !== undefined;
            const left = there
                ? [...(await homeWhole(home)), await home.dataOf('.npm/_logs/kept/a.log')]
                : [];
            await home.ground.chmod(home.at('.npm/_logs'), 0o700).catch(() => undefined);

            // Then - it is whole, or it is gone
            expect([there ? erased !== 'none' : true, left]).toStrictEqual([
                true,
                there ? [...homeAsLaid, 'log'] : [],
            ]);
        },
    );

    test.each(kernels())(
        `${hazards}: a folder is known by what it is: a name under it is under a link to it, and never under a folder it only names (%s)`,
        async (_name, open) => {
            // Given - two links to the cache folder
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(home.at('.npm'), home.at('.cache/elsewhere'));
            await home.ground.symlink(home.at('.npm'), home.at('go'));
            const cases = [
                ['.npm/_cacache/not/yet', ['.cache/elsewhere']],
                ['.cache/elsewhere/npm', ['.npm']],
                ['go/npm', ['.npm']],
                ['.cache/npm', ['go']],
            ] as const;

            // When - each name is asked of its folders
            const told = [];
            for (const [name, folders] of cases) {
                told.push(await files.under(context, name, folders));
            }

            // Then - a name under a link to a folder is under it, the others are not
            expect([...told, await outside.dataOf('folder/config')]).toStrictEqual([
                true,
                false,
                false,
                false,
                'theirs',
            ]);
        },
    );

    test.each(kernels())(
        `${hazards}: a move of a folder that holds a link is refused before anything is copied (%s)`,
        async (_name, open) => {
            // Given - a link to a folder outside, under the cache folder
            const [files, home, outside] = await hazardous(open);
            await home.ground.symlink(outside.at('folder'), home.at('.npm/_cacache/elsewhere'));

            // When - the cache folder is moved
            const told = await code(async () => {
                await files.move(context, '.npm', '.cache/npm');
            });

            // Then - it is refused as a link, and nothing changed
            expect([
                told,
                await outside.dataOf('folder/config'),
                ...(await homeWhole(home)),
            ]).toStrictEqual(['system.link', 'theirs', ...homeAsLaid]);
        },
    );

    test.each(kernels())(
        `${hazards}: a move of a folder that holds a file of two names is refused before anything is copied (%s)`,
        async (_name, open) => {
            // Given - a file of two names under the cache folder
            const [files, home] = await hazardous(open);
            await home.ground.link(home.at('.npm/_cacache/index'), home.at('.npm/_cacache/second'));

            // When - the cache folder is moved
            const told = await code(async () => {
                await files.move(context, '.npm', '.cache/npm');
            });

            // Then - it is refused for its two names, and nothing changed
            expect([told, ...(await homeWhole(home))]).toStrictEqual([
                'system.two-names',
                ...homeAsLaid,
            ]);
        },
    );

    test.each(kernels())(
        `${hazards}: a move interrupted between two files leaves the source whole and nothing of its own behind (%s)`,
        async (_name, open) => {
            // Given - a cache folder, and a context that is done after three asks
            const [files, home] = await hazardous(open);
            const left = { count: 3 };

            // When - the cache folder is moved
            const told = await code(async () => {
                await files.move(midway(left), '.npm', '.cache/npm');
            });

            // Then - it is interrupted, and the source is whole
            expect([told, left.count, ...(await homeWhole(home))]).toStrictEqual([
                'system.interrupted',
                0,
                ...homeAsLaid,
            ]);
        },
    );
});
