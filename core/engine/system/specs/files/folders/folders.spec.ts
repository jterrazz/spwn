import { code, context, fresh } from '../__setup__/disk.ts';
import { kernels, open } from '../__setup__/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsFilesAsTheContractSays';

describe('folders', () => {
    test.each(kernels(marked))(
        `${title}: a folder is listed by the names right under it, sorted, the root as . (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - folders and a file under a store
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('store/plugins/zsh/entry.yaml', 'x', 0o644);
                await disk.folder('store/plugins/git');
                await disk.lay('store/notes', 'x', 0o644);

                // When - a folder and the root are listed
                const listed = [
                    await files.list(context, 'store/plugins'),
                    await files.list(context, '.'),
                ];
                return listed;
            });

            // Then - the names right under each, sorted
            expect(result.value).toStrictEqual([['git', 'zsh'], ['store']]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder not there, or a file, is no folder to list, and a name that leaves is refused (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a plain file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('plain', 'x', 0o644);

                // When - each name is listed
                const told = [];
                for (const name of ['absent', 'plain', '../up', '/etc']) {
                    told.push(await code(async () => await files.list(context, name)));
                }
                return told;
            });

            // Then - the first two are no folder, the others outside
            expect(result.value).toStrictEqual([
                'system.no-folder',
                'system.no-folder',
                'system.outside',
                'system.outside',
            ]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder is made with every folder on its way, and one there is kept with what it holds (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder holding a file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('.spwn/kept', 'kept', 0o644);

                // When - a deep folder is made, then made again
                await files.make(context, '.spwn/histories/engine');
                const made = await disk.folderAt('.spwn/histories/engine');
                await files.make(context, '.spwn/histories/engine');
                return [made, await disk.names('.spwn')];
            });

            // Then - it was made, and what was there is kept
            expect(result.value).toStrictEqual([true, ['histories', 'kept']]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder is never made over a file nor through one, and a name that leaves is refused (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a plain file
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('plain', 'plain', 0o644);

                // When - a folder is made at each name
                const told = [];
                for (const name of ['plain', 'plain/inside', '../up', 'a/./b']) {
                    told.push(
                        await code(async () => {
                            await files.make(context, name);
                        }),
                    );
                }
                const holds = await disk.holds('plain');
                return [told, [holds.file, holds.data, await disk.names('.')]];
            });

            // Then - the first two are no folder, the others outside, and the file is as it was
            expect(result.value).toStrictEqual([
                ['system.not-a-file', 'system.not-a-file', 'system.outside', 'system.outside'],
                [true, 'plain', ['plain']],
            ]);
        },
    );
});
