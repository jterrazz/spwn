import { describe, expect, test } from 'vitest';

import { alike, kept } from '../same.ts';

describe('same', () => {
    test('what says the same keeps its identity, field by field, and the rest is new', () => {
        // Given - a list held, and one read again of which one machine changed
        const held = [
            { disk: { used: 1 }, id: 'a' },
            { id: 'b', state: 'stopped' },
        ];
        const read = [
            { disk: { used: 1 }, id: 'a' },
            { id: 'b', state: 'running' },
        ];

        // Then - a list that says the same is the one held, and one that does not is not
        expect(kept(held, structuredClone(held))).toBe(held);
        expect(kept(held, read)).toBe(read);
        expect([alike(held[0], read[0]), alike(held[1], read[1])]).toStrictEqual([true, false]);
    });
});
