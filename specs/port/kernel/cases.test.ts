import { integration, kernelCases, processBranches } from '../kernel.specification.ts';
import { runEmulatedCase } from './__setup__/emulated.ts';
import { fileVerbs, processVerbs } from './__setup__/verbs.ts';

// invariant: every kernel case, of the files and of the processes, is tier S as well: the emulated kernel of each
// system answers it as the case says that system's real kernel does, in memory, on any host, in every gate; tier C
// replays the same cases on the real kernels (`files.guest.test.ts`, `processes.guest.test.ts`). A case that starts a
// shell or a script runs on the real kernel alone until TIER-R: the emulated kernel runs none (PLAN-TS amendment 63).
describe('cases', () => {
    const taken = new Set<string>();

    test.each(
        kernelCases([...fileVerbs, ...processVerbs])
            .filter((laid) => laid.realOnly === undefined)
            .flatMap((laid) =>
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
        const result = await integration.call(
            async (machines) => await runEmulatedCase(machines[system], laid, system, taken),
        );

        // Then - every call answered as the case says that system's kernel answers
        expect(result.value).toStrictEqual([]);
    });

    test('every branch a process verb answers by is taken by a case, on each system', () => {
        // Given - the branches the cases above took, on each system
        const expected = (['darwin', 'linux'] as const).flatMap((system) =>
            processBranches.map((branch) => `${system}: ${branch}`),
        );

        // Then - none is left that no case proves
        expect(expected.filter((branch) => !taken.has(branch))).toStrictEqual([]);
    });
});
