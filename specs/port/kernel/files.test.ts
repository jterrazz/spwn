import { settled } from '@spwn/specs/systems';
import { caseVerbs, kernelCases, refusedName } from '@spwn/specs/systems/kernel';
import { guest, guestMarker } from '@spwn/specs/systems/shim';
import { join } from 'node:path';

import { runKernelCase } from './__setup__/run.ts';

// value: the program a case that says its environment runs in, started with that environment alone.
const alone = join(import.meta.dir, '__fixtures__/alone.ts');

// value: the verbs on files and descriptors whose cases this file runs; `processes.test.ts` runs the others.
const fileVerbs = [
    'dup',
    'fchmod',
    'fsync',
    'isatty',
    'linkat',
    'open-file',
    'read',
    'realpath',
    'stat',
    'symlinkat',
    'write',
];

// invariant: the kernel cases are tier C: they run on the real kernel, in a marked throwaway guest alone, by `make
// kernel-cases`, which every default target leaves; on any other host the run fails, never skips green.
describe('files', () => {
    afterEach(settled);

    test('the run stands in a marked throwaway guest', () => {
        // Given - the marker this host holds, or none
        const marked = guest(guestMarker);

        // Then - it says this host is a throwaway guest
        expect(marked).toBe(true);
    });

    test('a name from the root or one that climbs is refused before any kernel sees it', () => {
        // Given - a name from the root, one that climbs, and one under the case's folder
        const names = ['/etc/passwd', 'a/../../b', 'a/b'];

        // Then - the first two are refused, and the last is not
        expect(names.map(refusedName)).toStrictEqual([
            '/etc/passwd: a name from the root, refused before the kernel',
            'a/../../b: a name that climbs, refused before the kernel',
            undefined,
        ]);
    });

    test.each(
        kernelCases(fileVerbs).map(
            (laid) => [laid.path.split('/cases/')[1] ?? laid.path, laid] as const,
        ),
    )('%s', async (_name, laid) => {
        // Given - the case's tree laid in a folder of its own on a marked guest, the door loaded by the kernel
        expect(guest(guestMarker)).toBe(true);
        const wrong = await runKernelCase(laid, alone);

        // Then - every call answered as the case says
        expect(wrong).toStrictEqual([]);
    });

    test('every folder of cases is run by one file or the other', () => {
        // Given - the folders of cases, and the verbs the two files run
        const run = [...fileVerbs, 'getpgid', 'getpwuid', 'getsid', 'kill', 'spawn'].toSorted();

        // Then - they are the same
        expect(caseVerbs()).toStrictEqual(run);
    });
});
