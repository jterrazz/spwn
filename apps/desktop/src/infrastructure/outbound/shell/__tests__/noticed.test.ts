import { describe, expect, test } from 'vitest';

import { noticedOf } from '../noticed.ts';

describe('noticed', () => {
    test('a clicked notice is read by its kind and its machine, and one the window does not know is none', () => {
        // Given - what the process can hand: an act, a need of a machine, one of none, another kind, and nothing
        const said = [
            { kind: 'act-ended', machine: null },
            { kind: 'need', machine: 'atelier' },
            { kind: 'need', machine: '' },
            { kind: 'beat', machine: 'atelier' },
            null,
        ];

        // Then - each is read, its machine only where it names one
        expect(said.map((one) => noticedOf(one))).toStrictEqual([
            { kind: 'act-ended' },
            { kind: 'need', machine: 'atelier' },
            { kind: 'need' },
            undefined,
            undefined,
        ]);
    });
});
