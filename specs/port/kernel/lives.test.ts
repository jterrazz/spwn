import { settled } from '@spwn/emulate';
import { processBranches } from '@spwn/emulate/cases';

import { livedEmulated } from './__setup__/emulated-lives.ts';
import { partedLives } from './__setup__/lived.ts';
import { livesGate, livesLength, livesOf } from './__setup__/lives.ts';
import { mutants } from './__setup__/life-mutants.ts';

const systems = ['linux', 'darwin'] as const;

const gateSeeds = Array.from({ length: livesGate.count }, (_each, at) => livesGate.first + at);

// value: how long a child is waited for, on the machine's clock, before it is said never to end: shorter than the
// sleep a mutant leaves alive, so the bound fires first once nothing else can run.
const patience = 200;

// value: the first gate seed that catches each mutant, the same on both systems.
const firstCatch: Readonly<Record<(typeof mutants)[number], number>> = {
    'a child outside a session leads a group': 1,
    'a listener let go leaves its name': 1,
    'a signal to a group misses one member': 1,
    'the end lets go of no listener': 6,
};

// invariant: the process fuzz's own proofs that need no real kernel: the emulated kernel answers a seed the same each
// time; the gate's seeds reach every branch a process verb answers by, a child or a listener counted only once the
// kernel answered it; and each seeded mutant of a rule the runner or a lock stands on is caught by a gate seed, against
// the emulated kernel the gate holds to the real one.
describe('lives', () => {
    afterEach(settled);

    test.each(systems)(
        'the emulated %s kernel answers a drawn life the same each time',
        async (system) => {
            // Given - two runs of the same twenty seeds
            const seeds = gateSeeds.slice(0, 20);
            const first = await Promise.all(
                seeds.map(async (seed) => await livedEmulated(system, livesOf(seed, livesLength))),
            );
            const again = await Promise.all(
                seeds.map(async (seed) => await livedEmulated(system, livesOf(seed, livesLength))),
            );

            // Then - they say the same, step by step and after
            expect(again).toStrictEqual(first);
        },
    );

    test.each(systems)(
        'the gate seeds reach every branch a process verb answers by on %s',
        async (system) => {
            // Given - the gate's seeds run on the emulated kernel, each branch counted once per seed that took it
            const hits = new Map<string, number>(processBranches.map((branch) => [branch, 0]));
            for (const seed of gateSeeds) {
                const { branches } = await livedEmulated(system, livesOf(seed, livesLength));
                for (const branch of branches) {
                    hits.set(branch, (hits.get(branch) ?? 0) + 1);
                }
            }

            // Then - every branch is taken by some seed
            expect(
                [...hits].filter(([, count]) => count === 0).map(([branch]) => branch),
            ).toStrictEqual([]);
        },
    );

    test.each(systems.flatMap((system) => mutants.map((mutant) => [mutant, system] as const)))(
        'the gate seeds catch the mutant "%s" on %s',
        async (mutant, system) => {
            // Given - the gate's seeds, on the emulated kernel and on the same kernel with the mutant in it
            let caught = 'by no seed of the gate';

            // When - the first seed whose two runs part
            for (const seed of gateSeeds) {
                const steps = livesOf(seed, livesLength);
                const [kept, changed] = await Promise.all([
                    livedEmulated(system, steps, { patience }),
                    livedEmulated(system, steps, { mutant, patience }),
                ]);
                if (partedLives(kept.lives, changed.lives, steps) !== undefined) {
                    caught = `by seed ${String(seed)}`;
                    break;
                }
            }

            // Then - the gate seed that catches it first
            expect(caught).toBe(`by seed ${String(firstCatch[mutant])}`);
        },
    );
});
