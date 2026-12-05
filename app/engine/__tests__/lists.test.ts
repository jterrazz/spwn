import { journalPage } from '../lists.ts';

describe('lists', () => {
    test('the Journal is a page of the Machine space that draws what Spwn did, the newest first', () => {
        // Given - a journal that kept a refused create, then a create done
        const answer =
            '{"lines":[{"at":"2026-12-04T13:47:55Z","call":"machines.create","outcome":"refused","failure":"machine.no-image"},{"at":"2026-12-04T13:50:01Z","call":"machines.create","outcome":"done"}],"damaged":[]}';

        // When - its page is drawn
        const drawn = JSON.stringify(journalPage.blocks(answer));

        // Then - it opens the Machine tree under no title, and lists the newest act first
        expect([journalPage.id, journalPage.group, journalPage.space]).toStrictEqual([
            'journal',
            '',
            'machine',
        ]);
        expect(drawn.indexOf('13:50:01')).toBeLessThan(drawn.indexOf('13:47:55'));
        expect(drawn).toContain('{"kind":"badge","text":"Refused","tone":"warn"}');
        expect(drawn).toContain('"text":"machine.no-image"');
    });
});
