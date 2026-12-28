import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { code, context, Disk, fresh } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import type { Machines, Name } from '../../../__tests__/files/kernels.ts';
import type { Files } from '../../../contract/files.ts';
import { integration, marked } from '../files.specification.ts';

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

async function hazardous(
    kernelName: Name,
    machines: Machines,
): Promise<readonly [Files, Disk, Disk]> {
    const ground = await open(kernelName, machines);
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
    test.each(kernels(marked))(
        `${hazards}: an erase takes a link under the folder as a name, and what it names is untouched (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, under the cache folder
                const [files, home, outside] = await hazardous(kernelName, machines);
                await home.ground.symlink(outside.at('folder'), home.at('.npm/elsewhere'));

                // When - the cache folder is erased
                await files.erase(context, '.npm');
                return [await home.names('.'), await outside.dataOf('folder/config')];
            });

            // Then - the link went as a name, and what it names is untouched
            expect(result.value).toStrictEqual([['.cache'], 'theirs']);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: an erase of one folder takes no other put at its name, and takes that one (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - what tells the cache folder and what tells another
                const [files] = await hazardous(kernelName, machines);
                const shown = await files.identity(context, '.npm');
                const other = await files.identity(context, '.cache');

                // When - the cache folder is erased as the other, as one made before it under its number, then as itself
                const refused: string[] = [];
                for (const one of [other, { ...shown, born: shown.born - 1n }]) {
                    refused.push(
                        await code(async () => {
                            await files.erase(context, '.npm', one);
                        }),
                    );
                }
                const kept = await files.list(context, '.npm');
                await files.erase(context, '.npm', shown);
                return [refused, kept, await files.list(context, '.')];
            });

            // Then - the first two are refused whole, and the last went
            expect(result.value).toStrictEqual([
                ['system.changed', 'system.changed'],
                ['_cacache'],
                ['.cache'],
            ]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a folder that is a link, or behind one, is neither erased nor moved, and what it names is untouched (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, and a folder that holds a link to the outside
                const [files, home, outside] = await hazardous(kernelName, machines);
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
                return [told, [await outside.dataOf('folder/config'), ...(await homeWhole(home))]];
            });

            // Then - each is a link, and nothing changed
            expect(result.value).toStrictEqual([
                ['system.link', 'system.link', 'system.link', 'system.link'],
                ['theirs', ...homeAsLaid],
            ]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: an erase that fails halfway leaves the folder whole or gone, never a part of it at its name (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder that cannot be emptied
                const [files, home] = await hazardous(kernelName, machines);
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
                return [there ? erased !== 'none' : true, left, there] as const;
            });

            // Then - it is whole, or it is gone
            const [whole, left, there] = result.value;
            expect([whole, left]).toStrictEqual([true, there ? [...homeAsLaid, 'log'] : []]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: an erase that stops halfway names the folder it leaves (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder that cannot be emptied
                const [files, home] = await hazardous(kernelName, machines);
                await home.lay('.npm/_logs/kept/a.log', 'log', 0o644);
                await home.ground.chmod(home.at('.npm/_logs'), 0o500);

                // When - it is erased
                const said = await files
                    .erase(context, '.npm')
                    .then(() => '')
                    .catch(String);
                const names = await home.names('.');
                const left = names.find((name) => name.startsWith('..npm.spwn-'));
                if (left !== undefined) {
                    await home.ground.chmod(home.at(`${left}/_logs`), 0o700);
                }
                return [
                    said === '',
                    left === undefined,
                    said.includes(`what is left of it is ${left}`),
                ];
            });

            // Then - it went whole, or what it left is named
            const [gone, none, named] = result.value;
            expect([none, named]).toStrictEqual([gone, gone !== true]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a discard not asked to open what is closed stops at a folder closed to writes, names what is left and keeps it closed (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder that holds a folder closed to writes, one file in it
                const [files, home] = await hazardous(kernelName, machines);
                await home.lay('cache/closed/a.log', 'log', 0o644);
                await home.ground.chmod(home.at('cache/closed'), 0o500);

                // When - it is discarded with nothing said of opening
                const said = await files
                    .discard(context, 'cache')
                    .then(() => '')
                    .catch(String);
                const names = await home.names('.');
                const left = names.find((name) => name.startsWith('.cache.spwn-')) ?? 'none';
                const closed = `${left}/closed`;
                const kept = [
                    said.includes(`cache: what is left of it is ${left}`),
                    names.includes('cache'),
                    await home.dataOf(`${closed}/a.log`),
                    (await home.modeOf(closed)) === 0o500,
                ];
                await home.ground.chmod(home.at(closed), 0o700).catch(() => undefined);
                return kept;
            });

            // Then - it is refused with the name of what is left, whose closed folder kept its file and its mode
            expect(result.value).toStrictEqual([true, false, 'log', true]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: what a discard left keeps its one name each time it is discarded again and stays (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - what is left of a folder that holds one closed to writes
                const [files, home] = await hazardous(kernelName, machines);
                await home.lay('cache/closed/a.log', 'log', 0o644);
                await home.ground.chmod(home.at('cache/closed'), 0o500);
                const discard = async (name: string): Promise<string> =>
                    await files
                        .discard(context, name)
                        .then(() => '')
                        .catch(String);
                const left = async (): Promise<readonly string[]> => {
                    const names = await home.names('.');
                    return names.filter((name) => name.includes('.spwn-'));
                };
                await discard('cache');
                const [first = 'none'] = await left();

                // When - it is discarded twice more, then once it can be emptied
                const said = [await discard(first), await discard(first)];
                const after = await left();
                await home.ground.chmod(home.at(`${first}/closed`), 0o700);
                const last = await discard(first);
                return [
                    said.map((one) => one.includes(`what is left of it is ${first};`)),
                    after.length === 1 && after[0] === first,
                    last,
                    await left(),
                ];
            });

            // Then - it kept its name, which each refusal says, and went once it could
            expect(result.value).toStrictEqual([[true, true], true, '', []]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a folder is known by what it is: a name under it is under a link to it, and never under a folder it only names (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - two links to the cache folder
                const [files, home, outside] = await hazardous(kernelName, machines);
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
                return [...told, await outside.dataOf('folder/config')];
            });

            // Then - a name under a link to a folder is under it, the others are not
            expect(result.value).toStrictEqual([true, false, false, false, 'theirs']);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a move of a folder that holds a link is refused before anything is copied (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, under the cache folder
                const [files, home, outside] = await hazardous(kernelName, machines);
                await home.ground.symlink(outside.at('folder'), home.at('.npm/_cacache/elsewhere'));

                // When - the cache folder is moved
                const told = await code(async () => {
                    await files.move(context, '.npm', '.cache/npm');
                });
                return [told, await outside.dataOf('folder/config'), ...(await homeWhole(home))];
            });

            // Then - it is refused as a link, and nothing changed
            expect(result.value).toStrictEqual(['system.link', 'theirs', ...homeAsLaid]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a move of a folder that holds a file of two names is refused before anything is copied (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file of two names under the cache folder
                const [files, home] = await hazardous(kernelName, machines);
                await home.ground.link(
                    home.at('.npm/_cacache/index'),
                    home.at('.npm/_cacache/second'),
                );

                // When - the cache folder is moved
                const told = await code(async () => {
                    await files.move(context, '.npm', '.cache/npm');
                });
                return [told, ...(await homeWhole(home))];
            });

            // Then - it is refused for its two names, and nothing changed
            expect(result.value).toStrictEqual(['system.two-names', ...homeAsLaid]);
        },
    );

    test.each(kernels(marked))(
        `${hazards}: a move interrupted between two files leaves the source whole and nothing of its own behind (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder, and a context that is done after three asks
                const [files, home] = await hazardous(kernelName, machines);
                const left = { count: 3 };

                // When - the cache folder is moved
                const told = await code(async () => {
                    await files.move(midway(left), '.npm', '.cache/npm');
                });
                return [told, left.count, ...(await homeWhole(home))];
            });

            // Then - it is interrupted, and the source is whole
            expect(result.value).toStrictEqual(['system.interrupted', 0, ...homeAsLaid]);
        },
    );
});
