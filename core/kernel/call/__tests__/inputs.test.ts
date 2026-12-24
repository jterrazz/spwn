import { decode, inputsOf } from '../inputs.ts';
import type { Inputs } from '../inputs.ts';

const words = { command: { held: 'list', how: 'words' } } as const satisfies Inputs;

function decoded(raw: string): Record<string, unknown> {
    return decode(inputsOf(words)[0], words, raw);
}

describe('inputs', () => {
    test('a list of words is read word by word, and one text in its place is refused', () => {
        // Given - a list whose second word holds a space, and the same words written as one text
        const listed = decoded('{"command":["echo","a b"]}');

        // Then - each word is kept whole, and the text is never split
        expect(listed).toStrictEqual({ command: ['echo', 'a b'] });
        expect(() => decoded('{"command":"echo a b"}')).toThrow(
            'json: the input command holds a text, not a list of texts',
        );
    });
});
