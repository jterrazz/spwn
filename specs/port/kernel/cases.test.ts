import { settled } from '@spwn/emulate';
import { kernelCases } from '@spwn/specs/systems/kernel';

import { runEmulatedCase } from './__setup__/emulated.ts';
import { fileVerbs, processVerbs } from './__setup__/verbs.ts';

// invariant: every kernel case, of the files and of the processes, is tier S as well: the emulated kernel of each
// system answers it as the case says that system's real kernel does, in memory, on any host, in every gate; tier C
// replays the same cases on the real kernels (`files.guest.test.ts`, `processes.guest.test.ts`).
describe('cases', () => {
    afterEach(settled);

    test.each(
        kernelCases([...fileVerbs, ...processVerbs]).flatMap((laid) =>
            (['linux', 'darwin'] as const).map(
                (system) =>
                    [
                        `${system}: ${laid.path.split('/cases/')[1] ?? laid.path}`,
                        system,
                        laid,
                    ] as const,
            ),
        ),
    )('%s', async (_name, system, laid) => {
        // Given - the case's tree laid in a machine of the system, the emulated door loaded by its kernel
        const wrong = await runEmulatedCase(laid, system);

        // Then - every call answered as the case says that system's kernel answers
        expect(wrong).toStrictEqual([]);
    });
});
