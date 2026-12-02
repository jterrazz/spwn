import { guest, guestMarker } from '../__setup__/world.ts';
import { kernelCases, refusedName } from './__setup__/case.ts';
import { runKernelCase } from './__setup__/run.ts';

// invariant: the kernel cases are tier C: they run on the real kernel, in a marked throwaway guest alone, by `make
// kernel-cases`, which every default target leaves; on any other host the run fails, never skips green.
describe('kernel cases on the real kernel', () => {
    test('the run stands in a marked throwaway guest', () => {
        // Then - the marker says this host is one
        expect(guest(guestMarker)).toBe(true);
    });

    test('a name from the root or one that climbs is refused before any kernel sees it', () => {
        // Then - both are refused, and a name under the case's folder is not
        expect([refusedName('/etc/passwd'), refusedName('a/../../b'), refusedName('a/b')]).toStrictEqual([
            '/etc/passwd: a name from the root, refused before the kernel',
            'a/../../b: a name that climbs, refused before the kernel',
            undefined,
        ]);
    });

    test.each(kernelCases().map((laid) => [laid.path.split('/cases/')[1] ?? laid.path, laid] as const))(
        '%s',
        async (_name, laid) => {
            // Given - the case's tree laid in a folder of its own, the door loaded by the kernel
            expect(guest(guestMarker)).toBe(true);

            // Then - every call answered as the case says
            expect(await runKernelCase(laid)).toStrictEqual([]);
        },
    );
});
