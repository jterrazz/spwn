import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { join } from '../__setup__/linktest.ts';
import { pairedBuilds, peerOf } from '../__setup__/reading.ts';
import { note } from '../__setup__/specimen.ts';

const texts = wire.list(wire.text());

// value: a note as a newer build may answer it: each field after the text may be left out.
const optional = wire.document('Note', {
    count: wire.sometimes(wire.integer()),
    kept: wire.sometimes(wire.bool()),
    tags: wire.sometimes(texts),
    text: wire.text(),
});

describe('empty', () => {
    // invariant: an answer that is null, a document missing a key, or a key set to null reads as the empty value of its
    // shape, as the strict decoder of the oracle reads it, and never as null.
    test.each<[string, unknown]>([
        ['null', null],
        ['an empty document', {}],
        ['a key set to null', { text: null }],
    ])('an answer that is %s reads as the empty value of its shape', async (_name, answered) => {
        // Given - b announces a's notes and answers them as the case says
        const [a, b] = await pairedBuilds({ lieWith: { out: answered }, lies: 'notes' });
        const [ab] = await join(a, b);

        // When - a asks the notes as its own build reads them
        const read = await a.link.ask(
            background(),
            peerOf(ab),
            { answers: note, name: 'notes.read' },
            {},
        );

        // Then - the answer is the empty note
        expect(read).toStrictEqual({ text: '' });
    });

    // invariant: a field that may be left out, and that the other Mac did not say, stays absent: it never reads as said
    // empty, zero or no. One it did say is read as said, an empty value too.
    test.each<[string, unknown, unknown]>([
        ['leaves them out', { text: 'milk' }, { text: 'milk' }],
        [
            'sets them to null',
            { count: null, kept: null, tags: null, text: 'milk' },
            { text: 'milk' },
        ],
        [
            'says them empty',
            { count: 0, kept: false, tags: [], text: 'milk' },
            { count: 0, kept: false, tags: [], text: 'milk' },
        ],
    ])('an answer that %s reads its optional fields as said', async (_name, answered, wanted) => {
        // Given - b announces a's notes and answers them as the case says
        const [a, b] = await pairedBuilds({ lieWith: { out: answered }, lies: 'notes' });
        const [ab] = await join(a, b);

        // When - a asks the notes, whose count, mark and tags may be left out
        const read: unknown = await a.link.ask(
            background(),
            peerOf(ab),
            { answers: optional, name: 'notes.read' },
            {},
        );

        // Then - what was left out is absent, and what was said is there
        expect(read).toStrictEqual(wanted);
    });
});
