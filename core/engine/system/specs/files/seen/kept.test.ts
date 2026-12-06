import { createHash } from 'node:crypto';
import { closeSync, openSync, writeSync } from 'node:fs';

import { keptAfter } from '../../../contract/files.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import { context, fresh } from '../__setup__/disk.ts';
import type { Ground } from '../__setup__/disk.ts';
import { realKernels, settled } from '../__setup__/real.ts';

// value: a ground whose kernel counts the reads of a file it is asked.
function counted(ground: Ground): readonly [Ground, () => number] {
    let reads = 0;
    const kernel: Kernel = {
        ...ground.kernel,
        boot: {
            ...ground.kernel.boot,
            read: async (fd, length) => {
                reads += 1;
                return await ground.kernel.boot.read(fd, length);
            },
        },
    };
    return [{ ...ground, kernel }, () => reads];
}

function sumOf(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex');
}

const length = 3 * 1_048_576;

describe('kept', () => {
    afterEach(settled);

    test.each(realKernels())(
        'real-only: a sum is given again with no byte read only while its file is unchanged since a while before it was taken, and taken again from the bytes once they change in place (%s)',
        async (_name, open) => {
            // Given - a file of three chunks, left unchanged past the while a sum waits for
            const [ground, reads] = counted(await open());
            const [files, disk] = await fresh(ground);
            const first = new Uint8Array(length).fill(7);
            await disk.ground.write(disk.at('program'), first, 0o755);
            await Bun.sleep(keptAfter + 250);

            // When - it is seen twice, then one byte of it changed in place and it is seen twice again
            const before = reads();
            const seenFirst = await files.seen(context, 'program', length);
            const readFirst = reads() - before;
            const seenAgain = await files.seen(context, 'program', length);
            const readAgain = reads() - before - readFirst;
            const fd = openSync(disk.at('program'), 'r+');
            writeSync(fd, new Uint8Array([8]), 0, 1, length - 1);
            closeSync(fd);
            const edited = new Uint8Array(first);
            edited[length - 1] = 8;
            const afterEdit = reads();
            const seenEdited = await files.seen(context, 'program', length);
            const seenRecent = await files.seen(context, 'program', length);
            const readEdited = reads() - afterEdit;

            // Then - the first sum read every chunk and the second none; the edited file was read whole at each, as its
            // Then - change was too recent for its sum to be kept
            expect([
                seenFirst.sum,
                readFirst > 3,
                seenAgain.sum,
                readAgain,
                seenEdited.sum,
                seenRecent.sum,
                readEdited > 6,
            ]).toStrictEqual([
                sumOf(first),
                true,
                sumOf(first),
                0,
                sumOf(edited),
                sumOf(edited),
                true,
            ]);
        },
    );

    test.each(realKernels())(
        'real-only: a sum kept is never given for another file put at its name, even of the same length (%s)',
        async (_name, open) => {
            // Given - a file and another of its length beside it, both left unchanged past the while a sum waits for
            const [files, disk] = await fresh(await open());
            const first = new Uint8Array(length).fill(7);
            const other = new Uint8Array(length).fill(9);
            await disk.ground.write(disk.at('program'), first, 0o755);
            await disk.ground.write(disk.at('other'), other, 0o755);
            await Bun.sleep(keptAfter + 250);

            // When - the file is seen, the other renamed over it, and it is seen again
            const seenFirst = await files.seen(context, 'program', length);
            await disk.ground.rename(disk.at('other'), disk.at('program'));
            const seenSwapped = await files.seen(context, 'program', length);

            // Then - the sum seen is the other's
            expect([seenFirst.sum, seenSwapped.sum]).toStrictEqual([sumOf(first), sumOf(other)]);
        },
    );
});
