import { fileURLToPath } from 'node:url';

import {
    caseVerbs,
    integration,
    kernelCases,
    onMarkedGuest,
    refusedName,
} from '../kernel.specification.ts';
import { runEmulatedCase } from './__setup__/emulated.ts';
import { runKernelCase } from './__setup__/real.ts';
import { hostSystem } from './__setup__/run.ts';
import { fileVerbs, processVerbs } from './__setup__/verbs.ts';

// value: the program a case that says its environment runs in, started with that environment alone.
const alone = fileURLToPath(new URL('__setup__/alone.ts', import.meta.url));

// invariant: the kernel cases are tier C: they run on the real kernel, in a marked throwaway guest alone, by `make
// kernel-cases`, which every default target leaves; on any other host the run fails, never skips green. Each case of
// the files runs on both kernels there: the real one, and the emulated one of the system the guest runs, each held to
// what the case says.
describe('files.guest', () => {
    test('the run stands in a marked throwaway guest', () => {
        // Given - the marker this host holds, or none
        const marked = onMarkedGuest();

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
        // Given - the case's tree laid in a folder of its own on a marked guest, the door loaded by each kernel
        expect(onMarkedGuest()).toBe(true);
        const real = await runKernelCase(laid, alone);
        const emulated = await integration.call(
            async (machines) => await runEmulatedCase(machines[hostSystem], laid, hostSystem),
        );

        // Then - every call answered as the case says, on the real kernel and on the emulated one
        expect({ emulated: emulated.value, real }).toStrictEqual({ emulated: [], real: [] });
    });

    test('every folder of cases is run by one file or the other', () => {
        // Given - the folders of cases, and the verbs the two files run
        const run = [...fileVerbs, ...processVerbs].toSorted();

        // Then - they are the same
        expect(caseVerbs()).toStrictEqual(run);
    });
});
