import { code, context, fresh } from '../../../__tests__/files/disk.ts';
import { realKernels, settled, strangers } from '../../../__tests__/files/real.ts';

describe('owners', () => {
    afterEach(settled);

    test.each(realKernels())(
        "real-only: a folder that holds a file of another's is not discarded, and nothing of it goes (%s)",
        async (_name, open) => {
            // Given - a folder of the owner's, one file deep in it another's
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('cache/a', 'ours', 0o644);
            await home.lay('cache/sub/b', 'theirs', 0o644);
            strangers(home.at('cache/sub/b'));

            // When - it is discarded
            const told = await code(async () => {
                await files.discard(context, 'cache');
            });

            // Then - it is refused, and both files stay
            expect([
                told,
                await home.dataOf('cache/a'),
                await home.dataOf('cache/sub/b'),
            ]).toStrictEqual(['system.not-owner', 'ours', 'theirs']);
        },
    );

    test.each(realKernels())(
        "real-only: a folder of another's in the owner's home is not discarded, and keeps its name (%s)",
        async (_name, open) => {
            // Given - a folder that is another's, the files in it the owner's
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('cache/a', 'ours', 0o644);
            strangers(home.at('cache'));

            // When - it is discarded
            const told = await code(async () => {
                await files.discard(context, 'cache');
            });

            // Then - it is refused, and it stays at its name, whole
            expect([told, await home.names('.'), await home.dataOf('cache/a')]).toStrictEqual([
                'system.not-owner',
                ['cache'],
                'ours',
            ]);
        },
    );

    test.each(realKernels())(
        "real-only: a file of another's is not traded for one of the owner's (%s)",
        async (_name, open) => {
            // Given - two files of one folder, the second another's
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('one', 'ours', 0o644);
            await home.lay('two', 'theirs', 0o644);
            strangers(home.at('two'));

            // When - they are traded
            const told = await code(async () => {
                await files.exchange(context, 'one', 'two');
            });

            // Then - it is refused, and each stays at its name
            expect([told, await home.dataOf('one'), await home.dataOf('two')]).toStrictEqual([
                'system.not-owner',
                'ours',
                'theirs',
            ]);
        },
    );

    test.each(realKernels())(
        "real-only: a link of another's is not unlinked, even holding the target said (%s)",
        async (_name, open) => {
            // Given - a link to the target said, the link itself another's
            const [files, home] = await fresh(await open(), 'home-');
            await home.ground.symlink('target', home.at('link'));
            strangers(home.at('link'));

            // When - it is unlinked
            const told = await code(async () => {
                await files.unlink(context, 'link', 'target');
            });

            // Then - it is refused, and the link stays
            expect([told, await home.names('.')]).toStrictEqual(['system.not-owner', ['link']]);
        },
    );

    test.each(realKernels())(
        "real-only: a file or a folder of another's is not tightened, and keeps its mode (%s)",
        async (_name, open) => {
            // Given - a loose file and a loose folder, both another's
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('theirs', 'theirs', 0o666);
            await home.folder('shared');
            await home.ground.chmod(home.at('shared'), 0o777);
            strangers(home.at('theirs'));
            strangers(home.at('shared'));

            // When - each is tightened
            const told = [];
            for (const name of ['theirs', 'shared']) {
                told.push(
                    await code(async () => {
                        await files.tighten(context, name);
                    }),
                );
            }

            // Then - both refused as another's, and both keep their modes
            expect([told, await home.modeOf('theirs'), await home.modeOf('shared')]).toStrictEqual([
                ['system.not-owner', 'system.not-owner'],
                0o666,
                0o777,
            ]);
        },
    );
});
