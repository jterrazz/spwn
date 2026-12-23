import { describe, expect, test } from 'vitest';

import { coloursOf } from '../coloured.ts';
import type { Listed } from '../listed.ts';

const machine = (id: string, ephemeral = false): Listed => ({
    ephemeral,
    id,
    name: id,
    state: 'running',
});

const NAMES = ['books', 'charts', 'dev', 'ios-build', 'nightly', 'support'];
const WARM = new Set(['--k1', '--k3']);

describe('coloursOf', () => {
    test('gives the same machines the same colours at every opening, whether they run or not', () => {
        // Given - the same machines at two openings, the second with one stopped
        const fleet = NAMES.map((id) => machine(id));
        const later = fleet.map((one) => (one.id === 'dev' ? { ...one, state: 'stopped' } : one));

        // Then - no colour moved
        expect([...coloursOf(later)]).toStrictEqual([...coloursOf(fleet)]);
    });

    test('gives four machines four colours, and neighbours two a colour-blind person tells apart', () => {
        // Given - four machines, then six
        const four = [...coloursOf(NAMES.slice(0, 4).map((id) => machine(id))).values()];
        const six = [...coloursOf(NAMES.map((id) => machine(id))).values()];

        // Then - each its own while there are enough, and no two neighbours of one pair
        expect(new Set(four).size).toBe(4);
        expect(six.slice(1).every((one, i) => WARM.has(one) !== WARM.has(six[i] ?? ''))).toBe(true);
    });

    test('repaints no kept machine when a throwaway is made, wherever the list puts it', () => {
        // Given - the machines that are kept, then a throwaway listed first
        const kept = NAMES.map((id) => machine(id));
        const before = coloursOf(kept);
        const after = coloursOf([machine('a-try', true), ...kept]);

        // Then - each kept machine is drawn as before
        expect(NAMES.map((id) => after.get(id))).toStrictEqual(NAMES.map((id) => before.get(id)));
        expect(after.has('a-try')).toBe(true);
    });
});
