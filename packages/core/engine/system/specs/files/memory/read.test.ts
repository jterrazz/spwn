import { lastingFolder } from '@spwn/test/run';
import { createHash, randomFillSync } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../composition.ts';

// value: the bytes of the file read: three chunks of a read, and a little more.
const size = 3 * 1_048_576 + 17;

describe('read', () => {
    test('a file read whole over several chunks keeps the bytes of each', async () => {
        // Given - a file of random bytes, longer than three chunks, in a root of the real system
        const scratch = lastingFolder('system-read');
        const root = join(scratch, 'root');
        mkdirSync(root, { mode: 0o700 });
        const bytes = randomFillSync(new Uint8Array(size));
        writeFileSync(join(root, 'big'), bytes, { mode: 0o600 });
        const told = await createSystem(
            realKernel((code) => {
                throw new Error('the process was asked to end', { cause: code });
            }),
        ).opened(join(scratch, 'state'), scratch);
        if ('refused' in told) {
            throw new Error(told.refused);
        }

        // When - it is read whole
        const files = await told.local.files(root);
        const read = await files.read(background(), 'big', size);

        // Then - the bytes answered have the file's sum, as the read says they do
        const sum = createHash('sha256').update(bytes).digest('hex');
        expect([
            createHash('sha256').update(read.bytes).digest('hex'),
            read.seen.sum,
        ]).toStrictEqual([sum, sum]);
    });
});
