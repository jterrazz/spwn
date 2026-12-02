import { Book } from '../book.ts';
import { Counting, entry } from './__setup__/counting.ts';

describe('book', () => {
    test('the holder of a key is looked for in every entry, whether the key is first, last or absent', () => {
        // Given - a book of three entries, and a cipher that counts
        const counting = new Counting();
        const book = new Book(counting.cipher, 1n, [entry('a'), entry('b'), entry('c')]);
        const point = new Uint8Array(65);

        // When - the holder of the first, of the last, and of a key no entry holds is looked for
        const looked = ['SHA256:a', 'SHA256:c', 'SHA256:z'].map((presented) => {
            counting.compared = 0;
            const holder = book.holder(presented, point);
            return [holder?.name, counting.compared];
        });

        // Then - every entry was compared each time, so the time says nothing of where the key stood
        expect(looked).toStrictEqual([
            ['a', 3],
            ['c', 3],
            [undefined, 3],
        ]);
    });
});
