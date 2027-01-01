import { describe, expect, test } from 'vitest';

import { madeBy, makerSaid, nested } from '../family.ts';
import type { Maker } from '../family.ts';

type One = { readonly id: string; readonly maker?: Maker };

// value: a machine, the one that made it, and whether that one is deleted.
const one = (id: string, by?: string, gone?: true): One =>
    by === undefined
        ? { id }
        : {
              id,
              maker: { creation: `${by}@1`, id: by, name: by, ...(gone ? { gone } : {}) },
          };

const drawn = (items: readonly One[]) =>
    nested(items).map(({ above, item, made }) => [item.id, above.length, made]);

describe('family', () => {
    test('a machine stands under the one that made it, and the others keep their order', () => {
        // Given - three levels, listed out of order
        const items = [
            one('linux', 'tests'),
            one('books'),
            one('tests', 'dev'),
            one('dev'),
            one('preview', 'dev'),
        ];

        // Then - each comes after its maker, with how deep it is and how many it made
        expect(drawn(items)).toStrictEqual([
            ['books', 0, 0],
            ['dev', 0, 2],
            ['tests', 1, 1],
            ['linux', 2, 0],
            ['preview', 1, 0],
        ]);
        expect(nested(items)[3]?.above).toStrictEqual(['tests', 'dev']);
    });

    test('with no maker, the list is the one given', () => {
        // Given - three machines nobody made
        const items = ['b', 'a', 'c'].map((id) => one(id));

        // Then - nothing moves
        expect(nested(items).map(({ item }) => item)).toStrictEqual(items);
    });

    test.each([
        ['nobody lists', [one('a', 'nobody'), one('b')]],
        ['is deleted, whatever has its id now', [one('a', 'b', true), one('b')]],
        ['is itself', [one('a', 'a'), one('b')]],
        ['is two machines', [one('a', 'b'), one('b'), one('b')]],
    ])('a machine whose maker %s is listed in its own place', (_, items) => {
        // Given - one such machine
        const rows = nested(items);

        // Then - it is there once, under none
        expect(rows.map(({ item }) => item)).toStrictEqual(items);
        expect(rows.every(({ above, made }) => above.length === 0 && made === 0)).toBe(true);
    });

    test('makers that turn in a ring hide nothing and never hang', () => {
        // Given - two that made each other, one made by them, and one apart
        const items = [one('a', 'b'), one('b', 'a'), one('c', 'a'), one('d')];

        // Then - each is listed once
        expect(nested(items).map(({ item }) => item.id)).toStrictEqual(['a', 'b', 'c', 'd']);
    });

    test('a chain of five thousand is listed whole', () => {
        // Given - each made by the one before
        const items = Array.from({ length: 5000 }, (_, at) =>
            at === 0 ? one('m0') : one(`m${String(at)}`, `m${String(at - 1)}`),
        );

        // Then - the last is the deepest
        const rows = nested(items);
        expect(rows).toHaveLength(5000);
        expect(rows.at(-1)?.above).toHaveLength(4999);
    });

    test('what a machine made is what is still under its very creation', () => {
        // Given - one it made, one a deleted machine of its name made, and one that says it made itself
        const items = [one('dev', 'dev'), one('tests', 'dev'), one('old', 'dev', true)];

        // Then - the first alone is its own, and the line of the second names who made it
        expect(madeBy(items, 'dev').map(({ id }) => id)).toStrictEqual(['tests']);
        expect(items.map(({ maker }) => makerSaid(maker, 0))).toStrictEqual([
            undefined,
            undefined,
            'Made by dev, deleted',
        ]);
    });

    test('a machine past the third level says who made it, and one that stands under its maker does not', () => {
        // Given - a machine another made
        const { maker } = one('lab', 'dev');

        // Then - only where its place no longer says it
        expect([0, 1, 2, 3].map((depth) => makerSaid(maker, depth))).toStrictEqual([
            undefined,
            undefined,
            undefined,
            'Made by dev',
        ]);
    });
});
