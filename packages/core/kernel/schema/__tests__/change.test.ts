import { alike } from '../change.ts';
import { Reading } from '../reading.ts';
import { tree } from '../tree.ts';

describe('change', () => {
    test.each([
        ['another value', 'a: b', 'a: c'],
        ['a value of another kind', 'a: 4', "a: '4'"],
        ['another key', 'a: b', 'c: b'],
        ['its keys in another order', 'a: d\nb: d', 'b: d\na: d'],
        ['a key more', 'a: b', 'a: b\nc: d'],
        ['an item more', '[a]', '[a, b]'],
        ['a key deep inside', '[{ a: b }]', '[{ c: b }]'],
    ])('a document is not alike one with %s', (_name, one, other) => {
        // Given - two documents that differ in one thing
        const [a, same, b] = [one, one, other].map((raw) =>
            tree(raw, new Reading({ file: '', head: '', see: '' })),
        );
        const [left, twin, right] = [a ?? null, same ?? null, b ?? null];

        // Then - the first is alike itself read again, and not the other
        expect(left !== null && twin !== null && alike(left, twin)).toBe(true);
        expect(left !== null && right !== null && alike(left, right)).toBe(false);
    });
});
