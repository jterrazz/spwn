import { join } from 'node:path';

import { integration, kernelCases, onMarkedGuest } from '../kernel.specification.ts';
import { runEmulatedCase } from './__setup__/emulated.ts';
import { runKernelCase } from './__setup__/real.ts';
import { hostSystem } from './__setup__/run.ts';
import { processVerbs } from './__setup__/verbs.ts';

// value: the program a case that says its environment runs in, started with that environment alone.
const alone = join(import.meta.dir, '__fixtures__/alone.ts');

// invariant: tier C, as `files.guest.test.ts` says: the cases of the verbs that start a program, send it a signal, ask
// its group and session or the account it acts as, listen on a socket and dial one, on the real kernel in a marked
// throwaway guest alone, and on the emulated kernel of the system the guest runs beside it, but for a case that starts
// a shell or a script: it runs on the real kernel alone until TIER-R (PLAN-TS amendment 63).
describe('processes.guest', () => {
    test.each(
        kernelCases(processVerbs).map(
            (laid) => [laid.path.split('/cases/')[1] ?? laid.path, laid] as const,
        ),
    )('%s', async (_name, laid) => {
        // Given - the case's tree laid in a folder of its own on a marked guest, the door loaded by each kernel
        expect(onMarkedGuest()).toBe(true);
        const real = await runKernelCase(laid, alone);
        const emulated =
            laid.realOnly === undefined
                ? await integration.call(
                      async (machines) =>
                          await runEmulatedCase(machines[hostSystem], laid, hostSystem),
                  )
                : { value: [] };

        // Then - every call answered as the case says, on the real kernel and on the emulated one
        expect({ emulated: emulated.value, real }).toStrictEqual({ emulated: [], real: [] });
    });
});
