import { plain } from '../schema.ts';
import type { Plain } from '../schema.ts';

function refusalOf(raw: string): string {
    try {
        plain(raw);
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('values', () => {
    test('a document is read as plain values: an integer whole, a float, a yes or no, nothing, a time, a text, lists and maps', () => {
        // Given - a document of every value
        const raw =
            'a: 0x1F\nb: 18446744073709551615\nc: -0.5\nd: True\ne: ~\nf: "1"\ng: [1, x]\nh: {i: 2001-12-14, 1: "2001-12-14"}\n';

        // When - it is read
        const read = plain(raw);

        // Then - each is the value go-yaml decodes, a time as Go's JSON writes it and a key as its words
        expect(read).toStrictEqual(
            new Map<string, Plain>([
                ['a', 31n],
                ['b', 18_446_744_073_709_551_615n],
                ['c', -0.5],
                ['d', true],
                ['e', null],
                ['f', '1'],
                ['g', [1n, 'x']],
                [
                    'h',
                    new Map([
                        ['i', '2001-12-14T00:00:00Z'],
                        ['1', '2001-12-14'],
                    ]),
                ],
            ]),
        );
    });

    test('a scalar with a tag written on it is refused, whatever the tag and wherever the scalar stands', () => {
        // Given - tags on a value, on a nested key and on a key of the document, and a value with none
        const tagged = [
            'a: !!binary aGVsbG8=\n',
            'a: !!float 9007199254740993\n',
            'a: !!int 1.5\n',
            'a: !!null x\n',
            'a: !!str 12\n',
            'm: {!!int 7: x}\n',
            '!!str a: 1\n',
        ];

        // When - each is read
        const refusals = tagged.map((one) => refusalOf(one));

        // Then - each is refused by its tag, and the same value written plain is read
        expect(
            refusals.map((one) => one.includes('a scalar is read as it is written, with no tag')),
        ).toStrictEqual(tagged.map(() => true));
        expect(refusals[0]).toBe(
            '`a` is tagged `!!binary`: a scalar is read as it is written, with no tag',
        );
        expect(refusalOf('a: 12\n')).toBe('');
    });

    test('a text that holds no document is nothing, and what the strict tree refuses is an error that says where', () => {
        // Given - an empty text, a comment alone, and an anchor
        const texts = ['', '# a comment\n'];

        // When - each is read
        const nothing = texts.map((one) => plain(one));

        // Then - the first two are nothing, the anchor refused at its place
        expect(nothing).toStrictEqual([null, null]);
        expect(refusalOf('a: &x 1\n')).toBe(
            '1:4: an anchor (`&x`) is not read: write the value where it is used',
        );
    });
});
