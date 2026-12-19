import {
    absent,
    answered,
    document,
    done,
    loading,
    refusal,
    refused,
    unanswered,
} from '../page.ts';
import type { Outcome, Read } from '../page.ts';

const kept = document({ says: 'It.' });

const states: readonly (readonly [string, Outcome | Read])[] = [
    [
        '{"at":"2026-11-29T10:00:00Z","document":{"blocks":[],"says":"It."},"kept":false,"state":"read"}',
        answered({ at: '2026-11-29T10:00:00Z', document: kept }),
    ],
    [
        '{"after":5,"document":{"blocks":[],"says":"It."},"state":"unanswered"}',
        unanswered({ after: 5, document: kept }),
    ],
    ['{"after":5,"state":"unanswered"}', unanswered({ after: 5 })],
    [
        '{"marked":"example.unanswered","why":"the disk could not be read","state":"unread"}',
        refusal({ marked: 'example.unanswered', why: 'the disk could not be read' }),
    ],
    ['{"state":"absent"}', absent()],
    ['{"state":"loading"}', loading()],
    ['{"says":"Freed.","state":"done"}', done({ says: 'Freed.' })],
    ['{"why":"Not now.","state":"refused"}', refused({ why: 'Not now.' })],
];

describe('read', () => {
    test.each(states)('testAReadingAndAnOutcomeSayTheirState: %s', (want, given) => {
        // Given - a reading or an outcome of one state

        // Then - it says its state by one word, after its fields
        expect(JSON.stringify(given)).toBe(want);
    });
});
