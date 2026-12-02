import { code, context, fresh } from '../__setup__/disk.ts';
import { realKernels, settled, strangers } from '../__setup__/real.ts';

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
});
