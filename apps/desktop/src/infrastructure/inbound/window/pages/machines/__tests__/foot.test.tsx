import { describe, expect, test } from 'vitest';

import { loadedOf } from '../foot.tsx';
import { UNKNOWN } from '../loads.ts';

const NOW = Date.parse('2026-12-13T10:00:00Z');
const MINUTE = 60_000;

// value: a machine whose memory was read so many minutes ago, or now, or that has no load.
const machine = (name: string, ago?: number) => ({
    load: {
        ...UNKNOWN,
        memory: {
            high: false,
            share: 0.9,
            text: '7 / 8 GB',
            ...(ago === undefined ? {} : { read: NOW - ago * MINUTE }),
        },
    },
    name,
});
const asleep = (name: string) => ({ load: UNKNOWN, name });

describe('foot', () => {
    test.each([
        [[machine('dev'), asleep('books')], undefined],
        [[machine('dev', 9), machine('lab', 20), asleep('books')], /^Load as of \d\d:40$/u],
        [[machine('dev', 9), machine('lab')], /^Load of dev as of \d\d:51$/u],
        [
            [machine('dev', 9), machine('lab', 20), machine('mac')],
            /^Load of 2 machines as of \d\d:40$/u,
        ],
    ])('figures that are no longer of now are dated once, by the oldest, case %#', (rows, said) => {
        // Given - machines read now or before, and one that does not run
        const date = loadedOf(rows, NOW);

        // Then - what is old is named and dated, and what is current says nothing
        expect(date ?? 'nothing').toMatch(said ?? /^nothing$/u);
    });
});
