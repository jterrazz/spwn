import type { Row } from '../../../contract/rows.ts';
import { verdictOf } from '../verdict.ts';

function rows(...states: readonly string[]): readonly Row[] {
    return states.map((state, at) => ({ item: `row-${at}`, kind: 'item', state }));
}

describe('verdict', () => {
    test.each([
        [[], { differ: 0, says: 'In order', unread: 0 }],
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
});
