import { settled } from '@spwn/test/double';

import { drawn, fuzzedOn, gate } from './__setup__/fuzzed.ts';
import { mutants } from './__setup__/mutants.ts';
import { parted } from './__setup__/replay.ts';

// invariant: every mutant of the kernel, each wrong in one way the system brick's policy depends on, is caught by the
// gate's fuzz on both systems: some seed of the gate parts the true emulated kernel, which the guest's gate holds to
// the real one, from the mutant asked the very steps the true one played.
describe('mutants', () => {
    afterEach(settled);

    test.each(
        Object.entries(mutants).flatMap(([name, mutant]) =>
            (['linux', 'darwin'] as const).map((system) => [name, system, mutant] as const),
        ),
    )(
        "the gate's fuzz catches the mutant %s on the emulated %s kernel",
        async (_name, system, mutant) => {
            // Given - the mutant, and the gate's seeds run on the true kernel
            const caught = await Promise.all(
                gate().map(async (seed) => {
                    const truth = await fuzzedOn(system, drawn(seed));

                    // When - the mutant is asked the steps the true kernel played
                    const wrong = await fuzzedOn(system, { steps: truth.steps }, mutant);
                    return parted(truth, wrong) === undefined ? 0 : 1;
                }),
            );

            // Then - some seed parts them
            expect(caught.reduce<number>((sum, each) => sum + each, 0)).toBeGreaterThan(0);
        },
    );
});
