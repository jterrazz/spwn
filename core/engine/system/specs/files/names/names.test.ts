import { code, context, fresh, kernels, settled } from '../__setup__/disk.ts';

// value: a name of two letters laid as one composed letter, and the same name asked as a letter and its accent.
const composed = 'café';
const decomposed = 'café';

describe('names', () => {
    afterEach(settled);

    test.each(kernels({ real: true }))(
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

    test.each(kernels({ real: true }))(
        'real-only: a folder on the way is reached only by the name it has, never by another case of it (%s)',
        async (_name, open) => {
            // Given - a file in a folder
            const [files, home] = await fresh(await open(), 'home-');
            await home.lay('agents/config', 'ours', 0o644);

            // When - it is read through the folder named in another case
            const told = await code(async () => await files.read(context, 'Agents/config', 1024));

            // Then - no folder is there by that name
            expect(told).toBe('system.no-folder');
        },
    );

    test.each(kernels({ real: true }))(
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
});
