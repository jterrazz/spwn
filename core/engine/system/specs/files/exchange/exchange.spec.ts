import { code, context, fresh } from '../__setup__/disk.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const target = '/Applications/Spwn.app/spwn';

describe('exchange', () => {
    test.each(kernels(marked))(
        `${title}: a folder is discarded whole, and what is beside it is kept (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - two agents side by side
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('agents/neo/agent.yaml', 'name: neo\n', 0o644);
                await disk.lay('agents/neo/journal/day.md', 'x', 0o644);
                await disk.lay('agents/neon/agent.yaml', 'name: neon\n', 0o644);

                // When - one is discarded
                await files.discard(context, 'agents/neo');
                return [await disk.names('agents'), await disk.dataOf('agents/neon/agent.yaml')];
            });

            // Then - it is gone whole and the other is kept
            expect(result.value).toStrictEqual([['neon'], 'name: neon\n']);
        },
    );

    test.each(kernels(marked))(
        'two names of a folder others can write do not trade places (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - two files in a folder others can write
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('shared/one', 'first', 0o644);
                await disk.lay('shared/two', 'second', 0o644);
                await disk.ground.chmod(disk.at('shared'), 0o777);

                // When - they are traded
                const told = await code(async () => {
                    await files.exchange(context, 'shared/one', 'shared/two');
                });
                return [told, await disk.dataOf('shared/one'), await disk.dataOf('shared/two')];
            });

            // Then - it is refused, and each stays at its name
            expect(result.value).toStrictEqual(['system.open-folder', 'first', 'second']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file is never discarded, and both it and nothing are no folder (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file where an agent would be
                const [files, disk] = await fresh(await open(kernelName, machines));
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
                return [...told, await disk.dataOf('agents/neo')];
            });

            // Then - both are no folder and the file is kept
            expect(result.value).toStrictEqual(['system.no-folder', 'system.no-folder', 'a file']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder named to leave its folder by its letters is neither listed nor discarded (%s)`,
        async (kernelName) => {
            // Given - a folder kept, and names that leave their folder
            const names = [
                '',
                '/',
                '..',
                '../kept',
                'a/../kept',
                './kept',
                'kept/',
                'kept/.',
                'nul\0',
            ];
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('kept/file', 'kept', 0o644);

                // When - each name that leaves is listed and discarded
                const told = [];
                for (const name of names) {
                    told.push(
                        await code(async () => await files.list(context, name)),
                        await code(async () => {
                            await files.discard(context, name);
                        }),
                    );
                }
                return [...told, await disk.dataOf('kept/file')];
            });

            // Then - each is outside, and the folder is as it was
            expect(result.value).toStrictEqual([
                ...names.flatMap(() => ['system.outside', 'system.outside']),
                'kept',
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: two folders of one folder trade places, and trade back (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the app and its next version beside it
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('apps/Spwn.app/version', '1', 0o644);
                await disk.lay('apps/.Spwn.app.next/version', '2', 0o644);

                // When - they trade, then trade back
                await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');
                const traded = [
                    await disk.dataOf('apps/Spwn.app/version'),
                    await disk.dataOf('apps/.Spwn.app.next/version'),
                ];
                await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');
                return [...traded, await disk.dataOf('apps/Spwn.app/version')];
            });

            // Then - each held the other's, then its own again
            expect(result.value).toStrictEqual(['2', '1', '1']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a name that is not there trades with nothing, and nothing moves (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the app alone
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('apps/Spwn.app/version', '1', 0o644);

                // When - it trades with a name that is not there
                const told = await code(async () => {
                    await files.exchange(context, 'apps/Spwn.app', 'apps/absent');
                });
                return [told, await disk.names('apps')];
            });

            // Then - the name is no file, and nothing moved
            expect(result.value).toStrictEqual(['system.no-file', ['Spwn.app']]);
        },
    );

    test.each(kernels(marked))(
        `${title}: two names of two folders do not trade (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - one name in each of two folders
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('apps/Spwn.app/version', '1', 0o644);
                await disk.lay('other/Spwn.app/version', '2', 0o644);

                // When - they trade
                const told = await code(async () => {
                    await files.exchange(context, 'apps/Spwn.app', 'other/Spwn.app');
                });
                return told;
            });

            // Then - they are apart
            expect(result.value).toBe('system.apart');
        },
    );

    test.each(kernels(marked))(
        `${title}: a name that leaves its folder by its letters trades with nothing (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - the app alone
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('apps/Spwn.app/version', '1', 0o644);

                // When - it trades with a name that climbs
                const told = await code(async () => {
                    await files.exchange(context, 'apps/Spwn.app', 'apps/../kept');
                });
                return told;
            });

            // Then - the name is outside
            expect(result.value).toBe('system.outside');
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder discarded leaves nothing under its name, and its neighbours stay (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a state folder beside another
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('state/spwn/logs/engine.log', 'line', 0o600);
                await disk.lay('state/spwn/memory', 'rows', 0o600);
                await disk.lay('state/other/kept', 'kept', 0o600);

                // When - one is discarded
                await files.discard(context, 'state/spwn');
                return [await disk.names('state'), await disk.dataOf('state/other/kept')];
            });

            // Then - only the other is left
            expect(result.value).toStrictEqual([['other'], 'kept']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file is never discarded, nor a name that is not there (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file in a state folder
                const [files, disk] = await fresh(await open(kernelName, machines));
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
                return [...told, await disk.dataOf('state/notes')];
            });

            // Then - both are no folder and the file is kept
            expect(result.value).toStrictEqual(['system.no-folder', 'system.no-folder', 'mine']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a file or a folder at the name of a link is kept, and a name that is not there is said absent (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file and a folder where a link would be
                const [files, disk] = await fresh(await open(kernelName, machines));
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
                return [...told, await disk.names('bin')];
            });

            // Then - the first two are elsewhere, the third absent, and both are kept
            expect(result.value).toStrictEqual([
                'system.elsewhere',
                'system.elsewhere',
                'system.no-file',
                ['spwn', 'tools'],
            ]);
        },
    );
});
