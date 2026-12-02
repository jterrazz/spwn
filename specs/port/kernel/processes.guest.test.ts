import { settled } from '@spwn/emulate';
import { guest, guestMarker } from '@spwn/emulate/shim';
import { kernelCases } from '@spwn/specs/systems/kernel';
import { join } from 'node:path';

import { runKernelCase } from './__setup__/real.ts';

// value: the program a case that says its environment runs in, started with that environment alone.
const alone = join(import.meta.dir, '__fixtures__/alone.ts');

// invariant: tier C, as `files.guest.test.ts` says: the cases of the verbs that start a program, send it a signal, ask
// its group and session or the account it acts as, on the real kernel in a marked throwaway guest alone.
describe('processes.guest', () => {
    afterEach(settled);

    test.each(
        kernelCases(['getpgid', 'getpwuid', 'getsid', 'kill', 'spawn']).map(
            (laid) => [laid.path.split('/cases/')[1] ?? laid.path, laid] as const,
        ),
    )('%s', async (_name, laid) => {
        // Given - the case's tree laid in a folder of its own on a marked guest, the door loaded by the kernel
        expect(guest(guestMarker)).toBe(true);
        const wrong = await runKernelCase(laid, alone);

        // Then - every call answered as the case says
        expect(wrong).toStrictEqual([]);
    });
});
