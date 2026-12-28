import { appendFileSync, constants, copyFileSync, writeFileSync } from 'node:fs';

import { ticked } from '../../../__tests__/files/born.ts';
import { context } from '../../../__tests__/files/disk.ts';
import { hazardous } from '../../../__tests__/files/hazardous.ts';
import { realKernels, settled } from '../../../__tests__/files/real.ts';

// invariant: the disk of a Mac clones a file whole with its instant, and any other makes a file anew.
const keeps = process.platform === 'darwin';

// invariant: a Mac clones the way `tart` does (`clonefile`), or fails and says so: asked with no force, Bun writes a
// file under 128 KB anew, on any disk, and a test of a clone would hold a plain copy. Any other system makes a file anew.
function clone(from: string, to: string): void {
    if (!keeps) {
        copyFileSync(from, to, constants.COPYFILE_FICLONE);
        return;
    }
    try {
        copyFileSync(from, to, constants.COPYFILE_FICLONE_FORCE);
    } catch (error) {
        throw new Error(`the disk that holds ${from} did not clone it: nothing is proved here`, {
            cause: error,
        });
    }
}

describe('cloned', () => {
    afterEach(settled);

    test.each(realKernels())(
        'a clone keeps the instant of its first file where the disk clones whole, and a copy never does (%s)',
        async (_name, open) => {
            // Given - a file, and once the disk's clock moved, its clone, the clone of that clone, written since, and a copy
            const [files, home] = await hazardous(open);
            writeFileSync(home.at('disk.img'), 'one');
            ticked(home.at('disk.img'));
            clone(home.at('disk.img'), home.at('clone.img'));
            clone(home.at('clone.img'), home.at('again.img'));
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
