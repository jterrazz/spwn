import { integration } from '../kernel.specification.ts';
import { drawn, fuzzedOn, gate } from './__setup__/fuzzed.ts';
import { policyBranches, short, tally } from './__setup__/reach.ts';

// value: how many times, over the gate's seeds, each state of the policy is reached at least.
const enough = 10;

// invariant: the fuzz's gate reaches every state of the files the system brick's policy depends on, on both systems:
// the gate's seeds run on the emulated kernel, which the guest's gate holds to the real one seed by seed, so what the
// emulated run reaches the real run reaches too; the guest's gate holds the real run to the same reach.
describe('reach', () => {
    test.each(['linux', 'darwin'] as const)(
        "the gate's seeds reach every state the policy depends on, on the emulated %s kernel",
        async (system) => {
            // Given - the gate's seeds, each drawn from what its run answered
            const runs = await Promise.all(
                gate().map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );

            // When - each run's answers and states are counted
            const counts = new Map<string, number>();
            for (const run of runs) {
                tally(counts, run.value);
            }

            // Then - every state of the policy is reached often enough
            expect(short(counts, enough)).toStrictEqual([]);
        },
    );

    test.each(['linux', 'darwin'] as const)(
        "the gate's seeds go through every branch the policy takes, on the emulated %s kernel",
        async (system) => {
            // Given - the gate's seeds, each drawn from what its run answered
            const runs = await Promise.all(
                gate().map(
                    async (seed) =>
                        await integration.call(
                            async (machines) =>
                                await fuzzedOn(machines[system], system, drawn(seed)),
                        ),
                ),
            );

            // When - the branches of the emulated kernel each run went through are counted
            const counts = new Map<string, number>();
            for (const branch of runs.flatMap((run) => run.value.branches)) {
                counts.set(branch, (counts.get(branch) ?? 0) + 1);
            }

            // Then - every branch the policy takes is gone through often enough
            expect(short(counts, enough, Object.keys(policyBranches))).toStrictEqual([]);
        },
    );
});
