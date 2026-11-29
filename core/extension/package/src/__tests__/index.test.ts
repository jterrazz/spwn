import { describe, expect, test } from 'vitest';

import { defineDisplay, escaped, isDocument } from '../index.ts';

interface Note {
    says: string;
}

function isNote(document: unknown): document is Note {
    return isDocument(document) && typeof Reflect.get(document, 'says') === 'string';
}

describe('index', () => {
    test('a display draws the document that is its own', () => {
        // Given - a display declared for a note
        const note = defineDisplay(
            'note',
            isNote,
            (document) => `<p>${escaped(document.says)}</p>`,
        );

        // When - it is handed a note holding markup
        const drawn = note.draw({ says: 'ship <it>' });

        // Then - the note is drawn, its text made safe, under the name a tab carries
        expect(note.name).toBe('note');
        expect(drawn).toBe('<p>ship &lt;it&gt;</p>');
    });

    test('a display draws nothing for a document that is not its own', () => {
        // Given - a display declared for a note
        const note = defineDisplay('note', isNote, (document) => document.says);

        // When - it is handed the error document of a call
        const drawn = note.draw({ error: { code: 'machine.no-machine' } });

        // Then - nothing is drawn, and the host decides what to show
        expect(drawn).toBeUndefined();
    });
});
