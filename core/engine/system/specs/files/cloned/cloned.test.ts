import { appendFileSync, constants, copyFileSync, writeFileSync } from 'node:fs';

import { ticked } from '../__setup__/born.ts';
import { context } from '../__setup__/disk.ts';
import { hazardous } from '../__setup__/hazardous.ts';
import { realKernels, settled } from '../__setup__/real.ts';

// invariant: the disk of a Mac clones a file whole with its instant, and any other makes a file anew.
const keeps = process.platform === 'darwin';

describe('cloned', () => {
    afterEach(settled);

    test.each(realKernels())(
        'a clone keeps the instant of its first file where the disk clones whole, and a copy never does (%s)',
        async (_name, open) => {
            // Given - a file, and once the disk's clock moved, its clone, the clone of that clone, written since, and a copy
            const [files, home] = await hazardous(open);
            writeFileSync(home.at('disk.img'), 'one');
            ticked(home.at('disk.img'));
            for (const [from, to] of [
                ['disk.img', 'clone.img'],
                ['clone.img', 'again.img'],
            ] as const) {
                copyFileSync(home.at(from), home.at(to), constants.COPYFILE_FICLONE);
            }
            appendFileSync(home.at('again.img'), 'two');
            writeFileSync(home.at('copy.img'), 'one');

            // When - the instant of each is asked
            const born = await Promise.all(
                ['disk.img', 'clone.img', 'again.img', 'copy.img'].map(
                    async (name) => await files.fileBorn?.(context, name),
                ),
            );

            // Then - the clones share the first one's on a Mac alone, and the copy has its own
            const [first, ...others] = born;
            expect(first).toBeTypeOf('bigint');
            expect(others.map((one) => one === first)).toStrictEqual([keeps, keeps, false]);
        },
    );
});
