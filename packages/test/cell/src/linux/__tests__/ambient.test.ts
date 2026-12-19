import { join } from 'node:path';

import { differences, knownDifferences } from '../ambient.ts';
import { openCell } from '../cell.ts';

// value: the probe both runs ask.
const probe = join(import.meta.dir, '__fixtures__/ambient.sh');

// invariant: H5 (b) of TIER-R: what a subject is handed in a cell differs from what the guest hands a test's own
// process exactly by the lines of `differences.txt`, so every way a cell changes a test's bin is written down.
describe('ambient', () => {
    test('two runs of a probe differ by the facts they say differently, each said once, in order', () => {
        // Given - two runs that agree on one fact, differ on two, and each say one the other does not

        // Then - the three facts that differ, then the one said by the cell alone
        expect(differences('a: 1\nb: 2\nc: 3\nd: 4\n', 'a: 1\nb: 5\nc: 6\ne: 7\n')).toBe(
            'b: 2 -> 5\nc: 3 -> 6\nd: 4 -> unsaid\ne: unsaid -> 7\n',
        );
    });

    test('a cell changes what a process is handed exactly as differences.txt says, line for line', async () => {
        // Given - the probe run by the test on the guest, and the same probe in a cell
        const bare = Bun.spawnSync(['/bin/sh', probe], { stdin: 'ignore' });
        const celled = await openCell(['/bin/sh', probe]);

        // Then - both ran, and what differs is the file's lines
        expect([bare.exitCode, celled.code, celled.stderr]).toStrictEqual([0, 0, '']);
        expect(differences(bare.stdout.toString(), celled.stdout)).toBe(knownDifferences());
    });
});
