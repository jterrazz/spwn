import { journalPage } from '@spwn/primitives/journal';
import { libraryPage } from '@spwn/primitives/library';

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

    test('the Library is a page of the Machine space that lists every file of yours and of the store', () => {
        // Given - a Library of one file of the owner and one the store ships
        const answer =
            '{"sources":[{"source":"yours","kinds":[{"kind":"plugin","files":[{"name":"my-tools","summary":"my tools"}]}]},{"source":"spwn","kinds":[{"kind":"image","files":[{"name":"ubuntu-24.04","summary":"Ubuntu"}]}]}]}';

        // When - its page is drawn
        const drawn = JSON.stringify(libraryPage.blocks(answer));

        // Then - it opens the Machine tree under no title, and lists both files by source
        expect([libraryPage.id, libraryPage.group, libraryPage.space]).toStrictEqual([
            'library',
            '',
            'machine',
        ]);
        expect(drawn).toContain('"label":"my-tools"');
        expect(drawn).toContain('"label":"ubuntu-24.04"');
        expect(drawn).toContain('"text":"spwn"');
    });
});
