import { verdictOf } from '../../../contract/rows.ts';
import type { Row } from '../../../contract/rows.ts';

function rows(...states: readonly string[]): readonly Row[] {
    return states.map((state, at) => ({ item: `row-${at}`, kind: 'item', state }));
}

describe('verdict', () => {
    test.each([
        [[], { differ: 0, says: 'No observations', unread: 0 }],
        [['present', 'as expected'], { differ: 0, says: 'In order', unread: 0 }],
        [
            ['present', 'absent', 'outdated', 'changed', 'extra', 'needs a look'],
            { differ: 5, says: '5 differ', unread: 0 },
        ],
        [['present', 'unknown', 'unknown'], { differ: 0, says: '2 not read', unread: 2 }],
        [['absent', 'unknown'], { differ: 1, says: '1 differ', unread: 1 }],
    ])('testTheVerdictIsACount: %j', (states, verdict) => {
        // Given - rows in the states named

        // When - they are counted
        const counted = verdictOf(rows(...states));

        // Then - a row not read never differs and never leaves the machine in order
        expect(counted).toStrictEqual(verdict);
    });

    test('testAVerdictIsCountedFromRowsHandedFromOutside: a store that replaces the row of one check counts its rows by the same rule', () => {
        // Given - the rows a machine was read with, kept by another brick, and its screen lock read again alone
        const kept: readonly Row[] = [
            { item: '@spwn/fd', kind: 'item', state: 'present' },
            { item: 'screen-lock', kind: 'check', state: 'needs a look', want: '5m' },
            { item: 'sip', kind: 'check', state: 'unknown' },
        ];
        const again: Row = { item: 'screen-lock', kind: 'check', state: 'as expected', want: '5m' };

        // When - the row of that check is replaced and the rows are counted
        const merged = kept.map((one) => (one.item === again.item ? again : one));

        // Then - the count is the overview's own: nothing differs, and the row not read is said not read
        expect([verdictOf(kept), verdictOf(merged)]).toStrictEqual([
            { differ: 1, says: '1 differ', unread: 1 },
            { differ: 0, says: '1 not read', unread: 1 },
        ]);
    });
});
