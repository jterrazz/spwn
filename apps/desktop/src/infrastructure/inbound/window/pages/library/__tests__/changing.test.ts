import { describe, expect, test } from 'vitest';

import type { Composed } from '../../../../../../application/fleet/composed.ts';
import type { Read } from '../../../../../../application/fleet/read.ts';
import { resumed } from '../changing.ts';

const file: Composed = {
    faults: [],
    file: 'web',
    others: [],
    packs: [],
    parents: [],
    plugins: [],
    sum: 'sum-1',
    writable: true,
};
const read = (more: Partial<Extract<Read<Composed>, { readonly kind: 'read' }>> = {}) =>
    ({ at: 1, kept: false, kind: 'read', value: file, ...more }) as const;

describe('changing', () => {
    test('a file read again with the very same text has the change asked again', () => {
        // Given - the file as it was, and the same text read anew
        const [before, now] = [read(), read({ at: 2 })];

        // Then - the wait ends on the new read, and not before it
        expect(resumed(before, before, 1)).toBeUndefined();
        expect(resumed(before, now, 1)).toBe('again');
    });

    test('a read that is still on its way is waited for, and one that failed ends the wait', () => {
        // Given - what was held, shown again while it is read, then a read that failed
        const before = read();
        const waiting = read({ kept: true, refresh: { kind: 'waiting' } });
        const failed = read({ kept: true, refresh: { kind: 'unread', said: 'no engine answers' } });

        // Then - only the failure is told, and that nothing was written
        expect(resumed(before, waiting, 1)).toBeUndefined();
        expect(resumed(before, failed, 1)).toStrictEqual({
            kind: 'refused',
            said: 'This file could not be read again: no engine answers. Nothing was written.',
        });
    });

    test('a file that never stays the same is not asked for without end', () => {
        // Given - a third text in a row that was no longer the one of the file
        const next = resumed(read(), read({ at: 2 }), 3);

        // Then - its person is told
        expect(next).toMatchObject({ kind: 'refused' });
    });
});
