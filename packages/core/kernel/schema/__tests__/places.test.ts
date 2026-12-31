import { amend } from '../amend.ts';
import { placesOf } from '../places.ts';
import { add, drop } from './support/amendments.ts';
import { growth, hostile, linear } from './support/hostile.ts';
import type { Shape } from './support/hostile.ts';

function numbered(count: number, one: (at: number) => string): string {
    return Array.from({ length: count }, (_, at) => one(at)).join('');
}

const shapes: Readonly<Record<string, Shape>> = {
    ...hostile,
    'blanks after every item': (times) =>
        `tools:\n${`    - a${' '.repeat(500)}\n`.repeat(200 * times)}`,
    'items one a line': (times) =>
        `tools:\n${numbered(8000 * times, (at) => `    - i${String(at)}\n`)}`,
    'items under comments': (times) => `tools:\n${'    # c\n    - a\n'.repeat(6000 * times)}`,
    'lists one a key': (times) => numbered(8000 * times, (at) => `k${String(at)}: [a]\n`),
};

describe('places', () => {
    test.each(Object.entries(shapes))('a change stays linear on 400 kB of %s', (_does, shape) => {
        // Given - a text a hostile writer shaped, and a quarter of it
        const changes = [add('steps', 'new'), add('tools', 'new'), drop('tools', 'i7')];
        const [grown] = growth(shape, (raw) => changes.map((one) => amend(raw, one).kind));

        // Then - four times the size costs about four times as much
        expect(shape(4).length).toBeGreaterThan(300_000);
        expect(grown).toBeLessThan(linear);
    });

    test('a place is counted in characters, and a line by each break the reader knows', () => {
        // Given - a character of two units, a line of Windows and a rarer break
        const { characters, tokens } = placesOf('é😀: 😀é\r\na: b\u{85}c: d');

        // Then - the token of each scalar covers its characters
        const scalars = tokens.filter((one) => one.kind === 'scalar');
        const words = scalars.map(({ end, start }) =>
            characters.slice(start.index, end.index).join(''),
        );
        expect(words).toStrictEqual(['é😀', '😀é', 'a', 'b', 'c', 'd']);
        expect(scalars.map((one) => one.start.line)).toStrictEqual([0, 0, 1, 1, 2, 2]);
    });
});
