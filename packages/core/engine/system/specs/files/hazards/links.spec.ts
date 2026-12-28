import { bytes, code, context } from '../../../__tests__/files/disk.ts';
import { asLaid, hazardous, link, untouched } from '../../../__tests__/files/hazardous.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

const title = 'testTheDoorHoldsWhatOnlyARealFolderHolds';

describe('links', () => {
    test.each(kernels(marked))(
        `${title}: a link at a folder is neither listed nor discarded, and what it names is untouched (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to a folder outside, in a folder
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.folder('agents');
                await link(home, outside.at('folder'), 'agents/neo');

                // When - it is listed and discarded
                const told = [
                    await code(async () => await files.list(context, 'agents/neo')),
                    await code(async () => {
                        await files.discard(context, 'agents/neo');
                    }),
                ];
                return [
                    ...told,
                    await files.list(context, 'agents'),
                    ...(await untouched(outside)),
                ];
            });

            // Then - both are links, the link is kept, and what it names is untouched
            expect(result.value).toStrictEqual(['system.link', 'system.link', ['neo'], ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link on the way to a folder is refused for a list and a discard (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a link to the folder outside, on the way
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await link(home, outside.root, 'agents');

                // When - a folder below it is listed and discarded
                const told = [
                    await code(async () => await files.list(context, 'agents/folder')),
                    await code(async () => {
                        await files.discard(context, 'agents/folder');
                    }),
                ];
                return [...told, ...(await untouched(outside))];
            });

            // Then - both are links, and what it names is untouched
            expect(result.value).toStrictEqual(['system.link', 'system.link', ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a link under a discarded folder is taken itself, and what it names is untouched (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder holding links to a folder and a file outside
                const [files, home, outside] = await hazardous(
                    async () => await open(kernelName, machines),
                );
                await home.lay('agents/neo/agent.yaml', 'x', 0o644);
                await link(home, outside.at('folder'), 'agents/neo/playbooks');
                await link(home, outside.at('target'), 'agents/neo/SOUL.md');

                // When - the folder is discarded
                await files.discard(context, 'agents/neo');
                return [await home.names('agents'), ...(await untouched(outside))];
            });

            // Then - it is gone whole, and what the links named is untouched
            expect(result.value).toStrictEqual([[], ...asLaid]);
        },
    );

    test.each(kernels(marked))(
        `${title}: a folder in a folder others can write is not discarded (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a folder in a folder others can write
                const [files, home] = await hazardous(async () => await open(kernelName, machines));
                await home.lay('shared/neo/agent.yaml', 'x', 0o644);
                await home.ground.chmod(home.at('shared'), 0o777);

                // When - it is discarded
                const told = await code(async () => {
                    await files.discard(context, 'shared/neo');
                });
                return [told, await home.dataOf('shared/neo/agent.yaml')];
            });

            // Then - it is refused as an open folder, and kept
            expect(result.value).toStrictEqual(['system.open-folder', 'x']);
        },
    );

    test.each(kernels(marked))(
        `${title}: a write and a removal leave no lock and no file of their own behind (%s)`,
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a file read
                const [files, home] = await hazardous(async () => await open(kernelName, machines));
                await home.lay('.zshrc', 'export A=1\n', 0o644);
                const read = await files.read(context, '.zshrc', 1024);

                // When - it is written, then written again from the same read
                await files.write(context, '.zshrc', {
                    data: bytes('export A=2\n'),
                    mode: 0o644,
                    seen: read.seen,
                });
                const stale = await code(async () => {
                    await files.write(context, '.zshrc', {
                        data: bytes('stale'),
                        mode: 0o644,
                        seen: read.seen,
                    });
                });
                return [stale, await home.names('.')];
            });

            // Then - the second is changed, and the folder holds the file alone
            expect(result.value).toStrictEqual(['system.changed', ['.zshrc']]);
        },
    );
});
