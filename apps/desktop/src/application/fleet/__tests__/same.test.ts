import { describe, expect, test } from 'vitest';

import { alike, reused } from '../same.ts';

const HELD = [
    { disk: { used: 1 }, id: 'a' },
    { disk: { used: 2 }, id: 'b', state: 'stopped' },
];

describe('same', () => {
    test('what says the same keeps its identity, field by field, and the rest is new', () => {
        // Given - a list held, and one read again of which one machine changed
        const read = [
            { disk: { used: 1 }, id: 'a' },
            { disk: { used: 2 }, id: 'b', state: 'running' },
        ];

        // Then - a list that says the same is the one held, and one that does not holds what did not change
        expect(reused(HELD, structuredClone(HELD))).toBe(HELD);
        const now = reused(HELD, read);
        expect(now).toStrictEqual(read);
        expect(now.map((one, at) => one === HELD[at])).toStrictEqual([true, false]);
        expect(now[1]?.disk).toBe(HELD[1]?.disk);
        expect([alike(HELD[0], read[0]), alike(HELD[1], read[1])]).toStrictEqual([true, false]);
    });

    test('a row that moved is found by its name, and one taken off leaves the others as they were', () => {
        // Given - the ports held, and the same without the first
        const held = { ports: [{ port: 80 }, { port: 443 }, { port: 3000 }] };

        // When - it is read again
        const now = reused(held, { ports: [{ port: 443 }, { port: 3000 }] });

        // Then - each row left is the row held
        expect(now.ports.map((one) => held.ports.indexOf(one))).toStrictEqual([1, 2]);
    });

    test('an item with no name goes by its place, and nothing held is changed', () => {
        // Given - a held value and one that says another thing in it
        const held = { at: [1, 2], says: new Set(['x']) };
        const before = structuredClone(held);
        const now = reused(held, { at: [1, 3], says: new Set(['x']) });

        // Then - what is told is what was read, and what was held is as it was
        expect(now).toStrictEqual({ at: [1, 3], says: new Set(['x']) });
        expect(now.says).toBe(held.says);
        expect(held).toStrictEqual(before);
    });
});
