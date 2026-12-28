import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { released } from '../../../internal/application/move.ts';
import { Reach } from '../../../internal/application/reach.ts';
import { integration, marked } from '../files.specification.ts';

describe('released', () => {
    test.each(kernels(marked))(
        'a file of the source whose copy has no sum, and which cannot be read, is kept and named (%s)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a source folder holding a link where a file was walked, and no sum of a copy for it
                const ground = await open(kernelName, machines);
                const source = await ground.folder('source-');
                await ground.symlink('elsewhere', `${source}/file`);
                const opened = await ground.kernel.boot.openFolder(source);
                if ('errno' in opened) {
                    throw new Error('the source cannot be opened');
                }
                const reach = new Reach(ground.kernel, ground.door, opened.value);

                // When - the source is released
                const kept = await released(
                    reach,
                    opened.value,
                    [{ folder: false, mode: 0o644, name: 'file' }],
                    new Map(),
                );
                await ground.kernel.boot.close(opened.value);
                return [kept, await ground.list(source)];
            });

            // Then - the name is kept, and still there
            expect(result.value).toStrictEqual([['file'], ['file']]);
        },
    );
});
