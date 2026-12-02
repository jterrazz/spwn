import { code, context, fresh } from '../__setup__/disk.ts';
import { kernels, settled } from '../__setup__/kernels.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const target = '/Applications/Spwn.app/spwn';

describe('exchange', () => {
    afterEach(settled);

    test.each(kernels())(
        `${title}: a folder is discarded whole, and what is beside it is kept (%s)`,
        async (_name, open) => {
            // Given - two agents side by side
            const [files, disk] = await fresh(await open());
            await disk.lay('agents/neo/agent.yaml', 'name: neo\n', 0o644);
            await disk.lay('agents/neo/journal/day.md', 'x', 0o644);
            await disk.lay('agents/neon/agent.yaml', 'name: neon\n', 0o644);

            // When - one is discarded
            await files.discard(context, 'agents/neo');

            // Then - it is gone whole and the other is kept
            expect([
                await disk.names('agents'),
                await disk.dataOf('agents/neon/agent.yaml'),
            ]).toStrictEqual([['neon'], 'name: neon\n']);
        },
    );

    test.each(kernels())(
        'two names of a folder others can write do not trade places (%s)',
        async (_name, open) => {
            // Given - two files in a folder others can write
            const [files, disk] = await fresh(await open());
            await disk.lay('shared/one', 'first', 0o644);
            await disk.lay('shared/two', 'second', 0o644);
            await disk.ground.chmod(disk.at('shared'), 0o777);

            // When - they are traded
            const told = await code(async () => {
                await files.exchange(context, 'shared/one', 'shared/two');
            });

            // Then - it is refused, and each stays at its name
            expect([
                told,
                await disk.dataOf('shared/one'),
                await disk.dataOf('shared/two'),
            ]).toStrictEqual(['system.open-folder', 'first', 'second']);
        },
    );

    test.each(kernels())(
        `${title}: a file is never discarded, and both it and nothing are no folder (%s)`,
        async (_name, open) => {
            // Given - a file where an agent would be
            const [files, disk] = await fresh(await open());
            await disk.lay('agents/neo', 'a file', 0o644);

            // When - it and a name not there are discarded
            const told = [
                await code(async () => {
                    await files.discard(context, 'agents/neo');
                }),
                await code(async () => {
                    await files.discard(context, 'agents/ghost');
                }),
            ];

            // Then - both are no folder and the file is kept
            expect([...told, await disk.dataOf('agents/neo')]).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'a file',
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a folder named to leave its folder by its letters is neither listed nor discarded (%s)`,
        async (_name, open) => {
            // Given - a folder kept
            const [files, disk] = await fresh(await open());
            await disk.lay('kept/file', 'kept', 0o644);

            // When - each name that leaves is listed and discarded
            const told = [];
            for (const name of [
                '',
                '/',
                '..',
                '../kept',
                'a/../kept',
                './kept',
                'kept/',
                'kept/.',
                'nul\0',
            ]) {
                told.push(
                    await code(async () => await files.list(context, name)),
                    await code(async () => {
                        await files.discard(context, name);
                    }),
                );
            }

            // Then - each is outside, and the folder is as it was
            expect([...told, await disk.dataOf('kept/file')]).toStrictEqual([
                ...told.map(() => 'system.outside'),
                'kept',
            ]);
        },
    );

    test.each(kernels())(
        `${title}: two folders of one folder trade places, and trade back (%s)`,
        async (_name, open) => {
            // Given - the app and its next version beside it
            const [files, disk] = await fresh(await open());
            await disk.lay('apps/Spwn.app/version', '1', 0o644);
            await disk.lay('apps/.Spwn.app.next/version', '2', 0o644);

            // When - they trade, then trade back
            await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');
            const traded = [
                await disk.dataOf('apps/Spwn.app/version'),
                await disk.dataOf('apps/.Spwn.app.next/version'),
            ];
            await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');

            // Then - each held the other's, then its own again
            expect([...traded, await disk.dataOf('apps/Spwn.app/version')]).toStrictEqual([
                '2',
                '1',
                '1',
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a name that is not there trades with nothing, and nothing moves (%s)`,
        async (_name, open) => {
            // Given - the app alone
            const [files, disk] = await fresh(await open());
            await disk.lay('apps/Spwn.app/version', '1', 0o644);

            // When - it trades with a name that is not there
            const told = await code(async () => {
                await files.exchange(context, 'apps/Spwn.app', 'apps/absent');
            });

            // Then - the name is no file, and nothing moved
            expect([told, await disk.names('apps')]).toStrictEqual([
                'system.no-file',
                ['Spwn.app'],
            ]);
        },
    );

    test.each(kernels())(
        `${title}: two names of two folders do not trade (%s)`,
        async (_name, open) => {
            // Given - one name in each of two folders
            const [files, disk] = await fresh(await open());
            await disk.lay('apps/Spwn.app/version', '1', 0o644);
            await disk.lay('other/Spwn.app/version', '2', 0o644);

            // When - they trade
            const told = await code(async () => {
                await files.exchange(context, 'apps/Spwn.app', 'other/Spwn.app');
            });

            // Then - they are apart
            expect(told).toBe('system.apart');
        },
    );

    test.each(kernels())(
        `${title}: a name that leaves its folder by its letters trades with nothing (%s)`,
        async (_name, open) => {
            // Given - the app alone
            const [files, disk] = await fresh(await open());
            await disk.lay('apps/Spwn.app/version', '1', 0o644);

            // When - it trades with a name that climbs
            const told = await code(async () => {
                await files.exchange(context, 'apps/Spwn.app', 'apps/../kept');
            });

            // Then - the name is outside
            expect(told).toBe('system.outside');
        },
    );

    test.each(kernels())(
        `${title}: a folder discarded leaves nothing under its name, and its neighbours stay (%s)`,
        async (_name, open) => {
            // Given - a state folder beside another
            const [files, disk] = await fresh(await open());
            await disk.lay('state/spwn/logs/engine.log', 'line', 0o600);
            await disk.lay('state/spwn/memory', 'rows', 0o600);
            await disk.lay('state/other/kept', 'kept', 0o600);

            // When - one is discarded
            await files.discard(context, 'state/spwn');

            // Then - only the other is left
            expect([
                await disk.names('state'),
                await disk.dataOf('state/other/kept'),
            ]).toStrictEqual([['other'], 'kept']);
        },
    );

    test.each(kernels())(
        `${title}: a file is never discarded, nor a name that is not there (%s)`,
        async (_name, open) => {
            // Given - a file in a state folder
            const [files, disk] = await fresh(await open());
            await disk.lay('state/notes', 'mine', 0o600);

            // When - it and an absent name are discarded
            const told = [];
            for (const name of ['state/notes', 'state/absent']) {
                told.push(
                    await code(async () => {
                        await files.discard(context, name);
                    }),
                );
            }

            // Then - both are no folder and the file is kept
            expect([...told, await disk.dataOf('state/notes')]).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'mine',
            ]);
        },
    );

    test.each(kernels())(
        `${title}: a file or a folder at the name of a link is kept, and a name that is not there is said absent (%s)`,
        async (_name, open) => {
            // Given - a file and a folder where a link would be
            const [files, disk] = await fresh(await open());
            await disk.lay('bin/spwn', 'theirs', 0o755);
            await disk.folder('bin/tools');

            // When - each, and a name not there, is unlinked as a link to the target
            const told = [];
            for (const name of ['bin/spwn', 'bin/tools', 'bin/absent']) {
                told.push(
                    await code(async () => {
                        await files.unlink(context, name, target);
                    }),
                );
            }

            // Then - the first two are elsewhere, the third absent, and both are kept
            expect([...told, await disk.names('bin')]).toStrictEqual([
                'system.elsewhere',
                'system.elsewhere',
                'system.no-file',
                ['spwn', 'tools'],
            ]);
        },
    );
});
