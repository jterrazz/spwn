import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../../application/fleet/read.ts';
import { agedWords, cutOf } from '../stale.tsx';

const AT = Date.parse('2026-12-13T10:00:00Z');

// value: the machines read, or an old list of them, while the list of the other devices could not be read.
const listed = (kept: boolean): Read<unknown> => ({
    at: AT,
    kept,
    kind: 'read',
    refresh: { call: 'devices.list', kind: 'unread', retry: () => undefined, said: 'it is locked' },
    value: [],
});

describe('stale', () => {
    test('an old list stays dated and muted while the other devices are unread too', () => {
        // Given - machines not read again since a cut, then read, and other devices that never are
        const [old, now] = [listed(true), listed(false)];

        // Then - the date and the cut leave with the old list alone
        const other = 'Your other devices could not be read: it is locked';
        expect(agedWords(old, AT, true)).toStrictEqual([expect.stringMatching(/^as of /u), other]);
        expect(agedWords(now, AT, true)).toStrictEqual([other]);
        expect([cutOf(old, true), cutOf(old, false), cutOf(now, true)]).toStrictEqual([
            true,
            false,
            false,
        ]);
    });

    test('a cut is the engine that does not answer, in the same words wherever the list says it', () => {
        // Given - an old list whose engine is gone
        const cut: Read<unknown> = {
            at: AT,
            kept: true,
            kind: 'read',
            refresh: { kind: 'unread', said: 'no engine answers' },
            value: [],
        };

        // Then - one short line, dated
        expect(agedWords(cut, AT, true)).toStrictEqual([
            expect.stringMatching(/^as of /u),
            "Spwn's engine is not answering",
        ]);
    });
});
