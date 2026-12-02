import { kernels, settled } from '../../infrastructure/local/__tests__/__setup__/kernels.ts';
import { released } from '../move.ts';
import { Reach } from '../reach.ts';

describe('move', () => {
    afterEach(settled);

    test.each(kernels())(
        'a file of the source whose copy has no sum, and which cannot be read, is kept and named (%s)',
        async (_name, open) => {
            // Given - a source folder holding a link where a file was walked, and no sum of a copy for it
            const ground = await open();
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

            // Then - the name is kept, and still there
            expect([kept, await ground.list(source)]).toStrictEqual([['file'], ['file']]);
        },
    );
});
