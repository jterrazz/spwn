import { settled } from '@spwn/emulate';
import { guest, guestMarker } from '@spwn/emulate/shim';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { differs, longest, realOnce, seedsOf, shrunk } from './__setup__/differential.ts';
import { sequenceOf } from './__setup__/draw.ts';
import { hostSystem } from './__setup__/run.ts';

// value: the gate's seeds: a fixed list per system, so the gate is the same on every run; a long run asks for more by
// the file `make kernel-fuzz-long` writes, which holds the count and the first seed.
const gate = { count: 400, first: 1 };

function asked(): { readonly count: number; readonly first: number } {
    const file = join(import.meta.dir, '../../../.artifacts/kernel-fuzz/long');
    if (!existsSync(file)) {
        return gate;
    }
    const [count, first] = readFileSync(file, 'utf8').trim().split(' ').map(Number);
    return { count: count ?? gate.count, first: first ?? gate.first };
}

// invariant: the differential kernel fuzz is tier C: each seeded sequence of verbs runs on the real kernel, in a
// folder of its own on a marked throwaway guest, and on the emulated kernel of the guest's system, and every answer
// and the tree after them must be the same; a parting is printed with its seed and its sequence shrunk. On any other
// host the run fails, never skips green.
describe('fuzz.guest', () => {
    afterEach(settled);

    test(`the real and the emulated ${hostSystem} kernels answer every drawn sequence alike`, async () => {
        // Given - a marked guest, the real kernel with its door, and the seeds of this run
        expect(guest(guestMarker)).toBe(true);
        const real = await realOnce();
        const { count, first } = asked();
        const parts: string[] = [];

        // When - each seed's sequence runs on both kernels
        for (const seed of seedsOf(first, count)) {
            const steps = sequenceOf(seed, longest);
            const part = await differs(real, steps);
            if (part !== undefined) {
                const kept = await shrunk(real, steps);
                parts.push(
                    `seed ${String(seed)}: ${part}\nshrunk to ${String(kept.length)} steps: ${JSON.stringify(kept)}\nthere: ${String(await differs(real, kept))}`,
                );
            }
            if (parts.length >= 3) {
                break;
            }
        }

        // Then - no sequence parts them
        expect(parts).toStrictEqual([]);
    }, 900_000);
});
