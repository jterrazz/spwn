import type { PageDocument, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../gateway/engine.ts';
import { showing } from '../state.ts';

const DOCUMENT: PageDocument = {
    blocks: [{ detail: '', kind: 'notice', title: 'One thing waits', tone: 'warn' }],
    says: 'Everything is fine.',
};

const NOTHING: PageDocument = {
    blocks: [
        { kind: 'tiles', tiles: [] },
        { columns: ['Machine'], kind: 'table', none: 'None.', rows: [], title: 'Fleet' },
    ],
    says: '',
};

const READ = '2026-11-04T10:00:00Z';

const RUNNING: EngineLine = { state: 'running', version: 'dev' };

const ANSWERING: readonly EngineLine[] = [
    RUNNING,
    { state: 'stopped' },
    { at: undefined, state: 'absent' },
];

const SILENT: readonly EngineLine[] = [
    { at: '/Users/you/engine.sock', state: 'absent' },
    { said: 'This app speaks an older extension API: update the app.', state: 'incompatible' },
    { state: 'judging' },
    { said: 'refused', state: 'unread' },
];

const EVERY: readonly EngineLine[] = [...ANSWERING, ...SILENT, { state: 'connecting' }];

const UNREAD: readonly PageRead[] = [
    { state: 'loading' },
    { marked: 'failed', state: 'unread', why: 'refused' },
];

describe('state', () => {
    test('a page the engine gives no document for is unbuilt, whatever the engine says', () => {
        // Given - every line an engine can say

        // When - a page with no document is shown under each
        const states = EVERY.map((line) => showing(line, { state: 'absent' }).state);

        // Then - the page is unbuilt under all eight
        expect(states).toStrictEqual(Array.from({ length: 8 }, () => 'unbuilt'));
    });

    test('a page the engine did not answer in time is unanswered, with what it gave last, whatever the engine says', () => {
        // Given - a page not answered in five seconds, with the document given last

        // When - it is shown under every line
        const states = EVERY.map((line) =>
            showing(line, { after: 5, document: NOTHING, state: 'unanswered' }),
        );

        // Then - it is unanswered under all eight, its seconds and its document kept
        expect(states).toStrictEqual(
            Array.from({ length: 8 }, () => ({
                after: 5,
                document: NOTHING,
                remedy: undefined,
                state: 'unanswered',
            })),
        );
    });

    test('a document is drawn, or empty when no block of it holds anything, whatever the engine says', () => {
        // Given - a document with a notice and one whose tiles and table hold nothing, neither said kept

        // When - each is shown under every line
        const drawn = EVERY.map((line) =>
            showing(line, { at: READ, document: DOCUMENT, kept: false, state: 'read' }),
        );
        const empty = EVERY.map(
            (line) =>
                showing(line, { at: READ, document: NOTHING, kept: false, state: 'read' }).state,
        );

        // Then - the first is drawn and the second empty, under all eight
        expect(drawn).toStrictEqual(
            Array.from({ length: 8 }, () => ({ at: READ, document: DOCUMENT, state: 'drawn' })),
        );
        expect(empty).toStrictEqual(Array.from({ length: 8 }, () => 'empty'));
    });

    test('a document said kept is shown as the one read last, with the instant it was read, and one that holds nothing as empty, as it was drawn live', () => {
        // Given - the two documents, said kept by who read them, the first with its instant

        // When - each is shown under an engine that runs
        const states = [
            showing(RUNNING, { at: READ, document: DOCUMENT, kept: true, state: 'read' }),
            showing(RUNNING, { at: READ, document: NOTHING, kept: true, state: 'read' }),
        ];

        // Then - the first is kept with its instant, and the second is the empty state the live read drew (QA-REAL's finding 9),
        // said kept, so it never says the engine reads it now (N7)
        expect(states).toStrictEqual([
            { at: READ, document: DOCUMENT, state: 'kept' },
            { document: NOTHING, kept: true, state: 'empty' },
        ]);
    });

    test('under an engine that answers, a page not read is loading, or unread with the words and the mark of the engine', () => {
        // Given - an engine that runs, one that says it is stopped, one that says it is not installed

        // When - a page still read, then a page refused, is shown under each
        const states = ANSWERING.map((line) => UNREAD.map((read) => showing(line, read)));

        // Then - the first is loading and the second unread, under all three
        const answered = [
            { state: 'loading' },
            { marked: 'failed', state: 'unread', why: 'refused' },
        ];
        expect(states).toStrictEqual([answered, answered, answered]);
    });

    test('while the engine is looked for, a refusal is not said yet', () => {
        // Given - an engine still looked for

        // When - a page still read, then a page refused, is shown
        const states = UNREAD.map((read) => showing({ state: 'connecting' }, read));

        // Then - both are loading
        expect(states).toStrictEqual([{ state: 'loading' }, { state: 'loading' }]);
    });

    test('under an engine the desktop reads nothing from, a page never read is lost', () => {
        // Given - no engine answering, one this build cannot read, one not judged yet, one that refused

        // When - a page still read, then a page refused, is shown under each
        const states = SILENT.map((line) => UNREAD.map((read) => showing(line, read).state));

        // Then - both are lost, under all four
        expect(states).toStrictEqual(Array.from({ length: 4 }, () => ['lost', 'lost']));
    });
});
