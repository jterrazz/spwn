import { code, context, fresh, kernels, settled } from '../__setup__/disk.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';
const target = '/Applications/Spwn.app/spwn';

describe('a discard, a trade and an unlink, as the contract says', () => {
    afterEach(settled);
    const each = test.each(kernels());

    each(`${title}: a folder is discarded whole, and what is beside it is kept (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('agents/neo/agent.yaml', 'name: neo\n', 0o644);
        await disk.lay('agents/neo/journal/day.md', 'x', 0o644);
        await disk.lay('agents/neon/agent.yaml', 'name: neon\n', 0o644);
        await files.discard(context, 'agents/neo');
        expect([await disk.names('agents'), (await disk.holds('agents/neon/agent.yaml')).data]).toStrictEqual([
            ['neon'],
            'name: neon\n',
        ]);
    });

    each(
        `${title}: a file is never discarded, and both it and nothing are no folder (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('agents/neo', 'a file', 0o644);
            const told = [
                await code(async () => {
                    await files.discard(context, 'agents/neo');
                }),
                await code(async () => {
                    await files.discard(context, 'agents/ghost');
                }),
            ];
            expect([...told, (await disk.holds('agents/neo')).data]).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'a file',
            ]);
        },
    );

    each(
        `${title}: a folder named to leave its folder by its letters is neither listed nor discarded (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('kept/file', 'kept', 0o644);
            const told = [];
            for (const name of ['', '/', '..', '../kept', 'a/../kept', './kept', 'kept/', 'kept/.', 'nul\0']) {
                told.push(
                    await code(async () => await files.list(context, name)),
                    await code(async () => {
                        await files.discard(context, name);
                    }),
                );
            }
            expect(told).toStrictEqual(told.map(() => 'system.outside'));
            expect((await disk.holds('kept/file')).data).toBe('kept');
        },
    );

    each(`${title}: two folders of one folder trade places, and trade back (%s)`, async (_name, open) => {
        // Given - the app and its next version beside it
        const [files, disk] = await fresh(await open());
        await disk.lay('apps/Spwn.app/version', '1', 0o644);
        await disk.lay('apps/.Spwn.app.next/version', '2', 0o644);

        // When - they trade, then trade back
        await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');
        const traded = [
            (await disk.holds('apps/Spwn.app/version')).data,
            (await disk.holds('apps/.Spwn.app.next/version')).data,
        ];
        await files.exchange(context, 'apps/Spwn.app', 'apps/.Spwn.app.next');

        // Then - each held the other's, then its own again
        expect([...traded, (await disk.holds('apps/Spwn.app/version')).data]).toStrictEqual(['2', '1', '1']);
    });

    each(
        `${title}: a name that is not there trades with nothing, and nothing moves (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('apps/Spwn.app/version', '1', 0o644);
            expect(
                await code(async () => {
                    await files.exchange(context, 'apps/Spwn.app', 'apps/absent');
                }),
            ).toBe('system.no-file');
            expect(await disk.names('apps')).toStrictEqual(['Spwn.app']);
        },
    );

    each(`${title}: two names of two folders do not trade (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('apps/Spwn.app/version', '1', 0o644);
        await disk.lay('other/Spwn.app/version', '2', 0o644);
        expect(
            await code(async () => {
                await files.exchange(context, 'apps/Spwn.app', 'other/Spwn.app');
            }),
        ).toBe('system.apart');
    });

    each(`${title}: a name that leaves its folder by its letters trades with nothing (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('apps/Spwn.app/version', '1', 0o644);
        expect(
            await code(async () => {
                await files.exchange(context, 'apps/Spwn.app', 'apps/../kept');
            }),
        ).toBe('system.outside');
    });

    each(
        `${title}: a folder discarded leaves nothing under its name, and its neighbours stay (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('state/spwn/logs/engine.log', 'line', 0o600);
            await disk.lay('state/spwn/memory', 'rows', 0o600);
            await disk.lay('state/other/kept', 'kept', 0o600);
            await files.discard(context, 'state/spwn');
            expect([await disk.names('state'), (await disk.holds('state/other/kept')).data]).toStrictEqual([
                ['other'],
                'kept',
            ]);
        },
    );

    each(`${title}: a file is never discarded, nor a name that is not there (%s)`, async (_name, open) => {
        const [files, disk] = await fresh(await open());
        await disk.lay('state/notes', 'mine', 0o600);
        const told = [];
        for (const name of ['state/notes', 'state/absent']) {
            told.push(
                await code(async () => {
                    await files.discard(context, name);
                }),
            );
        }
        expect([...told, (await disk.holds('state/notes')).data]).toStrictEqual([
            'system.no-folder',
            'system.no-folder',
            'mine',
        ]);
    });

    each(
        `${title}: a file or a folder at the name of a link is kept, and a name that is not there is said absent (%s)`,
        async (_name, open) => {
            const [files, disk] = await fresh(await open());
            await disk.lay('bin/spwn', 'theirs', 0o755);
            await disk.folder('bin/tools');
            const told = [];
            for (const name of ['bin/spwn', 'bin/tools', 'bin/absent']) {
                told.push(
                    await code(async () => {
                        await files.unlink(context, name, target);
                    }),
                );
            }
            expect([...told, await disk.names('bin')]).toStrictEqual([
                'system.elsewhere',
                'system.elsewhere',
                'system.no-file',
                ['spwn', 'tools'],
            ]);
        },
    );
});
