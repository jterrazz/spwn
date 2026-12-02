import { join } from 'node:path';

import { differences, knownDifferences } from '../ambient.ts';
import { openBox } from '../box.ts';

// value: the probe both runs ask.
const probe = join(import.meta.dir, '__fixtures__/ambient.sh');

// invariant: H5 (b) of TIER-R: what a subject is handed in a box differs from what the guest hands a test's own
// process exactly by the lines of `differences.txt`, so every way a box changes a test's world is written down.
describe('ambient', () => {
    test('two runs of a probe differ by the facts they say differently, each said once, in order', () => {
        // Given - two runs that agree on one fact, differ on two, and each say one the other does not

        // Then - the three facts that differ, then the one said by the box alone
        expect(differences('a: 1\nb: 2\nc: 3\nd: 4\n', 'a: 1\nb: 5\nc: 6\ne: 7\n')).toBe(
            'b: 2 -> 5\nc: 3 -> 6\nd: 4 -> unsaid\ne: unsaid -> 7\n',
        );
    });

    test('a box changes what a process is handed exactly as differences.txt says, line for line', async () => {
        // Given - the probe run by the test on the guest, and the same probe in a box
        const bare = Bun.spawnSync(['/bin/sh', probe], { stdin: 'ignore' });
        const boxed = await openBox(['/bin/sh', probe]);

        // Then - both ran, and what differs is the file's lines
        expect([bare.exitCode, boxed.code, boxed.stderr]).toStrictEqual([0, 0, '']);
        expect(differences(bare.stdout.toString(), boxed.stdout)).toBe(knownDifferences());
    });
});
