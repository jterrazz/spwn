import { describe, expect, test } from 'vitest';

import { api, definePage, escaped, isDocument } from '../index.ts';
import type { Block, Call, PageDocument } from '../index.ts';

interface Note {
    says: string;
}

function isNote(document: unknown): document is Note {
    return isDocument(document) && typeof Reflect.get(document, 'says') === 'string';
}

function isPage(document: unknown): document is PageDocument {
    return isDocument(document) && Array.isArray(Reflect.get(document, 'blocks'));
}

function pageOf(written: string): PageDocument {
    const read: unknown = JSON.parse(written);
    if (!isPage(read)) {
        throw new Error('what was written is no document of a page');
    }
    return read;
}

describe('index', () => {
    test('a coded page draws the document that is its own', () => {
        // Given - a body declared for a note
        const note = definePage('note', isNote, (document) => `<p>${escaped(document.says)}</p>`);

        // When - it is handed a note holding markup
        const drawn = note.draw({ says: 'ship <it>' });

        // Then - the note is drawn, its text made safe, under the name its page carries
        expect(note.code).toBe('note');
        expect(drawn).toBe('<p>ship &lt;it&gt;</p>');
    });

    test('a coded page draws nothing for a document that is not its own', () => {
        // Given - a body declared for a note
        const note = definePage('note', isNote, (document) => document.says);

        // When - it is handed the error document of a call
        const drawn = note.draw({ error: { code: 'machine.no-machine' } });

        // Then - nothing is drawn, and the face decides what to show
        expect(drawn).toBeUndefined();
    });

    test('a document of the kernel is read with no key renamed', () => {
        // Given - a document as the kernel writes it, word for word
        const written =
            '{"actions":[{"kind":"call","asks":{"kind":"yes"},"call":"example.free","label":"Free space","target":"dev","weight":"primary"}],"blocks":[{"kind":"tiles","tiles":[{"line":"on its own disk","reads":{"kind":"amount","amount":{"unit":"MB","value":900}},"title":"Used"}]}],"says":"What a machine keeps, and what it can free."}';

        // When - it is read as the document of a page
        const document = pageOf(written);
        const kinds = document.blocks.map((block: Block) => block.kind);
        const asked: Call = { arguments: {}, call: 'example.free', target: 'dev' };

        // Then - its blocks say their kind, and its button names the call a typed action makes
        expect(api).toBe(27);
        expect(kinds).toStrictEqual(['tiles']);
        expect(document.actions?.[0]).toMatchObject({ call: asked.call, target: asked.target });
    });
});
