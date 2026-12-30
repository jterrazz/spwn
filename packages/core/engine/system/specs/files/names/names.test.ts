import { code, context, fresh } from '../../../__tests__/files/disk.ts';
import { realKernels, settled } from '../../../__tests__/files/real.ts';

// value: a name of two letters laid as one composed letter, and the same name asked as a letter and its accent.
const composed = 'café';
const decomposed = 'café';

describe('names', () => {
    afterEach(settled);

    test.each(realKernels())(
        'real-only: a file is read only by the name it has, never by another case or form of it (%s)',
        async (_name, open) => {
            // Given - a file, and a file named by a composed letter
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('config', 'ours', 0o644);
            await home.lay(composed, 'ours', 0o644);

            // When - each is read by another case, or by its letter and its accent apart
            const told = [
                await code(async () => await files.read(context, 'CONFIG', 1024)),
                await code(async () => await files.read(context, decomposed, 1024)),
            ];

            // Then - neither is there by those names
            expect(told).toStrictEqual(['system.no-file', 'system.no-file']);
        },
    );

    test.each(realKernels())(
        'real-only: a folder on the way is reached only by the name it has, never by another case of it (%s)',
        async (_name, open) => {
            // Given - a file in a folder
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('places/config', 'ours', 0o644);

            // When - it is read through the folder named in another case
            const told = await code(async () => await files.read(context, 'Places/config', 1024));

            // Then - no folder is there by that name
            expect(told).toBe('system.no-folder');
        },
    );

    test.each(realKernels())(
        'real-only: a folder is discarded only by the name it has, never by another case of it (%s)',
        async (_name, open) => {
            // Given - a folder
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('cache/a', 'ours', 0o644);

            // When - it is discarded by another case of its name
            const told = await code(async () => {
                await files.discard(context, 'Cache');
            });

            // Then - no folder is there by that name, and it is whole
            expect([told, await home.dataOf('cache/a')]).toStrictEqual([
                'system.no-folder',
                'ours',
            ]);
        },
    );

    test.each(realKernels())(
        'real-only: a folder is moved only by the name it has, never by another case or form of it (%s)',
        async (_name, open) => {
            // Given - a folder, and a folder named by a composed letter
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('cache/a', 'ours', 0o644);
            await home.lay(`${composed}/a`, 'ours', 0o644);

            // When - each is moved by another case, or by its letter and its accent apart
            const told = [
                await code(async () => {
                    await files.move(context, 'Cache', 'moved');
                }),
                await code(async () => {
                    await files.move(context, decomposed, 'other');
                }),
            ];

            // Then - neither is there by those names, and both stay where they were
            expect([...told, await home.names('.')]).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                ['cache', composed],
            ]);
        },
    );

    test.each(realKernels())(
        'real-only: two names trade places only by the names they have, never by another case of them (%s)',
        async (_name, open) => {
            // Given - two files of one folder
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('one', 'first', 0o644);
            await home.lay('two', 'second', 0o644);

            // When - they are traded by other cases of their names
            const told = [
                await code(async () => {
                    await files.exchange(context, 'ONE', 'two');
                }),
                await code(async () => {
                    await files.exchange(context, 'one', 'TWO');
                }),
            ];

            // Then - neither is there by those names, and each stays at its name
            expect([...told, await home.dataOf('one'), await home.dataOf('two')]).toStrictEqual([
                'system.no-file',
                'system.no-file',
                'first',
                'second',
            ]);
        },
    );
});
