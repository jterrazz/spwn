import { journalPage } from '../lists.ts';

function inertPage(): void {
    // Given - a journal entry containing terminal controls and a second line
    const answer = JSON.stringify({
        lines: [
            {
                at: 'now',
                call: 'plugins.install',
                outcome: 'done',
                output: 'first\u001B[2J\r\u009B\nsecond',
            },
        ],
        damaged: [],
    });
    const [table] = journalPage.blocks(answer).blocks;
    const cell = table?.kind === 'table' ? table.rows[0]?.[3] : undefined;

    // Then - the cell quotes the continuation and displays the controls as text
    expect(cell).toMatchObject({ text: '| first\\u{1b}[2J\\u{d}\\u{9b}\n  | second' });
}

describe('lists', () => {
    test('the journal page labels continuations and escapes manager controls', inertPage);

    test('an act a machine asked is drawn in words that name it', () => {
        // Given - a start dev asked
        const answer = JSON.stringify({
            damaged: [],
            lines: [
                {
                    at: 'now',
                    call: 'machines.start',
                    outcome: 'done',
                    says: 'dev started tmp-build',
                },
            ],
        });

        // Then - the page says it
        expect(JSON.stringify(journalPage.blocks(answer))).toContain('dev started tmp-build');
    });

    test('the Journal is a page that draws what Spwn did, the newest first', () => {
        // Given - a journal that kept a refused create, then a create done
        const answer =
            '{"lines":[{"at":"2026-12-04T13:47:55Z","call":"machines.create","outcome":"refused","failure":"machine.no-image"},{"at":"2026-12-04T13:50:01Z","call":"machines.create","outcome":"done"}],"damaged":[]}';

        // When - its page is drawn
        const drawn = JSON.stringify(journalPage.blocks(answer));

        // Then - it opens the Machine tree under no title, and lists the newest act first
        expect([journalPage.id, journalPage.group]).toStrictEqual(['journal', '']);
        expect(drawn.indexOf('13:50:01')).toBeLessThan(drawn.indexOf('13:47:55'));
        expect(drawn).toContain('{"kind":"badge","text":"Refused","tone":"warn"}');
        expect(drawn).toContain('"text":"machine.no-image"');
    });
});
