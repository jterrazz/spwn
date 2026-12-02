import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Disk } from '../__setup__/disk.ts';
import { code, context, fresh } from '../__setup__/disk.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const contract = 'testTheDoorHoldsFilesAsTheContractSays';

async function lay(disk: Disk): Promise<void> {
    await disk.lay('.npm/_cacache/index', 'index', 0o644);
    await disk.lay('.npm/_cacache/content/a1', 'content', 0o600);
    await disk.folder('.npm/_logs');
    await disk.lay('.npmrc', 'cache=~/.npm\n', 0o644);
}

async function whole(disk: Disk): Promise<readonly unknown[]> {
    return [
        await disk.dataOf('.npm/_cacache/index'),
        await disk.dataOf('.npm/_cacache/content/a1'),
        await disk.folderAt('.npm/_logs'),
    ];
}

const wholeAsLaid = ['index', 'content', true];

describe('trees', () => {
    test.each(kernels(marked))(
        `${contract}: an erase takes a folder with everything under it, and nothing beside it (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder beside a file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);

                // When - the cache folder is erased
                await files.erase(context, '.npm');
                return [
                    await disk.names('.'),
                    await disk.folderAt('.npm/_logs'),
                    await disk.dataOf('.npmrc'),
                ];
            });

            // Then - it is gone with all it held, and the file beside it is kept
            expect(result.value).toStrictEqual([['.npmrc'], false, 'cache=~/.npm\n']);
        },
    );

    test.each(kernels(marked))(
        `${contract}: an erase of a folder not there, or of a file, is said so, and a name that leaves is refused (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder and a file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);

                // When - each name is erased
                const told = [];
                for (const name of ['.cache', '.npmrc', '', '.', '/', '..', '../.npm', '.npm/..']) {
                    told.push(
                        await code(async () => {
                            await files.erase(context, name);
                        }),
                    );
                }
                return [...told, ...(await whole(disk))];
            });

            // Then - the first two are no folder, the others outside, and all is kept
            expect(result.value).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'system.outside',
                'system.outside',
                'system.outside',
                'system.outside',
                'system.outside',
                'system.outside',
                ...wholeAsLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a name is under a folder that holds it, made or not yet, and under no folder that is not there or beside it (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder and an empty one beside it
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);
                await disk.folder('.cache');

                // When - each name is asked of the cache folder and one that is not there
                const told = [];
                for (const name of [
                    '.npm',
                    '.npm/_cacache/index',
                    '.npm/not/yet',
                    '.cache/npm',
                    '.npmrc',
                ]) {
                    told.push(await files.under(context, name, ['.npm', '.absent']));
                }
                const climbing = await code(
                    async () => await files.under(context, '.npm', ['../.npm']),
                );
                return [...told, climbing, ...(await whole(disk))];
            });

            // Then - the three below it are under, the two beside it are not, a name that leaves is outside
            expect(result.value).toStrictEqual([
                true,
                true,
                true,
                false,
                false,
                'system.outside',
                ...wholeAsLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a folder has one device and number, read again the same, which no other folder has, and a file has none (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - two folders and a file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);
                await disk.folder('.cache');

                // When - one folder is read twice, the other once, and a file, an absent name and one that leaves too
                const first = await files.identity(context, '.npm/_logs');
                const again = await files.identity(context, '.npm/_logs');
                const other = await files.identity(context, '.cache');
                const told = [];
                for (const name of ['.npmrc', '.absent', '../.npm']) {
                    told.push(await code(async () => await files.identity(context, name)));
                }
                return [
                    [
                        again,
                        other === first || (other.dev === first.dev && other.ino === first.ino),
                    ],
                    first,
                    told,
                ] as const;
            });

            // Then - the same twice, another for the other, and a file has none
            const [identities, first, told] = result.value;
            expect(identities).toStrictEqual([first, false]);
            expect(told).toStrictEqual(['system.no-folder', 'system.no-folder', 'system.outside']);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a move lands every file at its bytes and its mode, and takes the source (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder and an empty one
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);
                await disk.folder('.cache');

                // When - the cache folder is moved into the other
                await files.move(context, '.npm', '.cache/npm');

                // Then - each file landed at its bytes and mode, and the source is gone
                const moved = await disk.holds('.cache/npm/_cacache/content/a1');
                return [
                    moved.data,
                    moved.mode,
                    await disk.dataOf('.cache/npm/_cacache/index'),
                    await disk.folderAt('.cache/npm/_logs'),
                    await disk.names('.'),
                ];
            });
            expect(result.value).toStrictEqual([
                'content',
                0o600,
                'index',
                true,
                ['.cache', '.npmrc'],
            ]);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a move never lands over a name taken, and leaves both as they were (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder and a file of another at the destination
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);
                await disk.lay('.cache/npm/_cacache/index', 'theirs', 0o644);

                // When - it is moved there
                const told = await code(async () => {
                    await files.move(context, '.npm', '.cache/npm');
                });
                return [
                    told,
                    ...(await whole(disk)),
                    await disk.dataOf('.cache/npm/_cacache/index'),
                ];
            });

            // Then - the name is taken, and both are as they were
            expect(result.value).toStrictEqual(['system.taken', ...wholeAsLaid, 'theirs']);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a move whose destination has no folder, or whose source is none, is refused and changes nothing (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder and no folder to land it in
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);

                // When - it is moved there, and a folder that is not there is moved
                const told = [
                    await code(async () => {
                        await files.move(context, '.npm', '.cache/npm');
                    }),
                    await code(async () => {
                        await files.move(context, '.bun', '.cache/bun');
                    }),
                ];
                return [...told, ...(await whole(disk))];
            });

            // Then - both are no folder, and all is kept
            expect(result.value).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                ...wholeAsLaid,
            ]);
        },
    );

    test.each(kernels(marked))(
        `${contract}: a move interrupted before it lands leaves the source whole and nothing at its destination (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a cache folder, an empty one, and a context already done
                const [files, disk] = await fresh(await open(kernelName, machines));
                await lay(disk);
                await disk.folder('.cache');
                const [done, cancel] = withCancel(context);
                cancel();

                // When - the cache folder is moved
                const told = await code(async () => {
                    await files.move(done, '.npm', '.cache/npm');
                });
                return [told, ...(await whole(disk)), await disk.names('.cache')];
            });

            // Then - it is interrupted, the source whole, and nothing landed
            expect(result.value).toStrictEqual(['system.interrupted', ...wholeAsLaid, []]);
        },
    );
});
