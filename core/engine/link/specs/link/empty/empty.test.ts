import { background } from '../../../../../kernel/confirmation/context.ts';
import { join } from '../__setup__/linktest.ts';
import { pairedBuilds, peerOf } from '../__setup__/reading.ts';
import { note } from '../__setup__/specimen.ts';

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
});
